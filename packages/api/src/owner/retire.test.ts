import { randomUUID } from "node:crypto";
import {
  ownerItemsSchema,
  resultsPageSchema,
  retireAnswerSchema,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import {
  breakTable,
  now,
  ownerRequest,
  ownerWorld,
  putTopic,
} from "../testing/owner-world";
import {
  answerEvent,
  sampleEntry,
  sampleManifest,
  sampleTopic,
} from "../testing/sample";
import { getOwnerItems } from "./items";
import { getResults } from "./results";
import { postRetire } from "./retire";

type World = ReturnType<typeof ownerWorld>;

const published = "2026-12-04T08:00:00.000Z";

/** Three live items, a-1, b-1 and c-1, and a feed that names a-1 and b-1. */
async function seeded(): Promise<World> {
  const w = ownerWorld();
  for (const id of ["a-1", "b-1", "c-1"]) {
    await w.store.putLiveItem(sampleManifest({ id, version: 1 }), published);
  }
  await w.store.setFeed(
    0,
    [sampleEntry("a-1", 1), sampleEntry("b-1", 2)],
    published,
  );
  return w;
}

const retire = (w: World, body: Record<string, unknown>) =>
  postRetire(ownerRequest("POST", "/api/owner/retire", { body }), w.deps);

describe("POST /api/owner/retire", () => {
  it("retires the item: it leaves the phone's index and the feed, and the feed's version goes up", async () => {
    const w = await seeded();
    const answer = await retire(w, { id: "a-1" });
    expect(answer.status).toBe(200);
    expect(retireAnswerSchema.parse(answer.body)).toEqual({
      id: "a-1",
      retired: true,
    });
    expect(
      (await w.study.listItems()).map((i) => i.manifest.id).sort(),
    ).toEqual(["b-1", "c-1"]);
    expect(await w.study.readFeed()).toEqual({
      version: 2,
      entries: [sampleEntry("b-1", 2)],
    });
  });

  it("marks it retired in the owner's list, with the time of the request", async () => {
    const w = await seeded();
    await retire(w, { id: "a-1" });
    const list = ownerItemsSchema.parse(
      (await getOwnerItems(ownerRequest("GET", "/api/owner/items"), w.deps))
        .body,
    ).items;
    expect(list.find((item) => item.id === "a-1")).toMatchObject({
      retired: true,
      retiredAt: now.toISOString(),
    });
    expect(list.filter((item) => item.retired)).toHaveLength(1);
  });

  it("keeps the results of the item: its events are still there", async () => {
    const w = await seeded();
    const event = answerEvent({
      id: randomUUID(),
      item: "a-1",
      received: "2026-12-04T09:30:00.123Z",
    });
    await w.study.putEvent(event);
    await retire(w, { id: "a-1" });
    const page = resultsPageSchema.parse(
      (await getResults(ownerRequest("GET", "/api/owner/results"), w.deps))
        .body,
    );
    expect(page.events).toEqual([event]);
    const list = ownerItemsSchema.parse(
      (await getOwnerItems(ownerRequest("GET", "/api/owner/items"), w.deps))
        .body,
    ).items;
    expect(list.find((item) => item.id === "a-1")?.scores.answers).toBe(1);
  });

  it("takes the item's warm-up questions out of the other cards", async () => {
    const w = await seeded();
    await w.store.setFeed(
      1,
      [
        { ...sampleEntry("a-1", 1), warmup: [{ item: "c-1", q: "obs-3" }] },
        sampleEntry("b-1", 2),
      ],
      published,
    );
    await retire(w, { id: "c-1" });
    expect((await w.study.readFeed()).entries[0]?.warmup).toEqual([]);
    expect((await w.study.readFeed()).version).toBe(3);
  });

  it("leaves the feed at its version when it does not name the item", async () => {
    const w = await seeded();
    await retire(w, { id: "c-1" });
    expect((await w.study.readFeed()).version).toBe(1);
    expect(
      (await w.study.listItems()).map((i) => i.manifest.id).sort(),
    ).toEqual(["a-1", "b-1"]);
  });

  it("is a 200 again for an item that is already retired, and changes nothing", async () => {
    const w = await seeded();
    await retire(w, { id: "a-1" });
    const before = structuredClone([...w.fake.rows]);
    const again = await retire(w, { id: "a-1" });
    expect(again.status).toBe(200);
    expect(again.body).toEqual({ id: "a-1", retired: true });
    expect([...w.fake.rows]).toEqual(before);
  });

  it("is a 200 for two retires of one item that arrive at once", async () => {
    const w = await seeded();
    const answers = await Promise.all([
      retire(w, { id: "a-1" }),
      retire(w, { id: "a-1" }),
    ]);
    expect(answers.map((a) => a.status)).toEqual([200, 200]);
    expect((await w.study.readFeed()).version).toBe(2);
  });

  it("is a 404 for an item that does not exist, and writes nothing", async () => {
    const w = await seeded();
    const before = structuredClone([...w.fake.rows]);
    const answer = await retire(w, { id: "nope-1" });
    expect(answer.status).toBe(404);
    expect(JSON.stringify(answer.body)).toContain("nope-1");
    expect([...w.fake.rows]).toEqual(before);
  });

  it("is a 503 after one try, with nothing changed, when the table throttles the transaction", async () => {
    const w = await seeded();
    const before = structuredClone([...w.fake.rows]);
    w.fake.sent.length = 0;
    w.fake.cancelTransactions = [
      { Code: "None" },
      { Code: "None" },
      { Code: "ThrottlingError" },
    ];
    const answer = await retire(w, { id: "a-1" });
    expect(answer.status).toBe(503);
    expect(
      w.fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toHaveLength(1);
    w.fake.cancelTransactions = undefined;
    expect([...w.fake.rows]).toEqual(before);
  });

  it("is a 409 that says to try again, with nothing changed, when the feed keeps changing under it", async () => {
    const w = await seeded();
    const before = structuredClone([...w.fake.rows]);
    w.fake.cancelTransactions = [
      { Code: "TransactionConflict" },
      { Code: "TransactionConflict" },
    ];
    const answer = await retire(w, { id: "a-1" });
    expect(answer.status).toBe(409);
    expect(JSON.stringify(answer.body)).toContain("try again");
    w.fake.cancelTransactions = undefined;
    expect([...w.fake.rows]).toEqual(before);
  });

  it.each([
    ["no id", {}, "id"],
    ["an id that is not a slug", { id: "A b" }, "id"],
    ["an id that climbs out of its folder", { id: "../a-1" }, "id"],
    ["an id that is a number", { id: 7 }, "id"],
    ["a key that is not allowed", { id: "a-1", hard: true }, "send"],
  ])(
    "refuses %s with a 400 that says where, and calls no table",
    async (_name, body, where) => {
      const w = await seeded();
      w.fake.sent.length = 0;
      const answer = await retire(w, body);
      expect(answer.status).toBe(400);
      expect(JSON.stringify(answer.body)).toContain(where);
      expect(w.fake.sent).toEqual([]);
    },
  );

  it("is a 503, logged and saying nothing of the fault, when the table is down", async () => {
    const w = await seeded();
    breakTable(w.fake);
    const answer = await retire(w, { id: "a-1" });
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(w.log).toHaveBeenCalledOnce();
    w.fake.failWith = undefined;
    expect(
      (await w.study.listItems()).map((i) => i.manifest.id).sort(),
    ).toEqual(["a-1", "b-1", "c-1"]);
  });

  it("is a 503, with the item still live and in the feed, when the write fails", async () => {
    const w = await seeded();
    // The topics revision, the item, the topics and the feed are read; the write is the fifth call.
    w.fake.failAfter = 4;
    expect((await retire(w, { id: "a-1" })).status).toBe(503);
    w.fake.failAfter = undefined;
    expect((await w.study.listItems()).map((i) => i.manifest.id)).toContain(
      "a-1",
    );
    expect((await w.study.readFeed()).entries).toHaveLength(2);
  });
});

describe("POST /api/owner/retire, for an item that a topic lists", () => {
  /** The seeded world, with the topic t-1 live and listing b-1 and a-1. */
  async function withTopic(): Promise<World> {
    const w = await seeded();
    await putTopic(
      w.store,
      sampleTopic({
        id: "t-1",
        phases: [{ title: "Both", items: ["b-1", "a-1"] }],
      }),
      published,
    );
    return w;
  }

  it("is a 409 that names the live topic, and changes nothing: not the item, the feed or the topic", async () => {
    const w = await withTopic();
    const before = structuredClone([...w.fake.rows]);
    const answer = await retire(w, { id: "a-1" });
    expect(answer).toEqual({
      status: 409,
      body: {
        error:
          'a-1 is in the live topic "t-1": publish a version of the topic without it, or retire the topic, first; nothing was changed',
        topics: ["t-1"],
      },
    });
    expect([...w.fake.rows]).toEqual(before);
  });

  it("retires the item once the topic is retired", async () => {
    const w = await withTopic();
    await w.store.retireTopic("t-1", published);
    expect((await retire(w, { id: "a-1" })).status).toBe(200);
    expect(
      (await w.study.listItems()).map((i) => i.manifest.id).sort(),
    ).toEqual(["b-1", "c-1"]);
  });

  it("retires the item once a new version of the topic leaves it out", async () => {
    const w = await withTopic();
    await putTopic(
      w.store,
      sampleTopic({
        id: "t-1",
        version: 2,
        phases: [{ title: "One", items: ["b-1"] }],
      }),
      published,
    );
    expect((await retire(w, { id: "a-1" })).status).toBe(200);
  });

  it("retires an item that the topic does not list", async () => {
    const w = await withTopic();
    expect((await retire(w, { id: "c-1" })).status).toBe(200);
  });

  it("is a 503 when the topics cannot be read, and changes nothing", async () => {
    const w = await withTopic();
    const before = structuredClone([...w.fake.rows]);
    breakTable(w.fake);
    expect((await retire(w, { id: "c-1" })).status).toBe(503);
    w.fake.failWith = undefined;
    expect([...w.fake.rows]).toEqual(before);
  });
});
