declare module "cloudflare:test" {
	interface ProvidedEnv extends Env {}
}

declare module "vitest" {
	interface TestContext {
		env: import("cloudflare:test").ProvidedEnv;
	}
}
