import { randomUUID } from "node:crypto";
import {
  RESULTS_PAGE_MAX,
  ownerItemsSchema,
  type OwnerItem,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { breakTable, ownerRequest, ownerWorld } from "../testing/owner-world";
import { answerEvent, sampleManifest } from "../testing/sample";
import { getOwnerItems } from "./items";

type World = ReturnType<typeof ownerWorld>;

const published = "2026-12-04T08:00:00.000Z";

async function publish(
  w: World,
  id: string,
  over: Record<string, unknown> = {},
  at = published,
) {
  await w.store.putLiveItem(sampleManifest({ id, version: 1, ...over }), at);
}

async function items(w: World, query: Record<string, string> = {}) {
  return getOwnerItems(
    ownerRequest("GET", "/api/owner/items", { query }),
    w.deps,
  );
}

const listOf = (body: unknown): OwnerItem[] =>
  ownerItemsSchema.parse(body).items;

const seconds = (n: number) =>
  `2026-12-04T${String(Math.floor(n / 3600)).padStart(2, "0")}:${String(Math.floor(n / 60) % 60).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}.000Z`;

const answerOf = (item: string, n: number, correct = true) =>
  answerEvent({
    id: randomUUID(),
    item,
    received: seconds(n),
    data: { q: "obs-3", choice: 0, correct, firstTry: correct, step: "main" },
  });

describe("GET /api/owner/items", () => {
  it("is an empty list before anything is published, and reads no events", async () => {
    const w = ownerWorld();
    const answer = await items(w);
    expect(answer.status).toBe(200);
    expect(listOf(answer.body)).toEqual([]);
    expect(w.fake.sent).toEqual(["QueryCommand"]);
  });

  it("lists every item with its times and its scores", async () => {
    const w = ownerWorld();
    await publish(w, "a-1");
    await w.study.putEvent(answerOf("a-1", 100, true));
    await w.study.putEvent(answerOf("a-1", 200, false));
    const [item] = listOf((await items(w)).body);
    expect(item).toMatchObject({
      id: "a-1",
      version: 1,
      title: "The Observer pattern",
      track: "Java design patterns",
      kind: "deck",
      retired: false,
      publishedAt: published,
      retiredAt: null,
      firstStudiedAt: seconds(100),
      lastStudiedAt: seconds(200),
      scores: { answers: 2, correct: 1, firstTryCorrect: 1 },
    });
  });

  it("marks a retired item, with its time, and keeps its results", async () => {
    const w = ownerWorld();
    await publish(w, "a-1");
    await publish(w, "b-1");
    await w.study.putEvent(answerOf("a-1", 100));
    await w.store.retireItem("a-1", "2026-12-06T00:00:00.000Z");
    const list = listOf((await items(w)).body);
    const retired = list.find((item) => item.id === "a-1");
    expect(retired).toMatchObject({
      retired: true,
      retiredAt: "2026-12-06T00:00:00.000Z",
      scores: { answers: 1 },
    });
    expect(list.find((item) => item.id === "b-1")?.retired).toBe(false);
  });

  it("shows the live version after a new one was published", async () => {
    const w = ownerWorld();
    await publish(w, "a-1");
    await w.store.putLiveItem(
      sampleManifest({ id: "a-1", version: 3, title: "Observer, again" }),
      "2026-12-08T00:00:00.000Z",
    );
    const [item] = listOf((await items(w)).body);
    expect(item).toMatchObject({
      version: 3,
      title: "Observer, again",
      publishedAt: "2026-12-08T00:00:00.000Z",
    });
  });

  it("lists the earliest published first, and by id when two were published at once", async () => {
    const w = ownerWorld();
    await publish(w, "c-1", {}, "2026-12-03T00:00:00.000Z");
    await publish(w, "b-1", {}, published);
    await publish(w, "a-1", {}, published);
    expect(listOf((await items(w)).body).map((item) => item.id)).toEqual([
      "c-1",
      "a-1",
      "b-1",
    ]);
  });

  it("counts every event, across every page of results", async () => {
    const w = ownerWorld();
    await publish(w, "a-1");
    await publish(w, "b-1");
    const total = RESULTS_PAGE_MAX * 2 + 40;
    for (let n = 0; n < total; n++) {
      await w.study.putEvent(answerOf(n % 4 === 0 ? "b-1" : "a-1", n));
    }
    const list = listOf((await items(w)).body);
    expect(list.find((i) => i.id === "a-1")?.scores.answers).toBe(
      total - Math.ceil(total / 4),
    );
    expect(list.find((i) => i.id === "b-1")?.scores.answers).toBe(
      Math.ceil(total / 4),
    );
  });

  it("ignores events of an item that is not listed", async () => {
    const w = ownerWorld();
    await publish(w, "a-1");
    await w.study.putEvent(answerOf("ghost-1", 100));
    const list = listOf((await items(w)).body);
    expect(list.map((item) => item.id)).toEqual(["a-1"]);
    expect(list[0]?.scores.answers).toBe(0);
  });

  it("leaves a damaged item out and logs it, and lists the rest", async () => {
    const w = ownerWorld();
    await publish(w, "a-1");
    w.fake.rows.set("ITEM|broken", {
      pk: { S: "ITEM" },
      sk: { S: "broken" },
      manifest: { S: "{oops" },
    });
    expect(listOf((await items(w)).body).map((item) => item.id)).toEqual([
      "a-1",
    ]);
    expect(w.log).toHaveBeenCalledOnce();
  });
});

describe("GET /api/owner/items?track=", () => {
  it("lists only the items of that track, whatever their state", async () => {
    const w = ownerWorld();
    await publish(w, "a-1", { track: "Italian" });
    await publish(w, "b-1", { track: "Italian" });
    await publish(w, "c-1", { track: "Java design patterns" });
    await w.store.retireItem("b-1", published);
    const list = listOf((await items(w, { track: "Italian" })).body);
    expect(list.map((item) => item.id).sort()).toEqual(["a-1", "b-1"]);
  });

  it("counts only the events of the items it lists, and the same numbers as without the filter", async () => {
    const w = ownerWorld();
    await publish(w, "a-1", { track: "Italian" });
    await publish(w, "c-1", { track: "Java design patterns" });
    await w.study.putEvent(answerOf("a-1", 1));
    await w.study.putEvent(answerOf("c-1", 2));
    await w.study.putEvent(answerOf("c-1", 3));
    const filtered = listOf((await items(w, { track: "Italian" })).body);
    const all = listOf((await items(w)).body);
    expect(filtered).toEqual(all.filter((item) => item.track === "Italian"));
    expect(filtered[0]?.scores.answers).toBe(1);
  });

  it("matches the name exactly: not a part of it, and not in another case", async () => {
    const w = ownerWorld();
    await publish(w, "a-1", { track: "Italian" });
    for (const track of ["Ital", "italian", "Italian ", "Italian*"]) {
      expect(listOf((await items(w, { track })).body)).toEqual([]);
    }
  });

  it("takes a track name that has letters outside ASCII", async () => {
    const w = ownerWorld();
    await publish(w, "a-1", { track: "Perché? Così" });
    expect(
      listOf((await items(w, { track: "Perché? Così" })).body),
    ).toHaveLength(1);
  });

  it("is an empty list for a track with no items, and reads no events", async () => {
    const w = ownerWorld();
    await publish(w, "a-1", { track: "Italian" });
    w.fake.sent.length = 0;
    expect(listOf((await items(w, { track: "Chess" })).body)).toEqual([]);
    expect(w.fake.sent).toEqual(["QueryCommand"]);
  });

  it.each([
    ["an empty track", { track: "" }, "track"],
    ["a blank track", { track: "   " }, "track"],
    ["a track that is too long", { track: "x".repeat(61) }, "track"],
    ["a parameter that does not exist", { kind: "deck" }, "kind"],
  ])(
    "refuses %s with a 400 that says where, and reads nothing",
    async (_n, query, where) => {
      const w = ownerWorld();
      w.fake.sent.length = 0;
      const answer = await items(w, query);
      expect(answer.status).toBe(400);
      expect(JSON.stringify(answer.body)).toContain(where);
      expect(w.fake.sent).toEqual([]);
    },
  );
});

describe("GET /api/owner/items, when the store fails", () => {
  it("is a 503, logged, saying nothing of the fault, when the table is down", async () => {
    const w = ownerWorld();
    await publish(w, "a-1");
    breakTable(w.fake);
    const answer = await items(w);
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(w.log).toHaveBeenCalledOnce();
  });

  it("is a 503, with no half-counted answer, when the table fails while the events are read", async () => {
    const w = ownerWorld();
    await publish(w, "a-1");
    await w.study.putEvent(answerOf("a-1", 1));
    // The items are read, and then the events fail.
    w.fake.failAfter = 1;
    const answer = await items(w);
    expect(answer.status).toBe(503);
    expect(answer.body).not.toHaveProperty("items");
  });

  it("is a 503 when the table fails on a later page of events", async () => {
    const w = ownerWorld();
    await publish(w, "a-1");
    for (let n = 0; n < RESULTS_PAGE_MAX + 1; n++) {
      await w.study.putEvent(answerOf("a-1", n));
    }
    w.fake.failAfter = 2;
    expect((await items(w)).status).toBe(503);
  });

  it("stops, with a plain error, when the results do not advance, and does not loop for ever", async () => {
    const w = ownerWorld();
    await publish(w, "a-1");
    const cursor = `${seconds(1)}#${randomUUID()}`;
    w.deps.store.eventsSince = () =>
      Promise.resolve({ events: [], next: cursor });
    await expect(items(w)).rejects.toThrow("did not advance");
  });
});
