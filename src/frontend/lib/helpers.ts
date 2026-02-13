export function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
	if (!(buffer instanceof ArrayBuffer)) {
		throw new Error("Expected ArrayBuffer");
	}
	const bytes = new Uint8Array(buffer);
	return btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");
}
