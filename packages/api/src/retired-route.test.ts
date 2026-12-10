import { describe, expect, it } from "vitest";
import { ownerSite, sendToSite } from "./testing/owner-site";

describe("the retired route /api/feed", () => {
  // A POST used to be a 405, because the route took GET only: with no route it is a 404 too.
  it.each([
    ["GET", undefined],
    ["POST", { version: 9, entries: [] }],
  ])(
    "answers the gate's 404 to a %s, as any address that is not a route does, and touches no stored record",
    async (method, body) => {
      const site = ownerSite();
      const stored = {
        pk: { S: "FEED" },
        sk: { S: "current" },
        version: { N: "9" },
        entries: { S: "[]" },
      };
      site.fake.rows.set("FEED|current", stored);
      const answer = await sendToSite(site, method, "/api/feed", {
        token: null,
        ...(body === undefined ? {} : { body }),
      });
      expect([answer.status, answer.body]).toEqual([
        404,
        { error: "no such address" },
      ]);
      expect(site.fake.sent).toEqual([]);
      expect(site.fake.rows.get("FEED|current")).toBe(stored);
      expect(site.fake.rows.size).toBe(1);
    },
  );
});
