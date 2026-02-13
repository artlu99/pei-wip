import { Hono } from "hono";
import { cors } from "hono/cors";
import { csrf } from "hono/csrf";
import { secureHeaders } from "hono/secure-headers";
import invariant from "tiny-invariant";
import type { AppName } from "../shared/types";
import { createRequestLogger } from "./lib/request-logger";
import { authRoutes } from "./routes/auth-routes";
import { dbRoutes } from "./routes/db-routes";
import { kvRoutes } from "./routes/kv-routes";

const app = new Hono<{ Bindings: Env }>().basePath("/api");

app
	.use("*", createRequestLogger())
	.use(
		"*",
		cors({
			origin: (origin, c) => {
				const allowed = c.env.ALLOWED_ORIGINS?.split(",") ?? [];
				if (!origin) return ""; // allow curl
				return allowed.includes(origin) ? origin : "";
			},
			credentials: true,
		}),
	)
	.use("*", secureHeaders())
	.use("*", csrf())
	.use("*", async (c, next) => {
		const contentLength = c.req.header("content-length");
		if (contentLength && parseInt(contentLength, 10) > 1024 * 1024) {
			// 1MB
			return c.json({ error: "Request too large" }, 413);
		}
		await next();
	})
	.get("/name", (c) => {
		invariant(c.env.NAME, "NAME is not set");
		const ret: AppName = { name: c.env.NAME };
		return c.json(ret);
	})
	.get("/health", (c) => {
		return c.json({ status: "ok" });
	})
	// KV routes with rate limiting (mounted before auth/db routes since they don't require authentication)
	.route("/kv", kvRoutes)
	// Apply CSRF to all other routes (auth and db routes require CSRF protection)
	.use("/auth*", csrf())
	.use("/acct*", csrf())
	.use("/transactions*", csrf())
	.route("/", authRoutes)
	.route("/", dbRoutes);

// Global error handler for consistent error responses
app.onError((err, c) => {
	console.error(
		"Global error handler:",
		err instanceof Error ? err.message : JSON.stringify(err),
	);

	// Handle specific error types
	if (err.message.includes("Transaction is being processed")) {
		return c.json(
			{
				error: "Transaction is being processed",
				message: "Please wait for the current request to complete",
			},
			409,
		);
	}

	// Handle validation errors from Zod
	if (err.message.includes("Validation failed")) {
		return c.json(
			{
				error: "Validation failed",
				message: err.message,
			},
			400,
		);
	}

	// Handle malformed JSON in request body (from zValidator/Hono body parsing)
	if (
		err.message.includes("Malformed JSON") ||
		err.message.includes("Unexpected token")
	) {
		return c.json(
			{
				error: "Validation failed",
				message: "Invalid JSON in request body",
			},
			400,
		);
	}

	// Default error response
	return c.json(
		{
			error: "Internal server error",
			message: err.message || "An unexpected error occurred",
		},
		500,
	);
});

export default app;
