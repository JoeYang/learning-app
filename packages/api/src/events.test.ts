import {
  MAX_BATCH_EVENTS,
  eventBatchAnswerSchema,
  type EventBatchAnswer,
} from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { postEvents } from "./events";
import { FakeDynamo } from "./testing/fake-dynamo";
import { answerInput } from "./testing/sample";
import type { Request } from "./types";

const table = "study-site";
const clock = new Date("2026-12-04T09:30:00.123Z");
const stamp = "2026-12-04T09:30:00.123Z";

function setup(now: () => Date = () => clock) {
  const fake = new FakeDynamo(table);
  const store = new DynamoStore(fake, table);
  const log = vi.fn();
  const post = (body: Record<string, unknown>) =>
    postEvents(requestOf(body), { store, now, log });
  return { fake, store, log, post };
}

function requestOf(body: Record<string, unknown>): Request {
  return {
    method: "POST",
    path: "/api/events",
    headers: {},
    cookies: [],
    body,
  };
}

const batch = (...events: unknown[]) => ({ events });

/** A text that holds `part`, for a comparison with toEqual. */
const holding = (part: string): string =>
  expect.stringContaining(part) as string;

/** What the table holds of events: the events themselves, parsed from their items. */
function storedEvents(fake: FakeDynamo): Record<string, unknown>[] {
  return [...fake.rows.values()]
    .filter((row) => row.pk?.S === "EVENT")
    .map(
      (row) => JSON.parse(row.event?.S ?? "null") as Record<string, unknown>,
    );
}

const idsOf = (events: Record<string, unknown>[]) =>
  events.map((event) => event.id);

describe("POST /api/events: a good batch", () => {
  it("stores every event and answers its ids, in the order sent", async () => {
    const { fake, post } = setup();
    const events = [answerInput(), answerInput(), answerInput()];
    const answer = await post(batch(...events));
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({ stored: idsOf(events), refused: [] });
    expect(storedEvents(fake)).toHaveLength(3);
  });

  it("answers in the shape the schema defines", async () => {
    const { post } = setup();
    const answer = await post(
      batch(answerInput(), answerInput({ type: "nope" })),
    );
    expect(eventBatchAnswerSchema.safeParse(answer.body).success).toBe(true);
  });

  it("keeps the phone's time in at and adds the server's time in received", async () => {
    const { fake, post } = setup();
    const event = answerInput({ at: "2026-12-03T22:15:00.000Z" });
    await post(batch(event));
    expect(storedEvents(fake)).toEqual([{ ...event, received: stamp }]);
  });

  it("reads the clock once for the whole batch", async () => {
    let calls = 0;
    const { fake, post } = setup(() => {
      calls += 1;
      return new Date(clock.getTime() + calls * 1000);
    });
    await post(batch(answerInput(), answerInput(), answerInput()));
    expect(calls).toBe(1);
    expect(
      new Set(storedEvents(fake).map((event) => event.received)).size,
    ).toBe(1);
  });

  it("stores events of every type", async () => {
    const { fake, post } = setup();
    const session = answerInput().session;
    const events = [
      answerInput({ type: "progress", data: { at: 2, of: 5 } }),
      answerInput({ type: "done", data: {} }),
      answerInput({ type: "rating", data: { rating: "about-right" } }),
    ].map((event) => ({ ...event, session }));
    const answer = await post(batch(...events));
    expect((answer.body as EventBatchAnswer).refused).toEqual([]);
    expect(storedEvents(fake)).toHaveLength(3);
  });

  it("takes exactly the most events a batch may hold", async () => {
    const { fake, post } = setup();
    const events = Array.from({ length: MAX_BATCH_EVENTS }, () =>
      answerInput(),
    );
    const answer = await post(batch(...events));
    expect(answer.status).toBe(200);
    expect((answer.body as EventBatchAnswer).stored).toHaveLength(
      MAX_BATCH_EVENTS,
    );
    expect(storedEvents(fake)).toHaveLength(MAX_BATCH_EVENTS);
  });
});

describe("POST /api/events: the same batch again", () => {
  it("stores each event once when the same batch is sent twice, and both answers list the ids", async () => {
    const { fake, post } = setup();
    const events = [answerInput(), answerInput()];
    const first = await post(batch(...events));
    const second = await post(batch(...events));
    expect(first.body).toEqual({ stored: idsOf(events), refused: [] });
    expect(second.body).toEqual({ stored: idsOf(events), refused: [] });
    expect(storedEvents(fake)).toHaveLength(2);
  });

  it("stores each event once when the same batch is sent twice, later, with another received", async () => {
    let n = 0;
    const { fake, post } = setup(
      () => new Date(clock.getTime() + 60_000 * n++),
    );
    const events = [answerInput(), answerInput()];
    await post(batch(...events));
    const second = await post(batch(...events));
    expect((second.body as EventBatchAnswer).stored).toEqual(idsOf(events));
    expect(storedEvents(fake)).toHaveLength(2);
    expect(new Set(storedEvents(fake).map((e) => e.received))).toEqual(
      new Set([stamp]),
    );
  });

  it("stores each event once when the same batch is sent twice at once", async () => {
    const { fake, post } = setup();
    const events = Array.from({ length: 10 }, () => answerInput());
    const [first, second] = await Promise.all([
      post(batch(...events)),
      post(batch(...events)),
    ]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect((first.body as EventBatchAnswer).stored).toEqual(idsOf(events));
    expect((second.body as EventBatchAnswer).stored).toEqual(idsOf(events));
    expect(storedEvents(fake)).toHaveLength(10);
    expect(
      [...fake.rows.keys()].filter((k) => k.startsWith("ID|")),
    ).toHaveLength(10);
  });

  it("stores a batch that overlaps an earlier one only for what is new", async () => {
    const { fake, post } = setup();
    const [a, b, c] = [answerInput(), answerInput(), answerInput()];
    await post(batch(a, b));
    const answer = await post(batch(b, c));
    expect((answer.body as EventBatchAnswer).stored).toEqual(idsOf([b, c]));
    expect(storedEvents(fake)).toHaveLength(3);
  });

  it("stores an id twice in one batch once, and lists it once", async () => {
    const { fake, post } = setup();
    const event = answerInput();
    const answer = await post(batch(event, answerInput(), { ...event }));
    expect((answer.body as EventBatchAnswer).stored).toHaveLength(2);
    expect((answer.body as EventBatchAnswer).refused).toEqual([]);
    expect(storedEvents(fake)).toHaveLength(2);
  });

  it("refuses the second of two events that share an id but differ, and keeps the first", async () => {
    const { fake, post } = setup();
    const first = answerInput();
    const second = { ...first, item: "sql-joins-2" };
    const answer = await post(batch(first, second));
    expect(answer.body).toEqual({
      stored: [first.id],
      refused: [{ index: 1, id: first.id, reason: holding("batch") }],
    });
    expect(storedEvents(fake)).toEqual([{ ...first, received: stamp }]);
  });
});

describe("POST /api/events: an id that is used for another event", () => {
  it("refuses it and keeps the first event", async () => {
    const { fake, post } = setup();
    const first = answerInput();
    await post(batch(first));
    const other = { ...first, item: "sql-joins-2" };
    const answer = await post(batch(other, answerInput()));
    const body = answer.body as EventBatchAnswer;
    expect(body.refused).toEqual([
      { index: 0, id: first.id, reason: holding("id") },
    ]);
    expect(body.stored).toHaveLength(1);
    expect(storedEvents(fake).find((e) => e.id === first.id)).toEqual({
      ...first,
      received: stamp,
    });
  });

  it("refuses a second copy of the other event in the same batch as well", async () => {
    const { post } = setup();
    const first = answerInput();
    await post(batch(first));
    const other = { ...first, item: "sql-joins-2" };
    const answer = await post(batch(other, { ...other }));
    expect(
      (answer.body as EventBatchAnswer).refused.map((r) => r.index),
    ).toEqual([0, 1]);
    expect((answer.body as EventBatchAnswer).stored).toEqual([]);
  });
});
