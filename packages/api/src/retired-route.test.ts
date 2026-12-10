import { describe, expect, it } from "vitest";
import { ownerSite, sendToSite } from "./testing/owner-site";

describe("the retired route /api/feed", () => {
  it("answers the gate's 404, as any address that is not a route does, and touches no stored record", async () => {
    const site = ownerSite();
    const stored = {
      pk: { S: "FEED" },
      sk: { S: "current" },
      version: { N: "9" },
      entries: { S: "[]" },
    };
    site.fake.rows.set("FEED|current", stored);
    const answer = await sendToSite(site, "GET", "/api/feed", { token: null });
    expect([answer.status, answer.body]).toEqual([
      404,
      { error: "no such address" },
    ]);
    expect(site.fake.sent).toEqual([]);
    expect(site.fake.rows.get("FEED|current")).toBe(stored);
    expect(site.fake.rows.size).toBe(1);
  });
});
