import { getAddress } from "viem";

// Extend Window interface for ethereum
declare global {
	interface Window {
		ethereum?: {
			isMetaMask?: boolean;
			isWalletConnect?: boolean;
			isCoinbaseWallet?: boolean;
			request: (args: {
				method: string;
				params?: unknown[];
			}) => Promise<unknown>;
			on?: (event: string, callback: (...args: unknown[]) => void) => void;
			removeListener?: (
				event: string,
				callback: (...args: unknown[]) => void,
			) => void;
		};
	}
}

// Wallet detection utilities
export function detectWallet():
	| "metamask"
	| "walletconnect"
	| "coinbase"
	| "mobile"
	| "none" {
	if (typeof window === "undefined") return "none";

	// Check for desktop browser extensions
	if (window.ethereum?.isMetaMask) return "metamask";
	if (window.ethereum?.isWalletConnect) return "walletconnect";
	if (window.ethereum?.isCoinbaseWallet) return "coinbase";

	// Check for mobile wallets
	if (isMobileDevice()) {
		if (hasMetaMaskMobile()) return "mobile";
		if (hasWalletConnectMobile()) return "walletconnect";
		if (hasCoinbaseMobile()) return "coinbase";
	}

	return "none";
}

export function isWalletAvailable(): boolean {
	return (
		typeof window.ethereum !== "undefined" ||
		(isMobileDevice() && !!window.ethereum)
	);
}

export function isMobileDevice(): boolean {
	return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
		navigator.userAgent,
	);
}

function hasMetaMaskMobile(): boolean {
	return (
		/MetaMask/i.test(navigator.userAgent) ||
		window.location.hostname === "metamask.io" ||
		document.referrer.includes("metamask")
	);
}

function hasWalletConnectMobile(): boolean {
	return /WalletConnect/i.test(navigator.userAgent);
}

function hasCoinbaseMobile(): boolean {
	return /Coinbase/i.test(navigator.userAgent);
}

export async function requestAccounts(): Promise<`0x${string}`[]> {
	if (!isWalletAvailable()) {
		throw new Error("No Ethereum wallet detected");
	}

	// Handle mobile wallets
	if (isMobileDevice() && !window.ethereum) {
		throw new Error(
			"Mobile wallet detected. Please open in your wallet's browser",
		);
	}

	// Handle desktop browser extensions
	if (window.ethereum) {
		try {
			// First, try to get accounts without requesting permission (to get current state)
			let accounts: string[] = [];
			try {
				accounts = (await window.ethereum.request({
					method: "eth_accounts",
				})) as string[];
			} catch {
				// If eth_accounts fails, fall back to eth_requestAccounts
			}

			// If no accounts or we want to ensure fresh connection, request accounts
			if (!accounts || accounts.length === 0) {
				accounts = (await window.ethereum.request({
					method: "eth_requestAccounts",
				})) as string[];
			}

			return accounts.map((account) => getAddress(account)) || [];
		} catch (error) {
			throw new Error(
				`Failed to connect wallet: ${error instanceof Error ? error.message : "Unknown error"}`,
			);
		}
	}

	throw new Error("No compatible wallet found");
}

export async function getCurrentAccount(): Promise<`0x${string}` | null> {
	if (!isWalletAvailable() || !window.ethereum) {
		return null;
	}

	try {
		const accounts = (await window.ethereum.request({
			method: "eth_accounts",
		})) as `0x${string}`[];
		return accounts && accounts.length > 0 ? getAddress(accounts[0]) : null;
	} catch {
		return null;
	}
}
