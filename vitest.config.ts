import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

export default defineWorkersConfig({
	test: {
		globals: true,
		// Bundle dependencies with module resolution issues (e.g., viem, @noble/hashes)
		deps: {
			optimizer: {
				ssr: {
					enabled: true,
					include: ["viem", "@noble/hashes"],
				},
			},
		},
		poolOptions: {
			workers: {
				main: "./src/backend/index.ts",
				singleWorker: true,
				wrangler: { configPath: "./wrangler.jsonc" },
			},
		},
	},
});
