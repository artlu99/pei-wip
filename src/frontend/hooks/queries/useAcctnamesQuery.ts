import type { Acctname } from "@shared/types";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "~/hooks/use-auth";
import { createApiClient } from "~/lib/api-client";

export const useAcctnamesQuery = () => {
	const { isAuthenticated } = useAuth();
	const api = createApiClient();

	return useQuery({
		queryKey: ["acctnames"],
		queryFn: () => api.get<Acctname[]>("/acctnames"),
		enabled: isAuthenticated,
	});
};
