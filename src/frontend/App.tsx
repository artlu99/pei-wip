import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { Toaster } from "react-hot-toast";
import { Route, Switch, useLocation } from "wouter";
import { ErrorBoundary } from "~/components/ErrorBoundary";
import { NavBar } from "~/components/NavBar";
import { DEFAULT_THEME } from "~/constants";
import { useAuth } from "~/hooks/use-auth";
import { useLocalStorageZustand } from "~/hooks/use-zustand";
import { setQueryClient } from "~/lib/query-cache";
import { AuthCallback } from "~/routes/AuthCallback";
import { Landing } from "~/routes/Landing";
import { Login } from "~/routes/Login";
import { Uses } from "./routes/Uses";

const queryClient = new QueryClient();

// Set the global query client reference for cache clearing
setQueryClient(queryClient);

function AppContent() {
	const { isAuthenticated, checkAuth } = useAuth();
	const [location, setLocation] = useLocation();

	useEffect(() => {
		checkAuth();
	}, [checkAuth]);

	// Redirect authenticated users away from login page
	useEffect(() => {
		if (isAuthenticated && location === "/") {
			setLocation("/landing");
		} else if (!isAuthenticated && location === "/landing") {
			setLocation("/");
		}
	}, [isAuthenticated, location, setLocation]);

	return (
		<div className="pb-20">
			<NavBar />
			<Switch>
				<Route path="/" component={Login} />
				<Route path="/auth/github/callback" component={AuthCallback} />
				<Route path="/auth/google/callback" component={AuthCallback} />
				<Route path="/landing" component={Landing} />
				<Route path="/uses" component={Uses} />
				<Route>
					<div className="prose dark:prose-invert mx-auto text-2xl p-10">
						<h2>404: No such page!</h2>
					</div>
				</Route>
			</Switch>
		</div>
	);
}

function App() {
	const { themeName } = useLocalStorageZustand();

	return (
		<div
			className="min-h-screen bg-base-100 flex flex-col"
			data-theme={themeName ?? DEFAULT_THEME}
		>
			<ErrorBoundary fallback={<div>Error</div>}>
				<QueryClientProvider client={queryClient}>
					<AppContent />
				</QueryClientProvider>
			</ErrorBoundary>
			<div>
				<Toaster />
			</div>
		</div>
	);
}

export default App;
