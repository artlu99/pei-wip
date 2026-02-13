import type { ReactNode } from "react";
import { useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "~/hooks/use-auth";

interface ProtectedRouteProps {
	children: ReactNode;
}

export const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
	const { isAuthenticated, checkAuth } = useAuth();
	const [, setLocation] = useLocation();

	useEffect(() => {
		const verifyAuth = async () => {
			const isValid = await checkAuth();
			if (!isValid) {
				setLocation("/");
			}
		};

		verifyAuth();
	}, [checkAuth, setLocation]);

	if (!isAuthenticated) {
		return (
			<div className="min-h-screen flex items-center justify-center">
				<div className="loading loading-spinner loading-lg"></div>
			</div>
		);
	}

	return <>{children}</>;
};
