/** What went wrong, as a program can tell it apart. */
export type OwnerErrorKind =
  "config" | "rejected" | "refused" | "unavailable" | "unexpected";

/**
 * A fault in a call to the owner API. The message says what is wrong and what to do. It is
 * made of what this code knows and of the API's own `error` text with every secret hidden:
 * it never holds the passcode, the owner token or a cookie.
 */
export class OwnerError extends Error {
  override name = "OwnerError";
  readonly kind: OwnerErrorKind;

  constructor(kind: OwnerErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

export function fail(kind: OwnerErrorKind, message: string): never {
  throw new OwnerError(kind, message);
}
