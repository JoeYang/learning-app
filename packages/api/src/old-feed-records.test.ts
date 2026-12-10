import { describe, expect, it } from "vitest";
import type { Row } from "./dynamo-store";
import { ownerSite, sendToSite } from "./testing/owner-site";
import { putTopic } from "./testing/owner-world";
import { answerEvent, sampleManifest, sampleTopic } from "./testing/sample";

const at = "2026-12-04T08:00:00.000Z";

/** The two stored items of the feed that an earlier version left in the table, as one variant of them. */
const OLD_RECORDS: [string, Record<string, Row>][] = [
  [
    "as they were stored",
    {
      "FEED|current": {
        pk: { S: "FEED" },
        sk: { S: "current" },
        version: { N: "3" },
        entries: {
          S: JSON.stringify([
            { item: "a-1", rank: 1, why: "Start here.", warmup: [] },
          ]),
        },
        updatedAt: { S: at },
      },
      "FEED|fetched": {
        pk: { S: "FEED" },
        sk: { S: "fetched" },
        fetchedAt: { S: "2026-12-04T09:00:00.000Z" },
      },
    },
  ],
  [
    "damaged",
    {
      "FEED|current": {
        pk: { S: "FEED" },
        sk: { S: "current" },
        version: { N: "-1" },
        entries: { S: "secret-text{" },
      },
      "FEED|fetched": {
        pk: { S: "FEED" },
        sk: { S: "fetched" },
        fetchedAt: { S: "not a time" },
      },
    },
  ],
];

describe("old feed records in the table", () => {
  it.each(OLD_RECORDS)(
    "break nothing and stay byte for byte as they were, when they are %s",
    async (_name, records) => {
      const site = ownerSite();
      await site.store.putLiveItem(
        sampleManifest({ id: "a-1", version: 1 }),
        at,
      );
      await site.store.putLiveItem(
        sampleManifest({ id: "b-1", version: 1 }),
        at,
      );
      await putTopic(
        site.store,
        sampleTopic({
          id: "t-1",
          phases: [{ title: "One", items: ["b-1"] }],
        }),
        at,
      );
      await site.study.putEvent(
        answerEvent({ item: "a-1", received: "2026-12-04T09:30:00.123Z" }),
      );
      for (const [key, row] of Object.entries(records)) {
        site.fake.rows.set(key, row);
      }
      const stored = () =>
        JSON.stringify(
          [...site.fake.rows].filter(([key]) => key.startsWith("FEED|")),
        );
      const before = stored();
      const ids = (body: Record<string, unknown>) =>
        (body.items as { id?: string; manifest?: { id: string } }[])
          .map((item) => item.id ?? item.manifest?.id)
          .sort();

      const phone = { token: null };
      const list = await sendToSite(site, "GET", "/api/items", phone);
      expect([list.status, ids(list.body)]).toEqual([200, ["a-1", "b-1"]]);
      expect((await sendToSite(site, "GET", "/api/topics", phone)).status).toBe(
        200,
      );
      expect(
        (await sendToSite(site, "GET", "/api/progress", phone)).status,
      ).toBe(200);

      const owned = await sendToSite(site, "GET", "/api/owner/items");
      expect([owned.status, ids(owned.body)]).toEqual([200, ["a-1", "b-1"]]);
      const results = await sendToSite(site, "GET", "/api/owner/results");
      expect(results.status).toBe(200);
      expect(results.body.events).toHaveLength(1);
      expect((await sendToSite(site, "GET", "/api/owner/topics")).status).toBe(
        200,
      );

      const retired = await sendToSite(site, "POST", "/api/owner/retire", {
        body: { id: "a-1" },
      });
      expect([retired.status, retired.body]).toEqual([
        200,
        { id: "a-1", retired: true },
      ]);
      const after = await sendToSite(site, "GET", "/api/items", phone);
      expect(ids(after.body)).toEqual(["b-1"]);

      expect(stored()).toBe(before);
      expect(site.log).not.toHaveBeenCalled();
    },
  );
});
