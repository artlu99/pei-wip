import type { ErrorInfo, ReactNode } from "react";
import { Component } from "react";

interface Props {
	children: ReactNode;
	fallback?: ReactNode | ((error: Error, errorInfo: ErrorInfo) => ReactNode);
	onError?: (error: Error, errorInfo: ErrorInfo) => void;
	resetKey?: unknown;
}

interface State {
	hasError: boolean;
	error: Error | null;
	errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
	constructor(props: Props) {
		super(props);
		this.state = {
			hasError: false,
			error: null,
			errorInfo: null,
		};
	}

	static getDerivedStateFromError(error: Error): State {
		// Update state so the next render will show the fallback UI
		return {
			hasError: true,
			error,
			errorInfo: null,
		};
	}

	componentDidCatch(error: Error, errorInfo: ErrorInfo) {
		// Log error to console
		console.error("ErrorBoundary caught an error:", error, errorInfo);

		// Call custom error handler if provided
		this.props.onError?.(error, errorInfo);

		// Update state with error info
		this.setState({
			error,
			errorInfo,
		});
	}

	componentDidUpdate(prevProps: Props) {
		// Reset error state when resetKey changes
		if (prevProps.resetKey !== this.props.resetKey) {
			this.setState({
				hasError: false,
				error: null,
				errorInfo: null,
			});
		}
	}

	render() {
		if (this.state.hasError) {
			// Custom fallback UI
			if (this.props.fallback) {
				if (typeof this.props.fallback === "function") {
					return this.props.fallback(
						this.state.error ?? new Error("Unknown error"),
						this.state.errorInfo ?? { componentStack: "Unknown error" },
					);
				}
				return this.props.fallback;
			}

			// Default fallback UI
			return (
				<div className="min-h-screen flex items-center justify-center bg-base-100">
					<div className="max-w-md mx-auto text-center p-6 bg-base-200 rounded-lg shadow-lg">
						<div className="text-6xl mb-4">⚠️</div>
						<h2 className="text-2xl font-bold text-error mb-4">
							Something went wrong
						</h2>
						<p className="text-base-content mb-6">
							We encountered an unexpected error. Please try refreshing the page
							or contact support if the problem persists.
						</p>
						{this.state.error && (
							<details className="text-left bg-base-300 p-4 rounded text-sm">
								<summary className="cursor-pointer font-semibold mb-2">
									Error Details
								</summary>
								<div className="space-y-2">
									<div>
										<strong>Error:</strong> {this.state.error.toString()}
									</div>
									{this.state.errorInfo && (
										<div>
											<strong>Component Stack:</strong>
											<pre className="whitespace-pre-wrap text-xs mt-1">
												{this.state.errorInfo.componentStack}
											</pre>
										</div>
									)}
								</div>
							</details>
						)}
						<button
							type="button"
							onClick={() => window.location.reload()}
							className="btn btn-primary"
						>
							Refresh Page
						</button>
					</div>
				</div>
			);
		}

		return this.props.children;
	}
}

// Hook-based error boundary alternative for React 19
export function useErrorHandler() {
	return (error: Error) => {
		// In React 19, you can use this with the `use` hook
		// or throw errors to be caught by the nearest error boundary
		throw error;
	};
}

// Higher-order component for wrapping components with error boundaries
export function withErrorBoundary<P extends object>(
	Component: React.ComponentType<P>,
	errorBoundaryProps?: Omit<Props, "children">,
) {
	return function WithErrorBoundary(props: P) {
		return (
			<ErrorBoundary {...errorBoundaryProps}>
				<Component {...props} />
			</ErrorBoundary>
		);
	};
}
