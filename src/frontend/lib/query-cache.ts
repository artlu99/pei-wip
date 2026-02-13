import type { QueryClient } from "@tanstack/react-query";

// Global reference to the query client
let queryClient: QueryClient | null = null;

// Set the query client reference
export const setQueryClient = (client: QueryClient) => {
	queryClient = client;
};

// Clear all user-specific cache when authentication changes
export const clearUserCache = () => {
	if (!queryClient) {
		console.warn("Query client not set, cannot clear cache");
		return;
	}

	// Clear all queries that contain user-specific data
	queryClient.clear();
};
