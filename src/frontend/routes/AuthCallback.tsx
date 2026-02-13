import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";

export const AuthCallback = () => {
	const [, setLocation] = useLocation();
	const [isProcessing, setIsProcessing] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const hasProcessed = useRef(false);

	const pathname = window.location.pathname;
	const provider = pathname.match(/auth\/([a-z]+)\/callback/)?.[1];

	useEffect(() => {
		// Prevent double execution in React dev mode
		if (hasProcessed.current) return;
		hasProcessed.current = true;

		const processCallback = async () => {
			try {
				// Extract OAuth callback data from URL
				const urlParams = new URLSearchParams(window.location.search);
				const code = urlParams.get("code");
				const state = urlParams.get("state");
				const error = urlParams.get("error");

				if (error) {
					throw new Error(`OAuth error: ${error}`);
				}

				if (!code) {
					throw new Error("No authorization code received");
				}

				// Verify state to prevent CSRF attacks
				const storedState = localStorage.getItem("oauth_state");

				if (state !== storedState) {
					throw new Error(
						`Invalid state parameter - received: "${state}", expected: "${storedState}"`,
					);
				}

				// Clean up stored state
				localStorage.removeItem("oauth_state");

				// OAuth provider is deteremined from URL path
				if (!provider) {
					throw new Error(`No OAuth provider found: ${pathname}`);
				}
				if (provider !== "github" && provider !== "google") {
					throw new Error(`Unknown OAuth provider: ${provider}`);
				}

				// validate provider path is same as stored state/provided state
				const providedProvider = state?.split("-")[0];
				if (providedProvider !== provider) {
					throw new Error(
						`Invalid provider parameter - routed: "${provider}", expected: "${providedProvider}"`,
					);
				}

				// include pkce verifier
				const verifier = localStorage.getItem("pkce_verifier");

				// Send code to backend to exchange for user data
				const response = await fetch(`/api/${provider}/exchange`, {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
					},
					body: JSON.stringify({ code, provider, verifier }),
					credentials: "include",
				});

				if (!response.ok) {
					const errorData = await response.json().catch(() => ({}));
					console.error("OAuth callback error:", errorData);
					throw new Error(
						`Authentication failed: ${response.status}${
							errorData.details ? ` - ${errorData.details}` : ""
						}`,
					);
				}

				const authData = await response.json();

				if (!authData.user) {
					throw new Error("Invalid response from authentication server");
				}
				// Auth state is automatically set via httpOnly cookie
				// Just navigate to landing page
				window.history.replaceState({}, document.title, "/landing");
				setLocation("/landing");
			} catch (err) {
				console.error("OAuth callback error:", err);
				setError(err instanceof Error ? err.message : "Authentication failed");

				// Redirect to login after a short delay
				setTimeout(() => {
					setLocation("/");
				}, 3000);
			} finally {
				setIsProcessing(false);
			}
		};

		processCallback();
	}, [setLocation, pathname, provider]);

	if (isProcessing) {
		return (
			<div className="min-h-screen flex items-center justify-center">
				<div className="card w-96 bg-base-200 shadow-xl">
					<div className="card-body items-center text-center">
						<div className="loading loading-spinner loading-lg"></div>
						<h2 className="card-title">Authenticating...</h2>
						<p>
							Processing your{" "}
							{provider
								? provider.charAt(0).toUpperCase() + provider.slice(1)
								: "unknown"}{" "}
							login
						</p>
					</div>
				</div>
			</div>
		);
	}

	if (error) {
		return (
			<div className="min-h-screen flex items-center justify-center">
				<div className="card w-96 bg-base-200 shadow-xl">
					<div className="card-body items-center text-center">
						<div className="alert alert-error mb-4">
							<i className="ri-error-warning-line" />
							<span>{error}</span>
						</div>
						<h2 className="card-title">Authentication Failed</h2>
						<p>Redirecting to login page...</p>
						<div className="card-actions">
							<button
								onClick={() => setLocation("/")}
								className="btn btn-primary"
								type="button"
							>
								Go to Login
							</button>
						</div>
					</div>
				</div>
			</div>
		);
	}

	// This shouldn't be reached, but just in case
	return null;
};
