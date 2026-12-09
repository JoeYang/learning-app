const encoder = new TextEncoder();

/**
 * The SHA-256 of a request body, in lower-case hex: what the gate asks for in
 * `x-amz-content-sha256` on every POST (docs/gate.md). The body is hashed as its UTF-8 bytes,
 * as it is sent.
 */
export async function bodyHash(body: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(body));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
