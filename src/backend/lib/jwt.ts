import type { JWTPayload } from "jose";
import { jwtVerify, SignJWT } from "jose";
import invariant from "tiny-invariant";

export const JWT_EXPIRATION_TIME = 7 * 24 * 60 * 60; // 7 days
const JWT_ALGORITHM = "HS256";

export interface GitHubUserData {
	id: number;
	login: string;
	name: string;
	avatar_url: string | null;
	email: string | null;
}

export interface GoogleUserData {
	id: string;
	email: string;
	verified_email: boolean;
	name: string;
	given_name: string;
	family_name: string;
	picture: string;
}

export interface EthereumUserData {
	address: string; // Ethereum address
	shortAddress: string; // Shortened address
	name: string; // Display name
	avatar_url: string; // Generated avatar
	email: null; // Ethereum doesn't provide email
}

// Define the union type
type OAuthUserData = GitHubUserData | GoogleUserData | EthereumUserData;

// Type guards
function isGitHubUser(user: OAuthUserData): user is GitHubUserData {
	return "login" in user && "avatar_url" in user;
}

function isGoogleUser(user: OAuthUserData): user is GoogleUserData {
	return "email" in user && "picture" in user;
}

export function isEthereumUser(user: OAuthUserData): user is EthereumUserData {
	return "email" in user && user.email === null;
}

export const ClaimType = {
	GitHub: "github",
	Google: "google",
	Ethereum: "ethereum",
} as const;
export type ClaimType = (typeof ClaimType)[keyof typeof ClaimType];

export interface UserClaims {
	sub: string; // GitHub user ID, Google user ID, Ethereum address
	login: string; // GitHub username, Google email address, Ethereum address
	name?: string | null;
	avatar_url?: string | null;
	email?: string | null;
	claimType: ClaimType;
	iat: number;
	exp: number;
}

export async function createJWT(
	user: GitHubUserData | GoogleUserData | EthereumUserData,
	secret: string,
): Promise<string> {
	const now = Math.floor(Date.now() / 1000);
	const secretUint8Array = new TextEncoder().encode(secret);

	let userClaims: UserClaims | undefined;
	if (isGitHubUser(user)) {
		userClaims = {
			sub: user.id.toString(),
			login: user.login,
			name: user.name,
			avatar_url: user.avatar_url,
			email: user.email,
			claimType: ClaimType.GitHub,
			iat: now,
			exp: now + JWT_EXPIRATION_TIME,
		};
	} else if (isGoogleUser(user)) {
		userClaims = {
			sub: user.id,
			login: user.email,
			name: user.name,
			avatar_url: user.picture,
			email: user.email,
			claimType: ClaimType.Google,
			iat: now,
			exp: now + JWT_EXPIRATION_TIME,
		};
	} else if (isEthereumUser(user)) {
		userClaims = {
			sub: user.shortAddress,
			login: user.address,
			name: user.name,
			avatar_url: user.avatar_url,
			email: null, // Ethereum doesn't have email
			claimType: ClaimType.Ethereum,
			iat: now,
			exp: now + JWT_EXPIRATION_TIME,
		};
	}

	if (!userClaims) {
		throw new Error("Invalid user data");
	}

	return await new SignJWT(userClaims as unknown as JWTPayload)
		.setProtectedHeader({ alg: "HS256" })
		.setIssuer("nebula-auth")
		.setAudience("nebula-app")
		.setIssuedAt()
		.sign(secretUint8Array);
}

export async function verifyJWT(
	token: string,
	env: Env,
): Promise<UserClaims | null> {
	try {
		invariant(env.JWT_SECRET, "JWT_SECRET is not set");
		const secretUint8Array = new TextEncoder().encode(env.JWT_SECRET);
		const { payload } = await jwtVerify(token, secretUint8Array, {
			algorithms: ["HS256"],
			issuer: "nebula-auth",
			audience: "nebula-app",
		});

		return payload as unknown as UserClaims;
	} catch (error) {
		console.error(
			"JWT verification failed:",
			error instanceof Error ? error.message : error,
		);
		return null;
	}
}

export async function refreshJWT(
	claims: UserClaims,
	secret: string,
): Promise<string> {
	const now = Math.floor(Date.now() / 1000);
	const secretUint8Array = new TextEncoder().encode(secret);

	// Create new token with extended expiration
	const newClaims: UserClaims = {
		...claims,
		iat: now,
		exp: now + JWT_EXPIRATION_TIME,
	};

	return await new SignJWT(newClaims as unknown as JWTPayload)
		.setProtectedHeader({ alg: JWT_ALGORITHM })
		.setIssuedAt()
		.sign(secretUint8Array);
}

export function checkUserAllowed(
	platformIdentifier: string,
	platform: ClaimType,
	env: Env,
): boolean {
	const allowedGoogleUsers = env.ALLOWED_GOOGLE_USERS?.split(",") || [];
	const allowedGitHubUser = env.ALLOWED_GITHUB_USERS?.split(",") || [];
	const allowedAddresses = env.ALLOWED_ETHEREUM_ADDRESSES?.split(",") || [];

	if (
		platform === ClaimType.Google &&
		allowedGoogleUsers.includes(platformIdentifier)
	) {
		return true;
	}
	if (
		platform === ClaimType.GitHub &&
		allowedGitHubUser.includes(platformIdentifier)
	) {
		return true;
	}
	if (
		platform === ClaimType.Ethereum &&
		allowedAddresses
			.map((address) => address.toLowerCase())
			.includes(platformIdentifier.toLowerCase())
	) {
		return allowedAddresses.includes(platformIdentifier);
	}

	return false;
}
