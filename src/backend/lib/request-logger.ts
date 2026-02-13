import type { Context } from "hono";

// Simple, security-focused logging
export function createRequestLogger() {
	return async (c: Context, next: () => Promise<void>) => {
		const startTime = Date.now();
		const method = c.req.method;
		const path = c.req.url;
		const ip = c.req.header("cf-connecting-ip") || "unknown";

		try {
			await next();

			// Only log errors and auth endpoints
			const isAuthEndpoint =
				path.includes("/auth/") ||
				path.includes("/github/") ||
				path.includes("/google/") ||
				path.includes("/ethereum/");
			const isError = c.res.status >= 400;

			if (isAuthEndpoint || isError) {
				const responseTime = Date.now() - startTime;
				console.log(
					`[${method}] ${path} - ${c.res.status} (${responseTime}ms) - IP: ${ip}`,
				);
			}
		} catch (error) {
			const responseTime = Date.now() - startTime;
			console.log(
				`[ERROR] ${method} ${path} - ${c.res.status || 500} (${responseTime}ms) - IP: ${ip} - ${error instanceof Error ? error.message : String(error)}`,
			);
			throw error;
		}
	};
}

// Log critical security events
export function logSecurityEvent(event: string, c: Context) {
	const ip = c.req.header("cf-connecting-ip") || "unknown";
	console.log(`[SECURITY] ${event} - IP: ${ip} - Path: ${c.req.url}`);
}

// Log authentication events
export function logAuthEvent(event: string, success: boolean) {
	console.log(`[AUTH] ${event} - ${success ? "SUCCESS" : "FAILED"}`);
}
