import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { fetcher } from "itty-fetcher";
import { generateNonce, SiweMessage } from "siwe";
import invariant from "tiny-invariant";
import { getAddress } from "viem";
import { z } from "zod";
import type { AuthenticatedUser } from "../../shared/types";
import type {
	EthereumUserData,
	GitHubUserData,
	GoogleUserData,
} from "../lib/jwt";
import {
	ClaimType,
	checkUserAllowed,
	createJWT,
	isEthereumUser,
	JWT_EXPIRATION_TIME,
	verifyJWT,
} from "../lib/jwt";
import { logAuthEvent, logSecurityEvent } from "../lib/request-logger";

const cookieOptions = (env: string) => {
	return {
		httpOnly: true,
		secure: env !== "development",
		sameSite: "Strict",
		maxAge: JWT_EXPIRATION_TIME,
		path: "/",
	} as const;
};

export const authRoutes = new Hono<{ Bindings: Env }>()
	.get("/github/config", (c) => {
		invariant(c.env.GITHUB_CLIENT_ID, "GITHUB_CLIENT_ID is not set");
		invariant(c.env.GITHUB_CLIENT_SECRET, "GITHUB_CLIENT_SECRET is not set");

		// Return public OAuth configuration
		return c.json({
			clientId: c.env.GITHUB_CLIENT_ID,
			redirectUri: `${new URL(c.req.url).origin}/auth/github/callback`,
			scope: "public_repo read:user user user:email user:follow",
		});
	})
	.get("/google/config", (c) => {
		invariant(c.env.GOOGLE_CLIENT_ID, "GOOGLE_CLIENT_ID is not set");
		invariant(c.env.GOOGLE_CLIENT_SECRET, "GOOGLE_CLIENT_SECRET is not set");

		// Return public OAuth configuration
		return c.json({
			clientId: c.env.GOOGLE_CLIENT_ID,
			redirectUri: `${new URL(c.req.url).origin}/auth/google/callback`,
			scope: "profile email",
		});
	})
	.get("/ethereum/nonce", async (c) => {
		const nonce = generateNonce();

		// Store nonce in KV with 5 minute TTL
		await c.env.NEBULA_KV.put(`siwe_nonce:${nonce}`, "pending", {
			expirationTtl: 300,
		});

		return c.json({ nonce });
	})
	.post(
		"/ethereum/verify",
		zValidator(
			"json",
			z.object({
				message: z.object({
					domain: z.string(),
					address: z.string(),
					statement: z.string().optional(),
					uri: z.string(),
					version: z.string(),
					chainId: z.number(),
					nonce: z.string(),
					issuedAt: z.string(),
				}),
				signature: z.string(),
				address: z.string(),
			}),
		),
		async (c) => {
			invariant(c.env.JWT_SECRET, "JWT_SECRET is not set");

			try {
				const { message, signature, address } = c.req.valid("json");

				// normalize address to ensure EIP-55 checksum format
				const normalizedAddress = getAddress(address);

				// Verify nonce exists and hasn't been used
				const nonceKey = `siwe_nonce:${message.nonce}`;
				const nonceStatus = await c.env.NEBULA_KV.get(nonceKey);
				if (!nonceStatus) {
					return c.json({ error: "Invalid or expired nonce" }, 400);
				}

				// Mark nonce as used (delete it to prevent replay)
				await c.env.NEBULA_KV.delete(nonceKey);

				const SIWEObject = new SiweMessage(message);
				const result = await SIWEObject.verify({
					signature,
					nonce: message.nonce,
				});

				if (!result.success) {
					console.error("SIWE verification failed:", result.error);
					return c.json({ error: "SIWE verification failed" }, 400);
				}

				// Create user data from Ethereum address
				const userData: EthereumUserData = {
					address: normalizedAddress,
					shortAddress: `${normalizedAddress.slice(0, 8)}...${normalizedAddress.slice(-6)}`,
					name: `Ethereum User (${normalizedAddress.slice(0, 6)}...)`,
					avatar_url: `https://api.dicebear.com/7.x/identicon/svg?seed=${normalizedAddress}`,
					email: null,
				};

				// Check if Ethereum address is allowed
				if (!checkUserAllowed(userData.address, ClaimType.Ethereum, c.env)) {
					logSecurityEvent("Unauthorized Ethereum address", c);
					return c.json({ error: "Ethereum address not authorized" }, 401);
				}

				// Create JWT
				const token = await createJWT(userData, c.env.JWT_SECRET);
				const user: AuthenticatedUser = isEthereumUser(userData)
					? {
							id: userData.address,
							login: userData.address,
							name: userData.name,
							avatar_url: userData.avatar_url,
							email: userData.email,
						}
					: userData;

				// Set httpOnly cookie with the JWT token
				setCookie(c, "auth-token", token, cookieOptions(c.env.ENV));

				return c.json({ user });
			} catch (error) {
				console.error(
					"Ethereum verification error:",
					error instanceof Error ? error.message : error,
				);
				return c.json({ error: "Ethereum verification failed" }, 500);
			}
		},
	)
	.post(
		"/github/exchange",
		zValidator(
			"json",
			z.object({
				code: z.string(),
				verifier: z
					.string()
					.refine((verifier) => /^[a-zA-Z0-9-._~]{43,128}$/.test(verifier), {
						message: "malformed PKCE verifier",
					}),
			}),
		),
		async (c) => {
			invariant(c.env.GITHUB_CLIENT_ID, "GITHUB_CLIENT_ID is not set");
			invariant(c.env.GITHUB_CLIENT_SECRET, "GITHUB_CLIENT_SECRET is not set");

			// Exchange authorization code for access token and user data
			const { code, verifier } = c.req.valid("json");

			try {
				// Exchange code for access token
				const tokenData = await fetcher({
					base: "https://github.com/login",
					headers: {
						Accept: "application/json",
						"Content-Type": "application/json",
					},
				}).post<
					{
						client_id: string;
						client_secret: string;
						code: string;
						redirect_uri: string;
						code_verifier: string;
					},
					{ access_token?: string; error?: string }
				>("/oauth/access_token", {
					client_id: c.env.GITHUB_CLIENT_ID,
					client_secret: c.env.GITHUB_CLIENT_SECRET,
					code: code,
					redirect_uri: `${new URL(c.req.url).origin}/auth/github/callback`,
					code_verifier: verifier,
				});

				if (!tokenData.access_token) {
					return c.json(
						{ error: "Failed to obtain access token", details: tokenData },
						400,
					);
				}

				// Get user data from GitHub
				const userResponse = await fetch("https://api.github.com/user", {
					headers: {
						Authorization: `Bearer ${tokenData.access_token}`,
						Accept: "application/json",
						"User-Agent": "Nebula-App",
					},
				});

				if (!userResponse.ok) {
					const errorText = await userResponse.text();
					console.error("GitHub user API error:", errorText);
					return c.json(
						{
							error: "Failed to fetch user data from GitHub",
							details: errorText,
						},
						500,
					);
				}

				const contentType = userResponse.headers.get("content-type");
				if (!contentType || !contentType.includes("application/json")) {
					const responseText = await userResponse.text();
					console.error("GitHub API returned non-JSON response:", responseText);
					return c.json(
						{
							error: "GitHub API returned unexpected response format",
							details: responseText,
						},
						500,
					);
				}

				const userData = (await userResponse.json()) as GitHubUserData;
				if (!userData.id) {
					return c.json(
						{
							error: "Failed to fetch user data from GitHub",
							details: userData,
						},
						500,
					);
				}
				if (!checkUserAllowed(userData.login, ClaimType.GitHub, c.env)) {
					logSecurityEvent("Unauthorized GitHub user", c);
					return c.json({ error: "Unauthorized GitHub user" }, 401);
				}

				// Create JWT with user claims (no GitHub token inside)
				const token = await createJWT(userData, c.env.JWT_SECRET);
				// Return user data (no raw GitHub token)
				const user: AuthenticatedUser = {
					id: userData.id,
					login: userData.login,
					name: userData.name,
					avatar_url: userData.avatar_url,
					email: userData.email,
				};

				// Set httpOnly cookie with the JWT token
				setCookie(c, "auth-token", token, cookieOptions(c.env.ENV));

				return c.json({ user });
			} catch (error) {
				console.error("OAuth exchange error:", error);
				return c.json(
					{
						error: "OAuth exchange failed",
						details: error instanceof Error ? error.message : String(error),
					},
					500,
				);
			}
		},
	)
	.post(
		"/google/exchange",
		zValidator(
			"json",
			z.object({
				code: z.string(),
				verifier: z
					.string()
					.refine((verifier) => /^[a-zA-Z0-9-._~]{43,128}$/.test(verifier), {
						message: "malformed PKCE verifier",
					}),
			}),
		),
		async (c) => {
			invariant(c.env.GOOGLE_CLIENT_ID, "GOOGLE_CLIENT_ID is not set");
			invariant(c.env.GOOGLE_CLIENT_SECRET, "GOOGLE_CLIENT_SECRET is not set");

			// Exchange authorization code for access token and user data
			const { code, verifier } = c.req.valid("json");

			try {
				// Exchange code for access token
				const tokenData = await fetcher({
					base: "https://oauth2.googleapis.com",
					headers: {
						Accept: "application/json",
						"Content-Type": "application/x-www-form-urlencoded",
					},
				}).post<string, { access_token?: string; error?: string }>(
					"/token",
					new URLSearchParams({
						// Second arg: form-encoded payload
						client_id: c.env.GOOGLE_CLIENT_ID,
						client_secret: c.env.GOOGLE_CLIENT_SECRET,
						code: code,
						grant_type: "authorization_code",
						redirect_uri: `${new URL(c.req.url).origin}/auth/google/callback`,
						code_verifier: verifier,
					}).toString(),
				);

				if (!tokenData.access_token) {
					return c.json(
						{ error: "Failed to obtain access token", details: tokenData },
						400,
					);
				}

				// Get user data from Google
				const userResponse = await fetch(
					"https://www.googleapis.com/userinfo/v2/me",
					{ headers: { Authorization: `Bearer ${tokenData.access_token}` } },
				);

				if (!userResponse.ok) {
					const errorText = await userResponse.text();
					console.error("Google user API error:", errorText);
					return c.json(
						{
							error: "Failed to fetch user data from Google",
							details: errorText,
						},
						500,
					);
				}

				const contentType = userResponse.headers.get("content-type");
				if (!contentType || !contentType.includes("application/json")) {
					const responseText = await userResponse.text();
					console.error("Google API returned non-JSON response:", responseText);
					return c.json(
						{
							error: "Google API returned unexpected response format",
							details: responseText,
						},
						500,
					);
				}

				const userData = (await userResponse.json()) as GoogleUserData;
				if (!userData.id) {
					return c.json(
						{
							error: "Failed to fetch user data from Google",
							details: userData,
						},
						500,
					);
				}
				if (!checkUserAllowed(userData.email, ClaimType.Google, c.env)) {
					logSecurityEvent("Unauthorized Google user", c);
					return c.json({ error: "Unauthorized Google user" }, 401);
				}

				// Create JWT with user claims (no Google token inside)
				const token = await createJWT(userData, c.env.JWT_SECRET);
				// Return user data (no raw Google token)
				const user: AuthenticatedUser = {
					id: parseInt(userData.id, 10),
					login: userData.email,
					name: userData.name,
					avatar_url: userData.picture,
					email: userData.email,
				};

				// Set httpOnly cookie with the JWT token
				setCookie(c, "auth-token", token, cookieOptions(c.env.ENV));

				return c.json({ user });
			} catch (error) {
				console.error("OAuth exchange error:", error);
				return c.json(
					{
						error: "OAuth exchange failed",
						details: error instanceof Error ? error.message : String(error),
					},
					500,
				);
			}
		},
	)
	.get("/auth/validate", async (c) => {
		invariant(c.env.JWT_SECRET, "JWT_SECRET is not set");

		// Get JWT token from httpOnly cookie
		const token = getCookie(c, "auth-token");
		if (!token) {
			return c.json(
				{ valid: false, error: "Missing authentication token" },
				401,
			);
		}

		// Verify JWT token
		const claims = await verifyJWT(token, c.env);
		if (!claims) {
			return c.json({ valid: false, error: "Invalid or expired token" }, 401);
		}

		// Return validation success with user data
		return c.json({
			valid: true,
			user: {
				id: parseInt(claims.sub, 10),
				login: claims.login,
				name: claims.name,
				avatar_url: claims.avatar_url,
				email: claims.email,
			},
		});
	})
	.post("/auth/logout", async (c) => {
		// Clear the httpOnly cookie
		setCookie(c, "auth-token", "", {
			...cookieOptions,
			maxAge: 0, // Expire immediately
			// Add domain to ensure proper clearing
			domain: undefined,
		});

		// Set cache control headers
		c.header("Cache-Control", "no-cache, no-store, must-revalidate");
		c.header("Pragma", "no-cache");
		c.header("Expires", "0");

		logAuthEvent("Logout", true);
		return c.json({ success: true, message: "Logged out successfully" });
	});
