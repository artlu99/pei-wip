import type { AuthenticatedUser } from "@shared/types";
import { generateRandomCodeVerifier } from "oauth4webapi";
import { SiweMessage } from "siwe";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { arrayBufferToBase64Url } from "~/lib/helpers";
import { clearUserCache } from "~/lib/query-cache";
import {
	getCurrentAccount,
	isWalletAvailable,
	requestAccounts,
} from "~/lib/siwe";

interface AuthState {
	user: AuthenticatedUser | null;
	isAuthenticated: boolean;

	clearAuth: () => void;
	checkAuth: () => Promise<boolean>;
	handleAuthError: () => void;

	initiateGitHubLogin: () => Promise<void>;
	initiateGoogleLogin: () => Promise<void>;
	initiateEthereumLogin: () => Promise<void>;
	logout: () => void;
}

export const useAuth = create<AuthState>()(
	persist(
		(set, get) => ({
			user: null,
			isAuthenticated: false,

			clearAuth: () => {
				// Clear React Query cache when auth state is cleared
				clearUserCache();
				set({
					user: null,
					isAuthenticated: false,
				});
			},

			// Handle session timeout and auth errors
			handleAuthError: () => {
				console.log("Auth error detected, clearing session");
				get().clearAuth();
				// Redirect to login page
				window.location.href = "/";
			},

			checkAuth: async () => {
				try {
					// Validate JWT token with backend (token is now in httpOnly cookie)
					const response = await fetch("/api/auth/validate", {
						method: "GET",
						credentials: "include", // Include cookies
						// cache busting to prevent stale auth responses
						cache: "no-cache",
						headers: {
							"Cache-Control": "no-cache",
							Pragma: "no-cache",
						},
					});

					if (response.ok) {
						const data = await response.json();
						if (data?.valid && data?.user) {
							const currentUser = get().user;
							const newUser = data.user;

							// Clear cache if user has changed (handles timeouts and user switches)
							if (!currentUser || currentUser.id !== newUser.id) {
								clearUserCache();
							}

							set({
								user: newUser,
								isAuthenticated: true,
							});
							return true;
						}
					}

					// Token invalid or user no longer authorized, clear auth
					get().clearAuth();
					return false;
				} catch (error) {
					console.error("Auth check failed:", error);
					get().clearAuth();
					return false;
				}
			},

			initiateGitHubLogin: async () => {
				try {
					// Clear any existing authentication state before starting GitHub login
					get().clearAuth();

					const configResponse = await fetch("/api/github/config");
					if (!configResponse.ok) {
						throw new Error("Failed to get OAuth configuration");
					}

					const config = await configResponse.json();

					const { clientId, redirectUri, scope } = config;
					const csrfNonce = Math.random().toString(36).substring(2, 15); // Simple state for CSRF protection
					const state = `github-oauth:${csrfNonce}`;

					localStorage.setItem("oauth_state", state);

					const verifier = generateRandomCodeVerifier();
					const challenge = await crypto.subtle.digest(
						"SHA-256",
						new TextEncoder().encode(verifier),
					);

					localStorage.setItem("pkce_verifier", verifier);

					const params = new URLSearchParams({
						client_id: clientId,
						redirect_uri: redirectUri,
						scope: scope,
						state: state,
						code_challenge: arrayBufferToBase64Url(challenge),
						code_challenge_method: "S256",
					});
					const githubUrl = `https://github.com/login/oauth/authorize?${params.toString()}`;
					window.location.href = githubUrl;
				} catch (error) {
					console.error("Failed to initiate GitHub login:", error);
				}
			},

			initiateGoogleLogin: async () => {
				try {
					// Clear any existing authentication state before starting Google login
					get().clearAuth();

					const configResponse = await fetch("/api/google/config");
					if (!configResponse.ok) {
						throw new Error("Failed to get OAuth configuration");
					}

					const config = await configResponse.json();

					const { clientId, redirectUri, scope } = config;
					const csrfNonce = Math.random().toString(36).substring(2, 15); // Simple state for CSRF protection
					const state = `google-oauth:${csrfNonce}`;

					localStorage.setItem("oauth_state", state);

					const verifier = generateRandomCodeVerifier();
					const challenge = await crypto.subtle.digest(
						"SHA-256",
						new TextEncoder().encode(verifier),
					);
					localStorage.setItem("pkce_verifier", verifier);

					const params = new URLSearchParams({
						client_id: clientId,
						redirect_uri: redirectUri,
						response_type: "code",
						scope: scope,
						state: state,
						code_challenge: arrayBufferToBase64Url(challenge),
						code_challenge_method: "S256",
					});
					const googleUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
					window.location.href = googleUrl;
				} catch (error) {
					console.error("Failed to initiate Google login:", error);
				}
			},

			initiateEthereumLogin: async () => {
				try {
					// Clear any existing authentication state before starting Ethereum login
					get().clearAuth();

					// Check if wallet is available
					if (!isWalletAvailable()) {
						throw new Error(
							"Ethereum wallet not available. Please refresh the page and try again.",
						);
					}

					// Get the current active account (this will be the most recently selected)
					const currentAddress = await getCurrentAccount();

					let address: `0x${string}`;
					if (!currentAddress) {
						// If no current account, request connection
						const accounts = await requestAccounts();
						if (!accounts || accounts.length === 0) {
							throw new Error("No accounts found. Please connect your wallet.");
						}
						address = accounts[0];
					} else {
						address = currentAddress;
					}

					// Get nonce from backend
					const nonceResponse = await fetch("/api/ethereum/nonce");
					if (!nonceResponse.ok) {
						throw new Error("Failed to get nonce from server");
					}
					const { nonce } = await nonceResponse.json();

					// Create SIWE message
					const message = {
						domain: window.location.host,
						address,
						statement: "Sign in with Ethereum",
						uri: window.location.origin,
						version: "1",
						chainId: 1, // Ethereum mainnet
						nonce,
						issuedAt: new Date().toISOString(),
					};

					const formattedMessage = new SiweMessage(message).prepareMessage();

					// Request signature
					const signature = window.ethereum
						? await window.ethereum.request({
								method: "personal_sign",
								params: [formattedMessage, address],
							})
						: null;

					// Verify with backend
					const response = await fetch("/api/ethereum/verify", {
						method: "POST",
						headers: {
							"Content-Type": "application/json",
						},
						body: JSON.stringify({
							message,
							signature,
							address,
							formattedMessage, // Send the exact message that was signed
						}),
						credentials: "include",
					});

					if (!response.ok) {
						const errorData = await response.json().catch(() => ({}));
						throw new Error(errorData.error || "Ethereum verification failed");
					}

					const authData = await response.json();

					if (!authData.user) {
						throw new Error("Invalid response from authentication server");
					}

					// Set auth state (token is now in httpOnly cookie)
					set({
						user: authData.user,
						isAuthenticated: true,
					});

					// Navigate to landing page
					window.location.href = "/landing";
				} catch (error) {
					console.error("Failed to initiate Ethereum login:", error);
					// Show user-friendly error message
					const errorMessage =
						error instanceof Error ? error.message : "Ethereum login failed";

					// For now, we'll use alert, but you could integrate with a toast library
					alert(errorMessage);
				}
			},

			logout: async () => {
				try {
					// Call backend logout endpoint to clear httpOnly cookie
					await fetch("/api/auth/logout", {
						method: "POST",
						credentials: "include",
					});
				} catch (error) {
					console.error("Logout error:", error);
				} finally {
					get().clearAuth();

					// Force a hard redirect to ensure clean state
					// prevents cached auth state from being reused
					// sidesteps wouter routing
					window.location.replace("/?toast=logout_success");
				}
			},
		}),
		{
			name: "nebula-auth",
			partialize: (state) => ({
				user: state.user,
				isAuthenticated: state.isAuthenticated,
			}),
		},
	),
);
