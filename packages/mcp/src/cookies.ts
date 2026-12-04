import { z } from "zod";

/** What RFC 6265 allows in a cookie value: no space, quote, comma, semicolon or backslash. */
export const cookieValueSchema = z
  .string()
  .max(4096)
  .regex(/^[\x21\x23-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]+$/);

/** The login gives four cookies, and each of their names starts with `CloudFront-`. */
export const cookieNameSchema = z.string().regex(/^CloudFront-[A-Za-z-]+$/);

/**
 * The CloudFront cookies in the `Set-Cookie` headers of an answer, as name and value: the
 * attributes are dropped, and a cookie of another name, an empty one or one with a value
 * that is not safe in a header is ignored. Of two with one name the later wins.
 */
export function parseSetCookies(
  headers: readonly string[],
): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const header of headers) {
    const pair = header.split(";", 1)[0] ?? "";
    const at = pair.indexOf("=");
    if (at < 0) {
      continue;
    }
    const name = pair.slice(0, at).trim();
    const value = pair.slice(at + 1).trim();
    if (
      cookieNameSchema.safeParse(name).success &&
      cookieValueSchema.safeParse(value).success
    ) {
      cookies[name] = value;
    }
  }
  return cookies;
}

/** The `Cookie` header that sends these cookies back. */
export function cookieHeader(
  cookies: Readonly<Record<string, string>>,
): string {
  return Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}
