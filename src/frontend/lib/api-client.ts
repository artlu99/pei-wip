import { fetcher } from "itty-fetcher";

// Custom fetcher that uses httpOnly cookies for authentication
export const createApiClient = () => {
	return fetcher({
		base: "/api",
		// Custom fetch function that includes credentials for httpOnly cookies
		fetch: async (input: URL | RequestInfo, options: RequestInit = {}) => {
			const response = await fetch(input, {
				...options,
				credentials: "include", // Include httpOnly cookies
			});

			return response;
		},
	});
};
