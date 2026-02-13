import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import invariant from "tiny-invariant";
import {
	checkUserAllowed,
	JWT_EXPIRATION_TIME,
	refreshJWT,
	verifyJWT,
} from "../lib/jwt";

export const dbRoutes = new Hono<{ Bindings: Env }>().use(
	"*",
	async (c, next) => {
		invariant(c.env.JWT_SECRET, "JWT_SECRET is not set");

		// Get JWT token from httpOnly cookie
		const token = getCookie(c, "auth-token");
		if (!token) {
			return c.json({ error: "Missing authentication token" }, 401);
		}

		// Verify JWT token
		const claims = await verifyJWT(token, c.env);
		if (!claims) {
			return c.json({ error: "Invalid or expired token" }, 401);
		}

		// Check if user is still allowed
		if (!checkUserAllowed(claims.login, claims.claimType, c.env)) {
			return c.json({ error: "User no longer authorized" }, 401);
		}

		// Roll/refresh the token
		const newToken = await refreshJWT(claims, c.env.JWT_SECRET);
		// Set the new token in httpOnly cookie
		setCookie(c, "auth-token", newToken, {
			httpOnly: true,
			secure: true,
			sameSite: "Strict",
			maxAge: JWT_EXPIRATION_TIME,
			path: "/",
		});

		await next();
	},
);
