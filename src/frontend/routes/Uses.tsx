import SpringTransition from "~/components/effects/SpringTransition";

export const Uses = () => {
	const technologies: { key: string; descript: string; url?: string }[] = [
		{
			key: "animations",
			descript: "Framer animations",
			url: "https://motion.dev/",
		},
		{
			key: "styling",
			descript: "TailwindCSS-v4 styling",
			url: "https://tailwindcss.com/",
		},
		{
			key: "components",
			descript: "DaisyUI components",
			url: "https://daisyui.com/",
		},
		{
			key: "data-fetching",
			descript: "Tanstack-React-Query for data fetching",
			url: "https://tanstack.com/query/latest",
		},
		{
			key: "typesafe-fetch",
			descript: "itty-fetcher for type-safe fetching",
			url: "https://itty.dev/itty-fetcher/",
		},
		{
			key: "state-management",
			descript: "Zustand beary state management",
			url: "https://zustand-demo.pmnd.rs/",
		},
		{
			key: "routing",
			descript: "Wouter minimalist routing",
			url: "https://github.com/molefrog/wouter",
		},
		{
			key: "validation",
			descript: "Zod parsing + validation",
			url: "https://zod.dev/",
		},
		{
			key: "oauth",
			descript: "OAuth2.0 with Github + Google",
			url: "https://oauth.net/2/",
		},
		{
			key: "stateless-auth",
			descript: "SIWE stateless authentication",
			url: "https://login.xyz/",
		},
		{
			key: "backend",
			descript: "Hono backend, with almost full end-to-end type safety",
			url: "https://hono.dev/",
		},
		{
			key: "serverless",
			descript: "Cloudflare-Workers serverless backend + static SPA",
			url: "https://workers.cloudflare.com/",
		},
		{
			key: "linting",
			descript: "Biome linting",
			url: "https://biomejs.dev/",
		},
		{
			key: "pre-commit",
			descript: "lefthook pre-commit hooks",
			url: "https://lefthook.dev/",
		},
	];

	return (
		<SpringTransition isActive={true}>
			<div className="min-h-screen bg-base-100 flex justify-center pt-16">
				<div className="w-full max-w-2xl px-8">
					<div className="prose dark:prose-invert space-y-1 text-lg text-left">
						<h2>/uses</h2>
						{technologies.map((tech, index) => (
							<div
								key={`${tech.key.slice(0, 10)}-${index}`}
								className="flex items-center space-x-4 py-2 text-base-content/80 hover:text-base-content transition-colors"
							>
								<span className="text-primary/60 select-none">•</span>
								<span className="flex-1 text-left">
									{tech.url ? (
										<>
											<a
												href={tech.url}
												target="_blank"
												rel="noopener noreferrer"
												className="text-primary hover:text-primary-focus transition-colors"
											>
												{tech.descript.split(" ")[0]}
												<i className="ri-external-link-line ml-1" />{" "}
											</a>
											{tech.descript.split(" ").slice(1).join(" ")}
										</>
									) : (
										tech.descript
									)}
								</span>
							</div>
						))}
					</div>
				</div>
			</div>
		</SpringTransition>
	);
};
