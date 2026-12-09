import {
  RESET_ITEMS_MAX,
  resetTopicAnswerSchema,
} from "@joes-learning-app/schema";
import { TransactWriteItemsCommand } from "@aws-sdk/client-dynamodb";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore, type StoreClient } from "./dynamo-store";
import { postResetTopic } from "./reset";
import { FakeDynamo } from "./testing/fake-dynamo";
import { anotherTopicWrite, writeBetween } from "./testing/interleave";
import { doneEvent, sampleTopic } from "./testing/sample";
import type { Request } from "./types";

const table = "study-site";
const now = new Date("2026-12-12T06:30:00.000Z");
const at = now.toISOString();

function setup(client?: (fake: FakeDynamo) => StoreClient) {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  const store = new DynamoStore(client?.(fake) ?? fake, table, log);
  const clock = vi.fn(() => now);
  const post = (body: unknown) =>
    postResetTopic(request(body), { store, now: clock, log });
  return { fake, log, store, clock, post };
}

function request(body: unknown): Request {
  return {
    method: "POST",
    path: "/api/topics/reset",
    query: {},
    headers: {},
    cookies: [],
    body,
  } as unknown as Request;
}

function setTopic(
  fake: FakeDynamo,
  id: string,
  items: readonly string[],
  retired = false,
): void {
  fake.rows.set(`TOPIC|${id}`, {
    pk: { S: "TOPIC" },
    sk: { S: id },
    topic: {
      S: JSON.stringify(
        sampleTopic({ id, phases: [{ title: "All", items: [...items] }] }),
      ),
    },
    publishedAt: { S: "2026-12-04T08:00:00.000Z" },
    version: { N: "1" },
    ...(retired ? { retired: { BOOL: true }, retiredAt: { S: at } } : {}),
  });
}

/** A client that cancels the first `n` transactions as lost races, and then is the table. */
function losing(n: number) {
  return (fake: FakeDynamo): StoreClient => {
    let left = n;
    return {
      send: ((command: unknown) => {
        if (command instanceof TransactWriteItemsCommand && left > 0) {
          left -= 1;
          const cancel = Object.assign(new Error("cancelled"), {
            name: "TransactionCanceledException",
            CancellationReasons: [{ Code: "TransactionConflict" }],
          });
          return Promise.reject(cancel);
        }
        return (fake.send as (c: unknown) => Promise<unknown>)(command);
      }) as StoreClient["send"],
    };
  };
}

const writes = (fake: FakeDynamo) =>
  fake.sent.filter((name) => name === "TransactWriteItemsCommand").length;

describe("POST /api/topics/reset", () => {
  it("resets every item of the topic and answers them, in the topic's order, with the time", async () => {
    const { fake, store, post } = setup();
    setTopic(fake, "t-1", ["c-1", "a-1", "b-1"]);
    await store.putEvent(doneEvent({ item: "a-1" }));
    const answer = await post({ id: "t-1" });
    expect(answer.status).toBe(200);
    expect(resetTopicAnswerSchema.parse(answer.body)).toEqual({
      id: "t-1",
      items: ["c-1", "a-1", "b-1"],
      resetAt: at,
    });
    expect((await store.listProgress()).map((p) => [p.item, p.done])).toEqual([
      ["a-1", 0],
      ["b-1", 0],
      ["c-1", 0],
    ]);
  });

  it.each([
    ["no id", {}],
    ["an id that is not a slug", { id: "Not a slug" }],
    ["an id that is not a string", { id: 7 }],
    ["another key", { id: "t-1", items: ["a-1"] }],
    ["a list", [{ id: "t-1" }]],
  ])(
    "is a 400 for a body with %s, says where, and reads nothing",
    async (_name, body) => {
      const { fake, post } = setup();
      setTopic(fake, "t-1", ["a-1"]);
      const answer = await post(body);
      expect(answer.status).toBe(400);
      expect(String(answer.body.error)).toMatch(/^send \{"id": <topic>\}; /);
      expect(fake.sent).toEqual([]);
    },
  );

  it.each([
    ["an unknown topic", false],
    ["a retired topic", true],
  ])("is a 404 for %s, and writes nothing", async (_name, retired) => {
    const { fake, post } = setup();
    if (retired) {
      setTopic(fake, "t-1", ["a-1"], true);
    }
    const before = new Map(fake.rows);
    const answer = await post({ id: "t-1" });
    expect([answer.status, answer.body]).toEqual([
      404,
      { error: "there is no live topic t-1; nothing was changed" },
    ]);
    expect(fake.rows).toEqual(before);
  });

  it(`is a 409 for a topic of more than ${String(RESET_ITEMS_MAX)} items that says so, and writes nothing`, async () => {
    const { fake, post } = setup();
    const items = Array.from(
      { length: RESET_ITEMS_MAX + 1 },
      (_, i) => `item-${String(i)}`,
    );
    setTopic(fake, "big", items);
    const before = new Map(fake.rows);
    const answer = await post({ id: "big" });
    expect([answer.status, answer.body]).toEqual([
      409,
      {
        error: `the topic big has ${String(RESET_ITEMS_MAX + 1)} items, and one reset can hold at most ${String(RESET_ITEMS_MAX)}; nothing was changed`,
      },
    ]);
    expect(fake.rows).toEqual(before);
  });
});

describe("POST /api/topics/reset when something changes under it", () => {
  it("reads again and resets when another topic write moved the revision between its read and its write", async () => {
    const { fake, store, post } = setup((shared) =>
      writeBetween(shared, anotherTopicWrite(shared, table, at), 1),
    );
    setTopic(fake, "t-1", ["a-1"]);
    const answer = await post({ id: "t-1" });
    expect(answer.status).toBe(200);
    expect(answer.body.items).toEqual(["a-1"]);
    expect((await store.listProgress())[0]).toMatchObject({
      item: "a-1",
      resetAt: at,
    });
    // The other topic's write, then the reset's: the revision moved on twice.
    expect(fake.rows.has("TOPIC|other-1")).toBe(true);
    expect(fake.rows.get("TOPICS|revision")?.version?.N).toBe("2");
  });

  it("is a 409 after 3 tries when another topic write moves the revision before each of its writes, and writes nothing of its own", async () => {
    const { fake, post } = setup((shared) =>
      writeBetween(shared, anotherTopicWrite(shared, table, at)),
    );
    setTopic(fake, "t-1", ["a-1"]);
    const answer = await post({ id: "t-1" });
    expect(answer.status).toBe(409);
    expect(String(answer.body.error)).toContain("kept changing");
    // Three other topics landed, one before each try; the reset wrote no event and no row.
    expect(fake.rows.has("TOPIC|other-3")).toBe(true);
    expect(fake.rows.has("TOPIC|other-4")).toBe(false);
    expect(fake.rows.get("TOPICS|revision")?.version?.N).toBe("3");
    expect(
      [...fake.rows.keys()].filter((key) => key.startsWith("EVENT|")),
    ).toEqual([]);
    expect(fake.rows.has("PROGRESS|a-1")).toBe(false);
  });

  it("tries again with a fresh time when it lost a race, and answers that time", async () => {
    const { fake, clock, post } = setup(losing(1));
    setTopic(fake, "t-1", ["a-1"]);
    const second = new Date(now.getTime() + 5);
    clock.mockReturnValueOnce(now).mockReturnValueOnce(second);
    const answer = await post({ id: "t-1" });
    expect(answer.status).toBe(200);
    expect(answer.body.resetAt).toBe(second.toISOString());
    expect(writes(fake)).toBe(1);
  });

  it("is a 409 after 3 lost races in a row, that says to try again, and writes nothing", async () => {
    const { fake, post } = setup(losing(3));
    setTopic(fake, "t-1", ["a-1"]);
    const before = new Map(fake.rows);
    const answer = await post({ id: "t-1" });
    expect([answer.status, answer.body]).toEqual([
      409,
      {
        error:
          "the topics or the progress kept changing while t-1 was being reset, and nothing was changed; try again",
      },
    ]);
    expect(fake.rows).toEqual(before);
  });

  it("resets at a fresh time when a done stamped after its first time was written first", async () => {
    const { fake, store, clock, post } = setup();
    setTopic(fake, "t-1", ["a-1"]);
    const ahead = new Date(now.getTime() + 2);
    await store.putEvent(
      doneEvent({ item: "a-1", received: ahead.toISOString() }),
    );
    clock
      .mockReturnValueOnce(now)
      .mockReturnValueOnce(new Date(now.getTime() + 3));
    const answer = await post({ id: "t-1" });
    expect(answer.status).toBe(200);
    expect((await store.listProgress())[0]).toMatchObject({
      done: 0,
      resetAt: new Date(now.getTime() + 3).toISOString(),
    });
  });

  it("answers two resets of one topic at once both with 200, and the topic is reset", async () => {
    const { fake, store, post } = setup();
    setTopic(fake, "t-1", ["a-1", "b-1"]);
    await store.putEvent(doneEvent({ item: "b-1" }));
    const answers = await Promise.all([
      post({ id: "t-1" }),
      post({ id: "t-1" }),
    ]);
    expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
    expect((await store.listProgress()).map((p) => p.done)).toEqual([0, 0]);
  });
});

describe("POST /api/topics/reset when the store fails", () => {
  it.each([
    ["at the first read", 0],
    ["at the topic", 1],
    ["at the write", 2],
  ])(
    "is a 503 %s that says nothing of the fault, and writes nothing",
    async (_name, failAfter) => {
      const { fake, post, log } = setup();
      setTopic(fake, "t-1", ["a-1"]);
      const before = new Map(fake.rows);
      fake.failWith = new Error("connect ECONNREFUSED 10.0.0.1");
      fake.failAfter = failAfter;
      const answer = await post({ id: "t-1" });
      expect(answer.status).toBe(503);
      expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
      expect(log).toHaveBeenCalledWith(
        "the study store failed",
        expect.anything(),
      );
      fake.failWith = undefined;
      fake.failAfter = undefined;
      expect(fake.rows).toEqual(before);
    },
  );
});
