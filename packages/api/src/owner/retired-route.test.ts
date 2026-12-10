import { describe, expect, it } from "vitest";
import { ownerSite, sendToSite } from "../testing/owner-site";

describe("the retired owner route /api/owner/feed", () => {
  it.each([
    ["GET", undefined],
    ["POST", { version: 9, entries: [] }],
  ])(
    "answers 404 to a %s, with the right token, and touches no stored record",
    async (method, body) => {
      const site = ownerSite();
      const stored = {
        pk: { S: "FEED" },
        sk: { S: "current" },
        version: { N: "9" },
        entries: { S: "[]" },
      };
      site.fake.rows.set("FEED|current", stored);
      const answer = await sendToSite(site, method, "/api/owner/feed", {
        ...(body === undefined ? {} : { body }),
      });
      expect([answer.status, answer.body]).toEqual([
        404,
        { error: "no such address" },
      ]);
      expect(site.fake.rows.get("FEED|current")).toBe(stored);
      expect(site.fake.rows.size).toBe(1);
    },
  );

  it("still asks for the owner token first, as for every address under /api/owner/: a 401 without it", async () => {
    const site = ownerSite();
    const answer = await sendToSite(site, "GET", "/api/owner/feed", {
      token: null,
    });
    expect(answer.status).toBe(401);
  });
});
