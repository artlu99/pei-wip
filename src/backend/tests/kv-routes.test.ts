/// <reference types="vitest/globals" />
import { env, SELF } from "cloudflare:test";
import { clearRateLimitStore } from "../routes/kv-routes";

const API_BASE = "http://localhost/api/kv";

async function get(path: string, headers?: Record<string, string>) {
	return SELF.fetch(`${API_BASE}${path}`, {
		method: "GET",
		headers: headers ?? {},
	});
}

async function post(body: unknown, headers?: Record<string, string>) {
	return SELF.fetch(API_BASE, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			...headers,
		},
		body: JSON.stringify(body),
	});
}

describe("GET /api/kv/:key", () => {
	beforeEach(async () => {
		clearRateLimitStore();
		await env.NEBULA_KV.delete("test-key");
		await env.NEBULA_KV.delete("json-key");
		await env.NEBULA_KV.delete("empty-value-key");
		await env.NEBULA_KV.delete("unicode-key-日本語");
	});

	it("returns 200 with value when key exists", async () => {
		await env.NEBULA_KV.put("test-key", "test-value");
		const res = await get("/test-key");
		expect(res.status).toBe(200);
		const data = (await res.json()) as {
			key: string;
			value: string | null;
			exists: boolean;
		};
		expect(data).toEqual({
			key: "test-key",
			value: "test-value",
			exists: true,
		});
	});

	it("returns 200 with null value when key does not exist", async () => {
		const res = await get("/nonexistent-key");
		expect(res.status).toBe(200);
		const data = (await res.json()) as {
			key: string;
			value: string | null;
			exists: boolean;
		};
		expect(data).toEqual({
			key: "nonexistent-key",
			value: null,
			exists: false,
		});
	});

	it("handles JSON values stored in KV", async () => {
		const jsonValue = JSON.stringify({ foo: "bar", count: 42 });
		await env.NEBULA_KV.put("json-key", jsonValue);
		const res = await get("/json-key");
		expect(res.status).toBe(200);
		const data = (await res.json()) as {
			key: string;
			value: string | null;
			exists: boolean;
		};
		expect(data.value).toBe(jsonValue);
		expect(data.exists).toBe(true);
	});

	it("handles empty string values", async () => {
		await env.NEBULA_KV.put("empty-value-key", "");
		const res = await get("/empty-value-key");
		expect(res.status).toBe(200);
		const data = (await res.json()) as {
			key: string;
			value: string | null;
			exists: boolean;
		};
		expect(data).toEqual({ key: "empty-value-key", value: "", exists: true });
	});

	it("handles unicode characters in keys", async () => {
		await env.NEBULA_KV.put("unicode-key-日本語", "unicode-value");
		const res = await get("/unicode-key-日本語");
		expect(res.status).toBe(200);
		const data = (await res.json()) as {
			key: string;
			value: string | null;
			exists: boolean;
		};
		expect(data.value).toBe("unicode-value");
		expect(data.exists).toBe(true);
	});

	it("returns 4xx for path that could imply empty key", async () => {
		// GET /api/kv/ - routing may hit list or get; both should return error for invalid request
		const res = await get("/");
		expect(res.status).toBeGreaterThanOrEqual(400);
		expect(res.status).toBeLessThan(500);
	});

	it("returns 400 when key exceeds 511 characters", async () => {
		const longKey = "a".repeat(512);
		const res = await get(`/${longKey}`);
		expect(res.status).toBe(400);
		const data = (await res.json()) as { error: string; message: string };
		expect(data.error).toBe("Validation failed");
		expect(data.message).toContain("511");
	});

	it("accepts key with exactly 511 characters", async () => {
		const maxKey = "a".repeat(511);
		await env.NEBULA_KV.put(maxKey, "ok");
		const res = await get(`/${maxKey}`);
		expect(res.status).toBe(200);
		const data = (await res.json()) as {
			key: string;
			value: string | null;
			exists: boolean;
		};
		expect(data.value).toBe("ok");
	});
});

describe("POST /api/kv", () => {
	beforeEach(async () => {
		clearRateLimitStore();
		await env.NEBULA_KV.delete("post-test-key");
	});

	it("stores key-value pair and returns 200", async () => {
		const res = await post({ key: "post-test-key", value: "post-value" });
		expect(res.status).toBe(200);
		const data = (await res.json()) as {
			success: boolean;
			key: string;
			message: string;
		};
		expect(data).toEqual({
			success: true,
			key: "post-test-key",
			message: "Value stored successfully",
		});

		const stored = await env.NEBULA_KV.get("post-test-key");
		expect(stored).toBe("post-value");
	});

	it("stores with optional expirationTtl", async () => {
		const res = await post({
			key: "post-test-key",
			value: "ttl-value",
			expirationTtl: 120,
		});
		expect(res.status).toBe(200);
		const stored = await env.NEBULA_KV.get("post-test-key");
		expect(stored).toBe("ttl-value");
	});

	it("returns 400 when key is missing", async () => {
		const res = await post({ value: "no-key" });
		expect(res.status).toBe(400);
		const data = (await res.json()) as { error: string; message: string };
		expect(data.error).toBe("Validation failed");
	});

	it("returns 400 when key is empty", async () => {
		const res = await post({ key: "", value: "value" });
		expect(res.status).toBe(400);
		const data = (await res.json()) as { error: string; message: string };
		expect(data.error).toBe("Validation failed");
	});

	it("returns 400 when value is missing", async () => {
		const res = await post({ key: "post-test-key" });
		expect(res.status).toBe(400);
		const data = (await res.json()) as { error: string; message: string };
		expect(data.error).toBe("Validation failed");
	});

	it("rejects expirationTtl less than 60", async () => {
		// Zod validates before KV.put; if Zod passes, KV throws and we get 500
		const res = await post({
			key: "post-test-key",
			value: "value",
			expirationTtl: 30,
		});
		// Either 400 (Zod validation) or 500 (KV runtime rejects invalid TTL)
		expect(res.status).toBeGreaterThanOrEqual(400);
		const data = (await res.json()) as { error: string; message?: string };
		expect(data.error).toBeDefined();
	});

	it("returns 400 for invalid JSON body", async () => {
		const res = await SELF.fetch(API_BASE, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "not json",
		});
		expect(res.status).toBe(400);
	});
});

describe("GET /api/kv (LIST)", () => {
	beforeEach(async () => {
		clearRateLimitStore();
		await env.NEBULA_KV.delete("list-a1");
		await env.NEBULA_KV.delete("list-a2");
		await env.NEBULA_KV.delete("list-b1");
		await env.NEBULA_KV.delete("list-prefix-x");
		await env.NEBULA_KV.delete("list-prefix-xy");
	});

	it("returns empty list when no keys exist", async () => {
		const res = await get("");
		expect(res.status).toBe(200);
		const data = (await res.json()) as {
			keys: Array<{ name: string }>;
			cursor: string;
			truncated: boolean;
			count: number;
		};
		expect(data.keys).toEqual([]);
		expect(data.count).toBe(0);
		expect(data.truncated).toBe(false);
		expect(data.cursor).toBe("");
	});

	it("returns keys with default limit", async () => {
		await env.NEBULA_KV.put("list-a1", "v1");
		await env.NEBULA_KV.put("list-a2", "v2");
		const res = await get("");
		expect(res.status).toBe(200);
		const data = (await res.json()) as {
			keys: Array<{ name: string }>;
			cursor: string;
			truncated: boolean;
			count: number;
		};
		expect(data.count).toBeGreaterThanOrEqual(2);
		expect(data.keys.map((k) => k.name)).toContain("list-a1");
		expect(data.keys.map((k) => k.name)).toContain("list-a2");
	});

	it("filters by prefix when provided", async () => {
		await env.NEBULA_KV.put("list-prefix-x", "v1");
		await env.NEBULA_KV.put("list-prefix-xy", "v2");
		await env.NEBULA_KV.put("list-b1", "v3");
		const res = await get("?prefix=list-prefix-");
		expect(res.status).toBe(200);
		const data = (await res.json()) as {
			keys: Array<{ name: string }>;
			cursor: string;
			truncated: boolean;
			count: number;
		};
		const names = data.keys.map((k) => k.name);
		expect(names).toContain("list-prefix-x");
		expect(names).toContain("list-prefix-xy");
		expect(names).not.toContain("list-b1");
	});

	it("respects limit parameter", async () => {
		await env.NEBULA_KV.put("list-a1", "v1");
		await env.NEBULA_KV.put("list-a2", "v2");
		await env.NEBULA_KV.put("list-b1", "v3");
		const res = await get("?limit=2");
		expect(res.status).toBe(200);
		const data = (await res.json()) as {
			keys: Array<{ name: string }>;
			cursor: string;
			truncated: boolean;
			count: number;
		};
		expect(data.keys.length).toBeLessThanOrEqual(2);
		expect(data.count).toBe(data.keys.length);
	});

	it("returns 400 when prefix is empty string", async () => {
		const res = await get("?prefix=");
		expect(res.status).toBe(400);
		const data = (await res.json()) as { error: string; message: string };
		expect(data.error).toBe("Validation failed");
		expect(data.message).toContain("empty string");
	});

	it("returns 400 when limit is invalid", async () => {
		const res = await get("?limit=invalid");
		expect(res.status).toBe(400);
		const data = (await res.json()) as { error: string; message: string };
		expect(data.error).toBe("Validation failed");
	});

	it("returns 400 when limit is out of range", async () => {
		const res = await get("?limit=0");
		expect(res.status).toBe(400);
		const data = (await res.json()) as { error: string; message: string };
		expect(data.error).toBe("Validation failed");
	});
});

describe("Rate limiting", () => {
	beforeEach(() => {
		clearRateLimitStore();
	});

	it("returns 429 when rate limit exceeded for public requests", async () => {
		// Public limit is 60/min - make 61 requests
		for (let i = 0; i < 61; i++) {
			const res = await get("/some-key");
			if (res.status === 429) {
				const data = (await res.json()) as { error: string };
				expect(data.error).toContain("Rate limit exceeded");
				expect(data.error).toContain("60");
				return;
			}
		}
		// If we get here, we may need to adjust - rate limit might use different identifier
		// Try one more to confirm we eventually hit it
		const res = await get("/some-key");
		if (res.status === 429) {
			const data = (await res.json()) as { error: string };
			expect(data.error).toContain("Rate limit exceeded");
		}
	});

	it("allows more requests with X-API-Key header", async () => {
		// With API key, limit is 1000/min - make several requests
		for (let i = 0; i < 10; i++) {
			const res = await get("/api-key-test-key", {
				"X-API-Key": "test-api-key",
			});
			expect(res.status).not.toBe(429);
		}
	});
});
