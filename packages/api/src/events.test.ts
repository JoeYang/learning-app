import {
  MAX_BATCH_EVENTS,
  REFUSED_REASON_MAX,
  eventBatchAnswerSchema,
  type EventBatchAnswer,
} from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { postEvents } from "./events";
import type { StudyStore } from "./store";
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
    query: {},
    body,
  };
}

const batch = (...events: unknown[]) => ({ events });

/** A text that holds `part`, for a comparison with toEqual. */
const holding = (part: string): string =>
  expect.stringContaining(part) as string;
/** Any text, for a comparison with toEqual. */
const someText = (): string => expect.any(String) as string;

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

describe("POST /api/events: events that are not valid", () => {
  it("refuses an input that has received: only the server sets it", async () => {
    const { fake, post } = setup();
    const event = answerInput({ received: "2020-01-01T00:00:00.000Z" });
    const answer = await post(batch(event));
    expect(answer.body).toEqual({
      stored: [],
      refused: [{ index: 0, id: event.id, reason: holding("received") }],
    });
    expect(fake.rows.size).toBe(0);
  });

  it("refuses a reset event, with or without received: only the server writes one", async () => {
    const { fake, post } = setup();
    const bare = answerInput({ type: "reset", data: {} });
    const withReceived = answerInput({
      type: "reset",
      data: {},
      received: stamp,
    });
    const answer = await post(batch(bare, withReceived));
    expect(answer.body).toEqual({
      stored: [],
      refused: [
        { index: 0, id: bare.id, reason: holding("type") },
        { index: 1, id: withReceived.id, reason: holding("type") },
      ],
    });
    expect(fake.rows.size).toBe(0);
  });

  it("names each bad event by its place and its id, stores the good ones and keeps going", async () => {
    const { fake, post } = setup();
    const good1 = answerInput();
    const good2 = answerInput();
    const badType = answerInput({ type: "nope" });
    const badData = answerInput({
      data: {
        q: "obs-3",
        choice: 9,
        correct: true,
        firstTry: true,
        step: "main",
      },
    });
    const answer = await post(batch(good1, badType, good2, badData));
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      stored: [good1.id, good2.id],
      refused: [
        { index: 1, id: badType.id, reason: someText() },
        {
          index: 3,
          id: badData.id,
          reason: holding("data.choice"),
        },
      ],
    });
    expect(storedEvents(fake)).toHaveLength(2);
  });

  it.each([
    ["null", null, null],
    ["a number", 7, null],
    ["a string", "text", null],
    ["a list", [], null],
    ["an empty object", {}, null],
    ["an event with no id", answerInput({ id: undefined }), null],
    ["an id that is a number", answerInput({ id: 5 }), null],
    [
      "an id that is not a UUID",
      answerInput({ id: "not-a-uuid" }),
      "not-a-uuid",
    ],
    [
      "an id that is too long to repeat",
      answerInput({ id: "x".repeat(65) }),
      null,
    ],
    ["an unknown type", answerInput({ type: "nope" }), "keep"],
    ["no item", answerInput({ item: undefined }), "keep"],
    ["an item that is not a slug", answerInput({ item: "Not A Slug" }), "keep"],
    ["no session", answerInput({ session: undefined }), "keep"],
    ["an at that is not a time", answerInput({ at: "yesterday" }), "keep"],
    [
      "an at with an offset",
      answerInput({ at: "2026-12-04T09:00:00+10:00" }),
      "keep",
    ],
    ["no data", answerInput({ data: undefined }), "keep"],
    ["data of another type", answerInput({ type: "done" }), "keep"],
    ["an unknown key", answerInput({ extra: 1 }), "keep"],
  ])("refuses %s, names it, and stores nothing", async (_name, event, id) => {
    const { fake, post } = setup();
    const answer = await post(batch(event));
    const body = answer.body as EventBatchAnswer;
    expect(answer.status).toBe(200);
    expect(body.stored).toEqual([]);
    expect(body.refused).toHaveLength(1);
    const expectedId = id === "keep" ? (event as { id: string }).id : id;
    expect(body.refused[0]).toEqual({
      index: 0,
      id: expectedId,
      reason: someText(),
    });
    expect(body.refused[0]?.reason.length).toBeGreaterThan(0);
    expect(fake.rows.size).toBe(0);
  });

  it("gives a short reason from the first problem, and never the value that was sent", async () => {
    const { post } = setup();
    const secret = "a-very-secret-value";
    const event = answerInput({
      data: {
        q: "obs-3",
        choice: 0,
        correct: true,
        firstTry: true,
        step: secret,
      },
    });
    const answer = await post(batch(event));
    const reason = (answer.body as EventBatchAnswer).refused[0]?.reason ?? "";
    expect(reason).toContain("data.step");
    expect(reason).not.toContain(secret);
  });

  it("cuts a reason that would be too long", async () => {
    const { post } = setup();
    const event = answerInput({ ["k".repeat(1000)]: 1 });
    const answer = await post(batch(event));
    const reason = (answer.body as EventBatchAnswer).refused[0]?.reason ?? "";
    expect(reason.length).toBeLessThanOrEqual(REFUSED_REASON_MAX);
    expect(eventBatchAnswerSchema.safeParse(answer.body).success).toBe(true);
  });
});

describe("POST /api/events: a batch that is not a batch", () => {
  it.each([
    ["no events", {}],
    ["events that is not a list", { events: {} }],
    ["events that is null", { events: null }],
    ["an empty list", { events: [] }],
    [
      "more events than a batch may hold",
      {
        events: Array.from({ length: MAX_BATCH_EVENTS + 1 }, () =>
          answerInput(),
        ),
      },
    ],
    ["an unknown key", { events: [answerInput()], extra: true }],
    ["a received key", { events: [answerInput()], received: stamp }],
  ])("is a 400 that stores nothing for %s", async (_name, body) => {
    const { fake, post } = setup();
    const answer = await post(body);
    expect(answer.status).toBe(400);
    expect(typeof answer.body.error).toBe("string");
    expect(fake.sent).toEqual([]);
    expect(fake.rows.size).toBe(0);
  });

  it("is a 400 for a request that has no body at all", async () => {
    const { fake, store } = setup();
    const request: Request = { ...requestOf({}) };
    delete (request as { body?: unknown }).body;
    const answer = await postEvents(request, {
      store,
      now: () => clock,
      log: vi.fn(),
    });
    expect(answer.status).toBe(400);
    expect(fake.sent).toEqual([]);
  });
});

describe("POST /api/events: the store fails", () => {
  const down = Object.assign(new Error("connect ECONNREFUSED"), {
    code: "ECONNREFUSED",
  });

  it("is a 503 for the whole batch when the store is down at the start, and stores nothing", async () => {
    const { fake, post, log } = setup();
    fake.failWith = down;
    const answer = await post(batch(answerInput(), answerInput()));
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(fake.rows.size).toBe(0);
    expect(log).toHaveBeenCalledOnce();
  });

  it("is a 503 when the store fails midway, and a resend after it is back stores each event once", async () => {
    const { fake, post } = setup();
    const events = Array.from({ length: 5 }, () => answerInput());
    fake.failAfter = 3;
    const failed = await post(batch(...events));
    expect(failed.status).toBe(503);
    expect(storedEvents(fake)).toHaveLength(3);
    fake.failAfter = undefined;
    const resent = await post(batch(...events));
    expect(resent.status).toBe(200);
    expect(resent.body).toEqual({ stored: idsOf(events), refused: [] });
    expect(storedEvents(fake)).toHaveLength(5);
  });

  it("is a 503 even when some events in the batch were bad: nothing is said of them", async () => {
    const { fake, post } = setup();
    fake.failWith = down;
    const answer = await post(
      batch(answerInput({ type: "nope" }), answerInput()),
    );
    expect(answer.status).toBe(503);
    expect(answer.body).not.toHaveProperty("refused");
  });

  it("does not hide a bug as a 503: a fault that is not a StoreError goes up", async () => {
    const bug = new RangeError("a bug");
    const store = {
      putEvent: () => Promise.reject(bug),
    } as unknown as StudyStore;
    await expect(
      postEvents(requestOf(batch(answerInput())), {
        store,
        now: () => clock,
        log: vi.fn(),
      }),
    ).rejects.toBe(bug);
  });
});
