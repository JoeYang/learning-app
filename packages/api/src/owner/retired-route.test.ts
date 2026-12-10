import { describe, expect, it } from "vitest";
import { ownerSite, sendToSite } from "../testing/owner-site";

describe("the retired owner route /api/owner/feed", () => {
  const methods = [
    ["GET", undefined],
    ["POST", { version: 9, entries: [] }],
  ] as const;

  it.each(methods)(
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

  it.each(methods)(
    "still asks for the owner token first, as for every address under /api/owner/: a %s with none is a 401",
    async (method, body) => {
      const site = ownerSite();
      const answer = await sendToSite(site, method, "/api/owner/feed", {
        token: null,
        ...(body === undefined ? {} : { body }),
      });
      expect(answer.status).toBe(401);
    },
  );
});
