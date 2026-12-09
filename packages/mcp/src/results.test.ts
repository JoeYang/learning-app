import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { StudyEvent } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  fetchEvents,
  freshEvents,
  newestReceived,
  syncResults,
} from "./results";
import { readLocalEvents } from "./results-file";
import { answerEvent, idN, minutesPast9, resetEvent } from "./testing/events";
import { FakeApi } from "./testing/fake-api";
import { clientFor, failureOf } from "./testing/harness";
import type { Paths } from "./types";

let fake: FakeApi;
let dir: string;
let paths: Paths;
beforeEach(async () => {
  fake = await FakeApi.start({ pageSize: 3 });
  dir = await mkdtemp(join(tmpdir(), "study-sync-"));
  paths = {
    repoRoot: dir,
    resultsFile: join(dir, "results", "events.jsonl"),
    contentDir: join(dir, "content"),
    sessionFile: join(dir, "session.json"),
  };
});
afterEach(async () => {
  await fake.close();
  await rm(dir, { recursive: true, force: true });
});

const sync = () => syncResults(clientFor(fake), paths);
const event = (n: number, minute = n): StudyEvent =>
  answerEvent({ id: idN(n), received: minutesPast9(minute) });

async function localIds(): Promise<string[]> {
  return (await readLocalEvents(paths.resultsFile)).map((e) => e.id);
}

describe("newestReceived", () => {
  it("is the latest time, compared as a moment and not as text", () => {
    const events = [
      answerEvent({ received: "2026-12-04T09:30:00.500Z" }),
      answerEvent({ received: "2026-12-04T09:30:01Z" }),
      answerEvent({ received: "2026-12-04T09:30:00.900Z" }),
    ];
    expect(newestReceived(events)).toBe(Date.parse("2026-12-04T09:30:01Z"));
  });

  it("is undefined for no events", () => {
    expect(newestReceived([])).toBeUndefined();
  });
});

describe("freshEvents", () => {
  it("drops the ids it has and the ids that came twice, and sorts by time and then id", () => {
    const fresh = freshEvents(new Set([idN(1)]), [
      event(1),
      event(5, 3),
      event(4, 3),
      event(4, 3),
      event(2, 1),
    ]);
    expect(fresh.map((e) => e.id)).toEqual([idN(2), idN(4), idN(5)]);
  });

  it("keeps the first of two events with one id", () => {
    const first = answerEvent({
      id: idN(1),
      received: minutesPast9(1),
      correct: true,
    });
    const second = answerEvent({
      id: idN(1),
      received: minutesPast9(2),
      correct: false,
    });
    expect(freshEvents(new Set(), [first, second])).toEqual([first]);
  });
});

describe("fetchEvents", () => {
  it("reads every page, sending since the whole way and the cursor of the page before", async () => {
    fake.store.events.push(...[1, 2, 3, 4, 5, 6, 7].map((n) => event(n)));
    const events = await fetchEvents(clientFor(fake), minutesPast9(0));
    expect(events.map((e) => e.id)).toEqual([1, 2, 3, 4, 5, 6, 7].map(idN));
    const calls = fake.requestsTo("/api/owner/results");
    expect(calls).toHaveLength(3);
    expect(calls.map((c) => c.query.since)).toEqual(
      Array(3).fill(minutesPast9(0)),
    );
    expect(calls[0]?.query.after).toBeUndefined();
    expect(calls[1]?.query.after).toBe(`${minutesPast9(3)}#${idN(3)}`);
    expect(calls[2]?.query.after).toBe(`${minutesPast9(6)}#${idN(6)}`);
  });

  it("sends no since when there is none", async () => {
    await fetchEvents(clientFor(fake), undefined);
    expect(fake.requestsTo("/api/owner/results")[0]?.query).toEqual({});
  });

  it("stops when a site gives the same cursor twice, in place of asking for ever", async () => {
    const cursor = `${minutesPast9(1)}#${idN(1)}`;
    fake.routes.unshift((request) =>
      request.path === "/api/owner/results"
        ? { status: 200, body: { events: [], next: cursor } }
        : undefined,
    );
    const error = await failureOf(fetchEvents(clientFor(fake), undefined));
    expect(error.kind).toBe("unexpected");
    expect(error.message).toContain("cursor");
    expect(fake.requestsTo("/api/owner/results")).toHaveLength(2);
  });
});

describe("syncResults", () => {
  it("writes the events of every page, oldest first, one on each line, and says how many", async () => {
    fake.store.events.push(...[5, 1, 3, 2, 4, 7, 6].map((n) => event(n)));
    const text = await sync();
    expect(text).toContain("7 new events → results/events.jsonl");
    expect(await localIds()).toEqual([1, 2, 3, 4, 5, 6, 7].map(idN));
    const raw = await readFile(paths.resultsFile, "utf8");
    expect(raw.endsWith("\n")).toBe(true);
    expect(raw.split("\n")).toHaveLength(8);
  });

  it("writes each event once when it is run twice", async () => {
    fake.store.events.push(...[1, 2, 3, 4].map((n) => event(n)));
    await sync();
    const before = await readFile(paths.resultsFile);
    const second = await sync();
    expect(second).toContain("0 new events");
    expect(await readFile(paths.resultsFile)).toEqual(before);
    expect(await localIds()).toHaveLength(4);
  });

  it("asks from 15 minutes before the newest event it has, and from the start when it has none", async () => {
    fake.store.events.push(event(1, 1), event(2, 40));
    await sync();
    await sync();
    const [first, second] = fake
      .requestsTo("/api/owner/results")
      .filter((r) => r.query.after === undefined);
    expect(first?.query.since).toBeUndefined();
    expect(second?.query.since).toBe(minutesPast9(25));
  });

  it("picks up a late event that the site stored inside the overlap", async () => {
    fake.store.events.push(event(1, 1), event(2, 40));
    await sync();
    // Stored after the sync, with a time 10 minutes before the newest: a slow Lambda's clock.
    fake.store.events.push(event(3, 30));
    expect(await sync()).toContain("1 new event");
    expect(await localIds()).toEqual([idN(1), idN(2), idN(3)]);
  });

  it("stores the resets with the other events, and counts after a reset that the file already has", async () => {
    fake.store.events.push(
      event(1, 1),
      resetEvent({ id: idN(2), received: minutesPast9(40) }),
    );
    expect(await sync()).toContain("resets: java-observer-1");
    // Stored after the sync, inside the overlap, but before the reset by the server's time.
    fake.store.events.push(event(3, 30));
    const text = await sync();
    expect(text).toContain("1 new event");
    expect(text).not.toContain("answers:");
    expect(await localIds()).toEqual([idN(1), idN(2), idN(3)]);
  });

  it("does not pick up a late event that is older than the overlap: a documented limit", async () => {
    fake.store.events.push(event(1, 1), event(2, 40));
    await sync();
    fake.store.events.push(event(3, 20));
    await sync();
    expect(await localIds()).toEqual([idN(1), idN(2)]);
  });

  it("writes an event that is repeated across pages once", async () => {
    const [a, b, c] = [event(1), event(2), event(3)];
    const pages = [
      { events: [a, b], next: `${b.received}#${b.id}` },
      { events: [b, c], next: null },
    ];
    let call = 0;
    fake.routes.unshift((request) =>
      request.path === "/api/owner/results"
        ? { status: 200, body: pages[call++] }
        : undefined,
    );
    await sync();
    expect(await localIds()).toEqual([idN(1), idN(2), idN(3)]);
  });

  it("makes the results folder when it is missing, and none when there is nothing to write", async () => {
    await sync();
    await expect(readdir(join(dir, "results"))).rejects.toThrow();
    fake.store.events.push(event(1));
    await sync();
    expect(await readdir(join(dir, "results"))).toEqual(["events.jsonl"]);
  });

  it("leaves the results of two syncs at once as each event once", async () => {
    fake.store.events.push(...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => event(n)));
    const [a, b] = await Promise.all([sync(), sync()]);
    expect([a, b].filter((text) => text.includes("8 new events"))).toHaveLength(
      1,
    );
    expect([a, b].filter((text) => text.includes("0 new events"))).toHaveLength(
      1,
    );
    expect(await localIds()).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(idN));
  });

  it("keeps the old content, adding a missing line feed", async () => {
    await mkdir(join(dir, "results"));
    const old = JSON.stringify(event(1));
    await writeFile(paths.resultsFile, old);
    fake.store.events.push(event(1), event(2));
    await sync();
    const text = await readFile(paths.resultsFile, "utf8");
    expect(text.startsWith(`${old}\n`)).toBe(true);
    expect(await localIds()).toEqual([idN(1), idN(2)]);
  });
});
