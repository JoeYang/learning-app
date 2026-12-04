import { randomUUID } from "node:crypto";
import {
  RESULTS_PAGE_MAX,
  resultsPageSchema,
  type ResultsPage,
  type StudyEvent,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { answerEvent } from "../testing/sample";
import { breakTable, ownerRequest, ownerWorld } from "../testing/owner-world";
import { getResults } from "./results";

const eventAt = (received: string, over: Record<string, unknown> = {}) =>
  answerEvent({ id: randomUUID(), received, ...over });

const seconds = (n: number) =>
  `2026-12-04T09:${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}.000Z`;

async function results(
  world: ReturnType<typeof ownerWorld>,
  query: Record<string, string> = {},
) {
  return getResults(
    ownerRequest("GET", "/api/owner/results", { query }),
    world.deps,
  );
}

const pageOf = (body: unknown): ResultsPage => resultsPageSchema.parse(body);

describe("GET /api/owner/results", () => {
  it("answers an empty page with no next before anything has arrived", async () => {
    const world = ownerWorld();
    const answer = await results(world);
    expect(answer.status).toBe(200);
    expect(pageOf(answer.body)).toEqual({ events: [], next: null });
  });

  it("answers every event from the start by default, oldest first, as stored", async () => {
    const world = ownerWorld();
    const events = [seconds(30), seconds(10), seconds(20)].map((t) =>
      eventAt(t),
    );
    for (const event of events) {
      await world.study.putEvent(event);
    }
    const page = pageOf((await results(world)).body);
    expect(page.events.map((event) => event.received)).toEqual([
      seconds(10),
      seconds(20),
      seconds(30),
    ]);
    expect(page.events).toContainEqual(events[0]);
    expect(page.next).toBeNull();
  });

  it("answers the events received since a time, that time included", async () => {
    const world = ownerWorld();
    for (const n of [5, 10, 15, 20]) {
      await world.study.putEvent(eventAt(seconds(n)));
    }
    const page = pageOf((await results(world, { since: seconds(10) })).body);
    expect(page.events.map((event) => event.received)).toEqual([
      seconds(10),
      seconds(15),
      seconds(20),
    ]);
  });

  it("reads a time without milliseconds as the same moment with .000", async () => {
    const world = ownerWorld();
    await world.study.putEvent(eventAt("2026-12-04T09:00:10.000Z"));
    await world.study.putEvent(eventAt("2026-12-04T09:00:09.999Z"));
    const page = pageOf(
      (await results(world, { since: "2026-12-04T09:00:10Z" })).body,
    );
    expect(page.events.map((event) => event.received)).toEqual([
      "2026-12-04T09:00:10.000Z",
    ]);
  });

  it("answers every type of event", async () => {
    const world = ownerWorld();
    await world.study.putEvent(
      eventAt(seconds(1), { type: "rating", data: { rating: "too-easy" } }),
    );
    await world.study.putEvent(eventAt(seconds(2), { type: "done", data: {} }));
    const page = pageOf((await results(world)).body);
    expect(page.events.map((event) => event.type)).toEqual(["rating", "done"]);
  });

  it("pages by 500 with a cursor, and no event is lost or repeated between pages", async () => {
    const world = ownerWorld();
    const total = RESULTS_PAGE_MAX * 2 + 3;
    const events: StudyEvent[] = [];
    for (let n = 0; n < total; n++) {
      // Some are received at the same millisecond, so that a page ends among them.
      events.push(eventAt(seconds(Math.floor(n / 3))));
    }
    for (const event of events) {
      await world.study.putEvent(event);
    }
    const seen: string[] = [];
    let query: Record<string, string> = {};
    let pages = 0;
    for (;;) {
      const page = pageOf((await results(world, query)).body);
      pages += 1;
      expect(page.events.length).toBeLessThanOrEqual(RESULTS_PAGE_MAX);
      seen.push(...page.events.map((event) => event.id));
      if (page.next === null) {
        break;
      }
      query = { after: page.next };
    }
    expect(pages).toBe(3);
    expect(seen).toHaveLength(total);
    expect(new Set(seen)).toEqual(new Set(events.map((event) => event.id)));
  });

  it("takes since and the cursor together, and starts after the cursor", async () => {
    const world = ownerWorld();
    for (let n = 0; n < RESULTS_PAGE_MAX + 5; n++) {
      await world.study.putEvent(eventAt(seconds(n)));
    }
    const first = pageOf((await results(world, { since: seconds(0) })).body);
    expect(first.events).toHaveLength(RESULTS_PAGE_MAX);
    const second = pageOf(
      (await results(world, { since: seconds(0), after: first.next ?? "" }))
        .body,
    );
    expect(second.events).toHaveLength(5);
    expect(second.next).toBeNull();
  });

  it("includes an event that is stored after an earlier page was read, in a later one", async () => {
    const world = ownerWorld();
    for (let n = 0; n < RESULTS_PAGE_MAX + 1; n++) {
      await world.study.putEvent(eventAt(seconds(n)));
    }
    const first = pageOf((await results(world)).body);
    const late = eventAt("2026-12-04T23:00:00.000Z");
    await world.study.putEvent(late);
    const second = pageOf(
      (await results(world, { after: first.next ?? "" })).body,
    );
    expect(second.events.at(-1)).toEqual(late);
    expect(second.next).toBeNull();
  });

  it.each([
    ["a since that is not a time", { since: "yesterday" }, "since"],
    ["a since with an offset", { since: "2026-12-04T09:00:00+10:00" }, "since"],
    ["a since that is a date only", { since: "2026-12-04" }, "since"],
    [
      "a since that is not a real day",
      { since: "2026-02-30T00:00:00Z" },
      "since",
    ],
    ["an empty since", { since: "" }, "since"],
    ["a cursor that is not one", { after: "abc" }, "after"],
    ["an empty cursor", { after: "" }, "after"],
    ["a cursor with no id", { after: "2026-12-04T09:00:00.000Z#" }, "after"],
    ["a parameter that does not exist", { limit: "5" }, "limit"],
  ])("refuses %s with a 400 that says where", async (_name, query, where) => {
    const world = ownerWorld();
    const answer = await results(world, query);
    expect(answer.status).toBe(400);
    expect(JSON.stringify(answer.body)).toContain(where);
    expect(world.fake.sent).toEqual([]);
  });

  it("does not repeat a bad value in its answer", async () => {
    const world = ownerWorld();
    const answer = await results(world, { since: "<script>alert(1)</script>" });
    expect(answer.status).toBe(400);
    expect(JSON.stringify(answer.body)).not.toContain("alert");
  });

  it("is a 503, logged, and says nothing of the fault, when the table is down", async () => {
    const world = ownerWorld();
    breakTable(world.fake);
    const answer = await results(world);
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(world.log).toHaveBeenCalledOnce();
  });

  it("is a 503 when the table fails on a later page", async () => {
    const world = ownerWorld();
    for (let n = 0; n < RESULTS_PAGE_MAX + 1; n++) {
      await world.study.putEvent(eventAt(seconds(n)));
    }
    const first = pageOf((await results(world)).body);
    world.fake.failAfter = 0;
    expect((await results(world, { after: first.next ?? "" })).status).toBe(
      503,
    );
  });

  it("leaves a fault that is not the store's to be a plain 500 up the line", async () => {
    const world = ownerWorld();
    world.deps.store.eventsSince = () => Promise.reject(new RangeError("bug"));
    await expect(results(world)).rejects.toThrow(RangeError);
  });
});
