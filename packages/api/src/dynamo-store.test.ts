import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { describe, expect, it } from "vitest";
import { DynamoStore, type StoreClient } from "./dynamo-store";
import { StoreError } from "./store";
import { FakeDynamo } from "./testing/fake-dynamo";
import { answerEvent, received } from "./testing/sample";

const table = "study-site";

function setup() {
  const fake = new FakeDynamo(table);
  return { fake, store: new DynamoStore(fake, table) };
}

const keysOf = (fake: FakeDynamo, pk: string) =>
  [...fake.rows.keys()].filter((key) => key.startsWith(`${pk}|`));

describe("DynamoStore is a store the real DynamoDB client can stand in for", () => {
  it("takes the SDK's client", () => {
    const real: StoreClient = new DynamoDBClient({ region: "ap-southeast-2" });
    expect(new DynamoStore(real, table)).toBeInstanceOf(DynamoStore);
  });
});

describe("DynamoStore.putEvent", () => {
  it("stores an event as an EVENT item and an ID marker, in one transaction", async () => {
    const { fake, store } = setup();
    const event = answerEvent();
    expect(await store.putEvent(event)).toBe("stored");
    expect(fake.sent).toEqual(["TransactWriteItemsCommand"]);
    expect([...fake.rows.keys()].sort()).toEqual([
      `EVENT|${received}#${event.id}`,
      `ID|${event.id}`,
    ]);
    const stored = fake.rows.get(`EVENT|${received}#${event.id}`);
    expect(JSON.parse(stored?.event?.S ?? "null")).toEqual(event);
    expect(fake.rows.get(`ID|${event.id}`)?.ref).toEqual({
      S: `${received}#${event.id}`,
    });
  });

  it("stores two events that have different ids", async () => {
    const { fake, store } = setup();
    expect(await store.putEvent(answerEvent())).toBe("stored");
    expect(await store.putEvent(answerEvent())).toBe("stored");
    expect(keysOf(fake, "EVENT")).toHaveLength(2);
    expect(keysOf(fake, "ID")).toHaveLength(2);
  });

  it("says already for the same event twice, and keeps one EVENT and one ID", async () => {
    const { fake, store } = setup();
    const event = answerEvent();
    expect(await store.putEvent(event)).toBe("stored");
    expect(await store.putEvent(event)).toBe("already");
    expect(await store.putEvent(event)).toBe("already");
    expect(keysOf(fake, "EVENT")).toHaveLength(1);
    expect(keysOf(fake, "ID")).toHaveLength(1);
  });

  it("says already for the same event sent again later, and keeps the first received", async () => {
    const { fake, store } = setup();
    const first = answerEvent();
    await store.putEvent(first);
    const later = { ...first, received: "2026-12-04T11:00:00.000Z" };
    expect(await store.putEvent(later)).toBe("already");
    expect(keysOf(fake, "EVENT")).toEqual([`EVENT|${received}#${first.id}`]);
  });

  it("does not mind the order of keys when it compares", async () => {
    const { store } = setup();
    const event = answerEvent();
    await store.putEvent(event);
    const reordered = {
      received: "2026-12-04T11:00:00.000Z",
      data: {
        step: "main",
        firstTry: true,
        correct: true,
        choice: 0,
        q: "obs-3",
      },
      at: event.at,
      session: event.session,
      item: event.item,
      type: event.type,
      id: event.id,
    };
    expect(await store.putEvent(reordered as typeof event)).toBe("already");
  });

  it("stores the same event sent 30 times at once exactly once", async () => {
    const { fake, store } = setup();
    const event = answerEvent();
    const results = await Promise.all(
      Array.from({ length: 30 }, () => store.putEvent(event)),
    );
    expect(results.filter((result) => result === "stored")).toHaveLength(1);
    expect(results.filter((result) => result === "already")).toHaveLength(29);
    expect(keysOf(fake, "EVENT")).toHaveLength(1);
    expect(keysOf(fake, "ID")).toHaveLength(1);
  });

  it("keeps the same event once when two copies arrive at once with different received times", async () => {
    const { fake, store } = setup();
    const event = answerEvent();
    const results = await Promise.all([
      store.putEvent(event),
      store.putEvent({ ...event, received: "2026-12-04T09:30:00.124Z" }),
    ]);
    expect([...results].sort()).toEqual(["already", "stored"]);
    expect(keysOf(fake, "EVENT")).toHaveLength(1);
  });

  it("refuses a reused id with other content as a conflict, and keeps the first event", async () => {
    const { fake, store } = setup();
    const first = answerEvent();
    await store.putEvent(first);
    const other = { ...first, item: "sql-joins-2" };
    expect(await store.putEvent(other)).toBe("conflict");
    expect(keysOf(fake, "EVENT")).toEqual([`EVENT|${received}#${first.id}`]);
    const kept = fake.rows.get(`EVENT|${received}#${first.id}`);
    expect(JSON.parse(kept?.event?.S ?? "null")).toEqual(first);
  });

  it.each([
    ["item", { item: "sql-joins-2" }],
    ["session", { session: "5b6a0b8e-0d5e-4b2e-9d3b-2f2f2f2f2f2f" }],
    ["at", { at: "2026-12-04T09:29:42.000Z" }],
    ["type and data", { type: "done", data: {} }],
    [
      "data",
      {
        data: {
          q: "obs-3",
          choice: 1,
          correct: false,
          firstTry: true,
          step: "main",
        },
      },
    ],
  ])("calls an event that differs in %s a conflict", async (_name, change) => {
    const { store } = setup();
    const first = answerEvent();
    await store.putEvent(first);
    expect(await store.putEvent({ ...first, ...change } as typeof first)).toBe(
      "conflict",
    );
  });

  it("lets one of two different events with the same id win when they arrive at once, and conflicts the other", async () => {
    const { fake, store } = setup();
    const first = answerEvent();
    const second = { ...first, item: "sql-joins-2" };
    const results = await Promise.all([
      store.putEvent(first),
      store.putEvent(second),
    ]);
    expect([...results].sort()).toEqual(["conflict", "stored"]);
    expect(keysOf(fake, "EVENT")).toHaveLength(1);
  });

  it.each([
    ["text that is not JSON", "{not json"],
    ["a JSON number", "5"],
    ["a JSON list", "[1, 2]"],
    ["JSON null", "null"],
    ["a different object", '{"id":"x"}'],
  ])(
    "calls a stored event that is %s a conflict, and does not throw",
    async (_name, text) => {
      const { fake, store } = setup();
      const event = answerEvent();
      await store.putEvent(event);
      fake.rows.set(`EVENT|${received}#${event.id}`, {
        pk: { S: "EVENT" },
        sk: { S: `${received}#${event.id}` },
        event: { S: text },
      });
      expect(await store.putEvent(event)).toBe("conflict");
    },
  );
});

describe("DynamoStore.putEvent when the table fails", () => {
  const faults = [
    [
      "a refused connection",
      Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:443"), {
        code: "ECONNREFUSED",
      }),
    ],
    [
      "a timeout",
      Object.assign(new Error("timed out"), { name: "TimeoutError" }),
    ],
    [
      "throttling",
      Object.assign(new Error("slow down"), {
        name: "ProvisionedThroughputExceededException",
      }),
    ],
    [
      "a refusal of access",
      Object.assign(new Error("not allowed on arn:aws:dynamodb:x"), {
        name: "AccessDeniedException",
      }),
    ],
    ["something that is not an Error", "boom"],
  ] as const;

  it.each(faults)(
    "is a StoreError for %s, and stores nothing",
    async (_name, fault) => {
      const { fake, store } = setup();
      fake.failWith = fault;
      await expect(store.putEvent(answerEvent())).rejects.toBeInstanceOf(
        StoreError,
      );
      expect(fake.rows.size).toBe(0);
    },
  );

  it("keeps the cause, and says only the kind of fault, not the table's own words", async () => {
    const { fake, store } = setup();
    const fault = Object.assign(
      new Error("not allowed on arn:aws:dynamodb:x"),
      {
        name: "AccessDeniedException",
      },
    );
    fake.failWith = fault;
    const error = await store
      .putEvent(answerEvent())
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(StoreError);
    expect((error as StoreError).cause).toBe(fault);
    expect((error as StoreError).message).toContain("AccessDeniedException");
    expect((error as StoreError).message).not.toContain("arn:");
  });

  it("is a StoreError when the table has another name than the store uses", async () => {
    const store = new DynamoStore(new FakeDynamo("other"), table);
    await expect(store.putEvent(answerEvent())).rejects.toBeInstanceOf(
      StoreError,
    );
  });

  it("is a StoreError when the write is cancelled and no marker holds the id, and stores nothing", async () => {
    const { fake, store } = setup();
    fake.cancelTransactions = [
      { Code: "TransactionConflict" },
      { Code: "TransactionConflict" },
    ];
    await expect(store.putEvent(answerEvent())).rejects.toBeInstanceOf(
      StoreError,
    );
    expect(fake.rows.size).toBe(0);
  });

  it("stores the event on a resend after the table is back", async () => {
    const { fake, store } = setup();
    const event = answerEvent();
    fake.failWith = new Error("down");
    await expect(store.putEvent(event)).rejects.toBeInstanceOf(StoreError);
    fake.failWith = undefined;
    expect(await store.putEvent(event)).toBe("stored");
    expect(keysOf(fake, "EVENT")).toHaveLength(1);
  });

  it("says already when the write is cancelled for another reason but the marker is there", async () => {
    const { fake, store } = setup();
    const event = answerEvent();
    await store.putEvent(event);
    fake.cancelTransactions = [
      { Code: "TransactionConflict" },
      { Code: "TransactionConflict" },
    ];
    expect(await store.putEvent(event)).toBe("already");
  });

  it("is a StoreError when it cannot read the marker after a cancel", async () => {
    const { fake, store } = setup();
    const event = answerEvent();
    await store.putEvent(event);
    fake.failAfter = 1;
    await expect(store.putEvent(event)).rejects.toBeInstanceOf(StoreError);
  });

  it("is a StoreError when it cannot read the stored event after a cancel", async () => {
    const { fake, store } = setup();
    const event = answerEvent();
    await store.putEvent(event);
    fake.failAfter = 2;
    await expect(store.putEvent(event)).rejects.toBeInstanceOf(StoreError);
  });

  it("is a StoreError when a marker points at an event that is not there", async () => {
    const { fake, store } = setup();
    const event = answerEvent();
    await store.putEvent(event);
    fake.rows.delete(`EVENT|${received}#${event.id}`);
    await expect(store.putEvent(event)).rejects.toBeInstanceOf(StoreError);
  });

  it("is a StoreError when a marker has no pointer", async () => {
    const { fake, store } = setup();
    const event = answerEvent();
    await store.putEvent(event);
    fake.rows.set(`ID|${event.id}`, { pk: { S: "ID" }, sk: { S: event.id } });
    await expect(store.putEvent(event)).rejects.toBeInstanceOf(StoreError);
  });
});
