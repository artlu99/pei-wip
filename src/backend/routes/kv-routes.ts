import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import type {
	KVErrorResponse as KVErrorResponseType,
	KVGetResponse as KVGetResponseType,
	KVListKeysResponse,
	KVSetResponse as KVSetResponseType,
} from "../../shared/types.ts";
import {
	KVKeySchema,
	KVListRequestSchema,
	KVSetRequestSchema,
} from "../../shared/types.ts";

// Rate limiting store (in-memory for now, can be moved to KV for production)
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

// Export function to clear rate limit store (for testing)
export function clearRateLimitStore() {
	rateLimitStore.clear();
}

// Rate limit configuration
const RATE_LIMIT = {
	PUBLIC_REQUESTS_PER_MINUTE: 60,
	API_KEY_REQUESTS_PER_MINUTE: 1000,
	WINDOW_MS: 60000, // 1 minute in milliseconds
} as const;

// HTTP status codes
const HTTP_STATUS = {
	BAD_REQUEST: 400,
	TOO_MANY_REQUESTS: 429,
} as const;

// KV LIST configuration constants
const KV_LIST_CONFIG = {
	DEFAULT_LIMIT: 100,
	MAX_LIMIT: 1000,
} as const;

// Cleanup function to remove expired rate limit entries
function cleanupRateLimitStore() {
	const now = Date.now();
	for (const [key, value] of rateLimitStore.entries()) {
		if (now > value.resetTime) {
			rateLimitStore.delete(key);
		}
	}
}

// Rate limiting check
function checkRateLimit(
	identifier: string,
	limit: number,
): { allowed: boolean; error?: string } {
	cleanupRateLimitStore();
	const now = Date.now();
	const record = rateLimitStore.get(identifier);

	if (!record || now > record.resetTime) {
		rateLimitStore.set(identifier, {
			count: 1,
			resetTime: now + RATE_LIMIT.WINDOW_MS,
		});
		return { allowed: true };
	}

	if (record.count >= limit) {
		return {
			allowed: false,
			error: `Rate limit exceeded. Maximum ${limit} requests per minute allowed.`,
		};
	}

	record.count++;
	rateLimitStore.set(identifier, record);
	return { allowed: true };
}

// Helper function to create error response
function createErrorResponse(message: string): KVErrorResponseType {
	return {
		error: "Validation failed",
		message,
	};
}

// Helper function to validate empty string query parameters
function validateNonEmptyString(
	value: string | undefined | null,
	fieldName: string,
): { valid: boolean; error?: string } {
	if (value === "") {
		return {
			valid: false,
			error: `${fieldName} cannot be empty string`,
		};
	}
	return { valid: true };
}

export const kvRoutes = new Hono<{ Bindings: Env }>()
	.use("*", async (c, next) => {
		const apiKey = c.req.header("X-API-Key");
		const identifier = apiKey || c.req.header("CF-Connecting-IP") || "unknown";
		const limit = apiKey
			? RATE_LIMIT.API_KEY_REQUESTS_PER_MINUTE
			: RATE_LIMIT.PUBLIC_REQUESTS_PER_MINUTE;
		const result = checkRateLimit(identifier, limit);
		if (!result.allowed) {
			return c.json({ error: result.error }, HTTP_STATUS.TOO_MANY_REQUESTS);
		}
		await next();
	})
	.get("", async (c) => {
		const rawPrefix = c.req.query("prefix");
		const rawLimit = c.req.query("limit");
		const rawCursor = c.req.query("cursor");

		const prefixValidation = validateNonEmptyString(rawPrefix, "Prefix");
		if (!prefixValidation.valid) {
			return c.json(
				createErrorResponse(
					prefixValidation.error ?? "Prefix cannot be empty string",
				),
				HTTP_STATUS.BAD_REQUEST,
			);
		}

		const validationResult = KVListRequestSchema.safeParse({
			prefix: rawPrefix,
			limit: rawLimit,
			cursor: rawCursor,
		});
		if (!validationResult.success) {
			return c.json(
				createErrorResponse(
					validationResult.error.issues[0]?.message ||
						"Invalid query parameters",
				),
				HTTP_STATUS.BAD_REQUEST,
			);
		}

		const validatedData = validationResult.data;
		const listOptions: { limit: number; cursor?: string; prefix?: string } = {
			limit: validatedData.limit ?? KV_LIST_CONFIG.DEFAULT_LIMIT,
		};
		if (validatedData.cursor) listOptions.cursor = validatedData.cursor;
		if (validatedData.prefix) listOptions.prefix = validatedData.prefix;

		const result = await c.env.NEBULA_KV.list(listOptions);
		const response: KVListKeysResponse = {
			keys: result.keys,
			cursor: result.list_complete
				? ""
				: result.keys[result.keys.length - 1].name,
			truncated: !result.list_complete,
			count: result.keys.length,
		};
		return c.json(response);
	})
	.post(
		"",
		zValidator("json", KVSetRequestSchema, (result, c) => {
			if (!result.success) {
				return c.json(
					{
						error: "Validation failed",
						message: result.error.issues[0]?.message || "Invalid request body",
					},
					HTTP_STATUS.BAD_REQUEST,
				);
			}
		}),
		async (c) => {
			const validatedData = c.req.valid("json");
			await c.env.NEBULA_KV.put(validatedData.key, validatedData.value, {
				expirationTtl: validatedData.expirationTtl,
			});
			const response: KVSetResponseType = {
				success: true,
				key: validatedData.key,
				message: "Value stored successfully",
			};
			return c.json(response);
		},
	)
	.get("/:key", async (c) => {
		const key = c.req.param("key");

		if (!key) {
			return c.json(
				createErrorResponse("Key cannot be empty"),
				HTTP_STATUS.BAD_REQUEST,
			);
		}

		const validationResult = KVKeySchema.safeParse(key);
		if (!validationResult.success) {
			return c.json(
				createErrorResponse(
					validationResult.error.issues[0]?.message || "Invalid key",
				),
				HTTP_STATUS.BAD_REQUEST,
			);
		}

		const value = await c.env.NEBULA_KV.get(validationResult.data);
		const response: KVGetResponseType = {
			key: validationResult.data,
			value: value,
			exists: value !== null,
		};
		return c.json(response);
	});
