/*
 * A source is TypeScript, but the CLI loads it from a file at run time, so nothing makes sure
 * that it has the shape its types say. The validators read it through these, so that a missing
 * or wrong field gives a problem that names it, and never a crash.
 */

/** An object, or an empty one. */
export function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

/** A string, or an empty one. */
export function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** An array, or an empty one. */
export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? (value as unknown[]) : [];
}
