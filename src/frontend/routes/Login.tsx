import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useLocation, useSearchParams } from "wouter";
import { useNameQuery } from "~/hooks/queries/useNameQuery";
import { useAuth } from "~/hooks/use-auth";
import { detectWallet, getCurrentAccount, isWalletAvailable } from "~/lib/siwe";

export const Login = () => {
	const {
		isAuthenticated,
		initiateGitHubLogin,
		initiateGoogleLogin,
		initiateEthereumLogin,
	} = useAuth();
	const [, setLocation] = useLocation();
	const [searchParams] = useSearchParams();

	// Check if Ethereum wallet is available (with state to handle dynamic detection)
	const [hasEthereumWallet, setHasEthereumWallet] = useState(false);
	const [walletType, setWalletType] = useState<
		"metamask" | "walletconnect" | "coinbase" | "mobile" | "none"
	>("none");
	const [currentAddress, setCurrentAddress] = useState<string | null>(null);

	useEffect(() => {
		if (!isAuthenticated && searchParams.get("toast") === "logout_success") {
			toast.success("Logged out successfully!");
			searchParams.delete("toast");
			setLocation("/", { replace: true });
		}
	}, [isAuthenticated, searchParams, setLocation]);

	useEffect(() => {
		if (isAuthenticated) {
			// Already authenticated, redirect to landing page
			setLocation("/landing");
		}
	}, [isAuthenticated, setLocation]);

	// Check wallet availability on mount and when ethereum object changes
	useEffect(() => {
		// Don't check wallet if already authenticated
		if (isAuthenticated) return;

		const checkWallet = async () => {
			const available = isWalletAvailable();
			const detected = detectWallet();
			setHasEthereumWallet(available);
			setWalletType(detected);

			// Get and store current account
			if (available) {
				const currentAccount = await getCurrentAccount();
				setCurrentAddress(currentAccount);
			} else {
				setCurrentAddress(null);
			}
		};

		// Initial check
		checkWallet();

		// Listen for ethereum object changes (when wallet is installed/removed)
		if (typeof window !== "undefined" && window.ethereum) {
			window.ethereum.on?.("accountsChanged", (...args: unknown[]) => {
				const accounts = args[0] as string[];
				console.log("Accounts changed:", accounts);
				checkWallet();
			});
			window.ethereum.on?.("chainChanged", () => {
				console.log("Chain changed");
				checkWallet();
			});
		}

		// Cleanup
		return () => {
			if (typeof window !== "undefined" && window.ethereum) {
				window.ethereum.removeListener?.("accountsChanged", checkWallet);
				window.ethereum.removeListener?.("chainChanged", checkWallet);
			}
		};
	}, [isAuthenticated]);

	const { data } = useNameQuery();
	if (!data) return null;
	const name = data.name;

	return (
		<div className="min-h-screen flex flex-col items-center justify-start pt-24">
			<div className="hero min-h-[60vh] prose dark:prose-invert">
				<div className="hero-content text-center">
					<div className="max-w-2xl">
						<h1 className="text-6xl font-bold bg-linear-to-r from-primary to-secondary bg-clip-text text-transparent mb-6">
							{name}
						</h1>

						<p className="text-2xl opacity-80 mb-8 max-w-lg mx-auto">
							Personal Data Dispenser
						</p>
						<div className="mb-8">
							<i className="ri-capsule-line text-8xl text-primary mb-4 block"></i>
						</div>

						<div className="join join-vertical lg:join-horizontal">
							<button
								onClick={initiateGitHubLogin}
								className="join-item btn btn-outline btn-lg gap-3 px-8"
								type="button"
							>
								<i className="ri-github-fill text-xl" />
								Sign In with GitHub
							</button>
							<button
								onClick={initiateGoogleLogin}
								className="join-item btn btn-info btn-lg gap-3 px-8"
								type="button"
							>
								Sign In with Google
								<i className="ri-google-fill text-xl" />
							</button>
							{hasEthereumWallet && (
								<button
									onClick={initiateEthereumLogin}
									className="join-item btn btn-accent btn-lg gap-3 px-8"
									type="button"
									title={`Detected: ${
										walletType === "metamask"
											? "MetaMask"
											: walletType === "coinbase"
												? "Coinbase Wallet"
												: walletType === "mobile"
													? "Mobile Wallet"
													: "Web3 Wallet"
									}${
										currentAddress
											? `\nCurrent: ${currentAddress.slice(
													0,
													6,
												)}...${currentAddress.slice(-4)}`
											: ""
									}`}
								>
									<i className="ri-wallet-3-line text-xl" />
									SIWE
									{walletType !== "none" && (
										<span className="badge badge-sm badge-secondary ml-2">
											{walletType === "metamask"
												? "MM"
												: walletType === "coinbase"
													? "CB"
													: "W3"}
										</span>
									)}
								</button>
							)}
						</div>
					</div>
				</div>
			</div>
		</div>
	);
};
