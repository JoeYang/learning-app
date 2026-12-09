import {
  progressIndexSchema,
  type ProgressIndex,
} from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { getProgress } from "./progress";
import { FakeDynamo } from "./testing/fake-dynamo";
import { doneEvent } from "./testing/sample";

const table = "study-site";

function setup() {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  const store = new DynamoStore(fake, table, log);
  return { fake, log, store, get: () => getProgress({ store, log }) };
}

/** A progress row as the table holds it; a field left undefined is not there. */
function setRow(
  fake: FakeDynamo,
  item: string,
  fields: {
    doneCount?: string | undefined;
    lastDoneAt?: string | undefined;
    resetAt?: string | undefined;
  },
): void {
  fake.rows.set(`PROGRESS|${item}`, {
    pk: { S: "PROGRESS" },
    sk: { S: item },
    ...(fields.doneCount === undefined
      ? {}
      : { doneCount: { N: fields.doneCount } }),
    ...(fields.lastDoneAt === undefined
      ? {}
      : { lastDoneAt: { S: fields.lastDoneAt } }),
    ...(fields.resetAt === undefined ? {} : { resetAt: { S: fields.resetAt } }),
  });
}

const itemsOf = (body: Record<string, unknown>) =>
  (body as ProgressIndex).progress.map((entry) => entry.item);

describe("GET /api/progress", () => {
  it("answers an empty list before anything is done", async () => {
    const { get } = setup();
    const answer = await get();
    expect([answer.status, answer.body]).toEqual([200, { progress: [] }]);
  });

  it("answers the progress the done events made, in the shape the schema defines", async () => {
    const { store, get } = setup();
    await store.putEvent(doneEvent({ item: "a-1" }));
    await store.putEvent(
      doneEvent({ item: "a-1", received: "2026-12-05T08:00:00.000Z" }),
    );
    const answer = await get();
    expect(answer.body).toEqual({
      progress: [
        {
          item: "a-1",
          done: 2,
          lastDoneAt: "2026-12-05T08:00:00.000Z",
          resetAt: null,
        },
      ],
    });
    expect(progressIndexSchema.safeParse(answer.body).success).toBe(true);
  });

  it("has no entry for an item with no events, or with events but no done", async () => {
    const { store, get } = setup();
    await store.putEvent(doneEvent({ item: "a-1" }));
    await store.putEvent(
      doneEvent({ item: "b-1", type: "rating", data: { rating: "too-easy" } }),
    );
    expect(itemsOf((await get()).body)).toEqual(["a-1"]);
  });

  it("answers a reset item with no done since as 0, with its reset time", async () => {
    const { fake, get } = setup();
    setRow(fake, "a-1", {
      doneCount: "0",
      resetAt: "2026-12-05T08:00:00.000Z",
    });
    expect((await get()).body).toEqual({
      progress: [
        {
          item: "a-1",
          done: 0,
          lastDoneAt: null,
          resetAt: "2026-12-05T08:00:00.000Z",
        },
      ],
    });
  });

  it("lists by item id, every item when they come in pages, and reads nothing but PROGRESS", async () => {
    const { fake, get } = setup();
    fake.pageSize = 2;
    for (const item of ["c-1", "a-1", "e-1", "b-1", "d-1"]) {
      setRow(fake, item, {
        doneCount: "1",
        lastDoneAt: "2026-12-05T08:00:00.000Z",
      });
    }
    expect(itemsOf((await get()).body)).toEqual([
      "a-1",
      "b-1",
      "c-1",
      "d-1",
      "e-1",
    ]);
    expect(fake.sent.filter((name) => name === "QueryCommand")).toHaveLength(3);
  });

  it.each([
    ["a count that is not a number", { doneCount: "lots" }],
    ["no count", { doneCount: undefined }],
    ["a count of 1 with no done time", { lastDoneAt: undefined }],
    ["a done time that is not a time", { lastDoneAt: "yesterday" }],
    ["a done time before the reset", { resetAt: "2026-12-06T08:00:00.000Z" }],
  ])(
    "leaves out a row with %s, logs its item, and still answers the rest",
    async (_name, over) => {
      const { fake, get, log } = setup();
      setRow(fake, "good-1", {
        doneCount: "1",
        lastDoneAt: "2026-12-05T08:00:00.000Z",
      });
      setRow(fake, "bad-1", {
        doneCount: "1",
        lastDoneAt: "2026-12-05T08:00:00.000Z",
        ...over,
      });
      const answer = await get();
      expect(answer.status).toBe(200);
      expect(itemsOf(answer.body)).toEqual(["good-1"]);
      expect(String(log.mock.calls[0]?.[0])).toContain("bad-1");
    },
  );
});

describe("GET /api/progress when the store fails", () => {
  it.each([
    ["at the first page", undefined],
    ["at a later page", 1],
  ])("is a 503 %s, and says nothing of the fault", async (_name, failAfter) => {
    const { fake, get, log } = setup();
    for (const item of ["a-1", "b-1", "c-1"]) {
      setRow(fake, item, {
        doneCount: "0",
        resetAt: "2026-12-05T08:00:00.000Z",
      });
    }
    fake.pageSize = 1;
    fake.failWith = new Error("connect ECONNREFUSED");
    fake.failAfter = failAfter;
    const answer = await get();
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(log).toHaveBeenCalledWith(
      "the study store failed",
      expect.anything(),
    );
  });
});
