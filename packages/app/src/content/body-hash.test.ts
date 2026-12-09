import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { bodyHash } from "./body-hash";

const node = (body: string) =>
  createHash("sha256").update(body, "utf8").digest("hex");

describe("bodyHash", () => {
  it("is the SHA-256 of the body in lower-case hex, as the gate checks it", async () => {
    expect(await bodyHash("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(await bodyHash('{"id":"patterns"}')).toBe(node('{"id":"patterns"}'));
  });

  it("hashes the UTF-8 bytes, so text that is not ASCII matches the server", async () => {
    const body = JSON.stringify({ q: "Was ist ein Beobachter? — ✓ 観察者" });
    expect(await bodyHash(body)).toBe(node(body));
  });

  it("keeps the leading zeros of each byte: 64 hex digits", async () => {
    const hash = await bodyHash("a");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(node("a"));
  });
});
