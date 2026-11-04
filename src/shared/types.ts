import { z } from "zod";

export interface AppName {
	name: string;
}

export interface AuthenticatedUser {
	id: number | string; // Allow string for Ethereum addresses
	login: string | null;
	name: string | null;
	avatar_url: string | null;
	email: string | null; // Allow null for Ethereum users
}

// KV-related types

export interface KVGetResponse {
	key: string;
	value: string | null;
	exists: boolean;
}

export interface KVSetResponse {
	success: boolean;
	key: string;
	message: string;
}

export interface KVErrorResponse {
	error: string;
	message: string;
}

// KV key validation schema (1-511 characters, max 512 is invalid)
export const KVKeySchema = z
	.string()
	.min(1, "Key cannot be empty")
	.max(511, "Key cannot exceed 511 characters");

// KV SET request schema - reuses KVKeySchema for consistency
export const KVSetRequestSchema = z.object({
	key: KVKeySchema,
	value: z.string(),
	expirationTtl: z
		.number()
		.min(60, "Expiration TTL must be at least 60 seconds")
		.optional(),
});

// KV LIST request query params schema
export const KVListRequestSchema = z.object({
	prefix: z.string().max(512, "Prefix cannot exceed 512 characters").optional(),
	limit: z
		.string()
		.optional()
		.transform((val) => (val !== undefined ? parseInt(val, 10) : undefined))
		.refine(
			(val) =>
				val === undefined || (Number.isInteger(val) && val >= 1 && val <= 1000),
			{
				message: "Limit must be a number between 1 and 1000",
			},
		),
	cursor: z
		.string()
		.optional()
		.refine((val) => !val || !Number.isNaN(parseInt(val, 10)), {
			message: "Cursor must be a valid number string",
		}),
});

// KV LIST response types
export interface KVListKeysResponse {
	keys: Array<{ name: string }>;
	cursor: string;
	truncated: boolean;
	count: number;
}

// Inbox-related types

export interface InboxListSnippet {
	id: string;
	sender: string;
	timestamp: number;
	title: string;
	snippet: string;
	read: boolean;
	folderIds: string[];
}

export interface InboxBody {
	id: string; // Unique identifier (UUID or nanoid)
	body: string;
	attachments: string[]; // URLs
}

export interface InboxFolder {
	id: string;
	label: string; // Display name: "Inbox", "Work", "Archive"
	canonical?: InboxFolderCanonical; // For system folders
}

type InboxFolderCanonical =
	| "INBOX"
	| "SENT"
	| "DRAFT"
	| "ARCHIVE"
	| "TRASH"
	| "SPAM";
