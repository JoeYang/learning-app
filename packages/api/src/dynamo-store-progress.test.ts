import { describe, expect, it } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { StoreError } from "./store";
import { FakeDynamo } from "./testing/fake-dynamo";
import { answerEvent, doneEvent, received } from "./testing/sample";

const table = "study-site";
const item = "java-observer-1";
const row = `PROGRESS|${item}`;

/** Server times around the sample's `received`, in order. */
const before = "2026-12-04T09:29:00.000Z";
const later = "2026-12-04T09:31:00.000Z";
const latest = "2026-12-04T09:32:00.000Z";

function setup() {
  const fake = new FakeDynamo(table);
  return { fake, store: new DynamoStore(fake, table) };
}

/** The progress row of the item as the table holds it, or undefined. */
function progressRow(fake: FakeDynamo) {
  const found = fake.rows.get(row);
  if (found === undefined) {
    return undefined;
  }
  return {
    doneCount: found.doneCount?.N,
    lastDoneAt: found.lastDoneAt?.S,
    resetAt: found.resetAt?.S,
  };
}

/** A progress row as a reset at `at` leaves it, with no done since. */
function resetRow(fake: FakeDynamo, at: string): void {
  fake.rows.set(row, {
    pk: { S: "PROGRESS" },
    sk: { S: item },
    doneCount: { N: "0" },
    resetAt: { S: at },
  });
}

const eventKeys = (fake: FakeDynamo) =>
  [...fake.rows.keys()].filter((key) => key.startsWith("EVENT|"));

describe("DynamoStore.putEvent keeps the progress row of a done", () => {
  it("counts a done in the same transaction as the event and its marker, and reads nothing", async () => {
    const { fake, store } = setup();
    const done = doneEvent();
    expect(await store.putEvent(done)).toBe("stored");
    expect(fake.sent).toEqual(["TransactWriteItemsCommand"]);
    expect([...fake.rows.keys()].sort()).toEqual([
      `EVENT|${received}#${done.id}`,
      `ID|${done.id}`,
      row,
    ]);
    expect(progressRow(fake)).toEqual({
      doneCount: "1",
      lastDoneAt: received,
      resetAt: undefined,
    });
  });

  it.each([
    ["an answer", answerEvent()],
    [
      "a progress event",
      answerEvent({ type: "progress", data: { at: 2, of: 5 } }),
    ],
    ["a rating", answerEvent({ type: "rating", data: { rating: "too-hard" } })],
  ])("writes no progress row for %s", async (_name, event) => {
    const { fake, store } = setup();
    expect(await store.putEvent(event)).toBe("stored");
    expect(fake.rows.has(row)).toBe(false);
  });

  it("has no progress row for an item with no events", async () => {
    const { fake, store } = setup();
    await store.putEvent(doneEvent({ item: "sql-joins-2" }));
    expect(fake.rows.has(row)).toBe(false);
  });

  it("counts every done of the item, and keeps the latest server time", async () => {
    const { fake, store } = setup();
    await store.putEvent(doneEvent());
    await store.putEvent(doneEvent({ received: later }));
    await store.putEvent(doneEvent({ received: later }));
    expect(progressRow(fake)).toEqual({
      doneCount: "3",
      lastDoneAt: later,
      resetAt: undefined,
    });
  });

  it("keeps the latest server time when a done with an earlier one is stored after it", async () => {
    const { fake, store } = setup();
    await store.putEvent(doneEvent({ received: later }));
    expect(await store.putEvent(doneEvent())).toBe("stored");
    expect(progressRow(fake)).toEqual({
      doneCount: "2",
      lastDoneAt: later,
      resetAt: undefined,
    });
    expect(eventKeys(fake)).toHaveLength(2);
  });

  it("orders by the server's time, not the phone's: a done with an older `at` still moves the time on", async () => {
    const { fake, store } = setup();
    await store.putEvent(doneEvent({ at: "2026-12-04T09:00:00.000Z" }));
    await store.putEvent(
      doneEvent({ at: "2026-12-01T00:00:00.000Z", received: later }),
    );
    expect(progressRow(fake)?.lastDoneAt).toBe(later);
  });

  it("does not scan the EVENT partition: no Query, whatever the row holds", async () => {
    const { fake, store } = setup();
    resetRow(fake, received);
    await store.putEvent(doneEvent({ received: later }));
    await store.putEvent(doneEvent({ received: before }));
    await store.putEvent(doneEvent({ received: received }));
    expect(fake.sent).not.toContain("QueryCommand");
  });
});

describe("DynamoStore.putEvent: a resent done changes nothing", () => {
  it("counts the same done once, whatever its received", async () => {
    const { fake, store } = setup();
    const done = doneEvent();
    expect(await store.putEvent(done)).toBe("stored");
    expect(await store.putEvent({ ...done, received: later })).toBe("already");
    expect(await store.putEvent(done)).toBe("already");
    expect(progressRow(fake)).toEqual({
      doneCount: "1",
      lastDoneAt: received,
      resetAt: undefined,
    });
  });

  it("counts the same done sent 30 times at once once", async () => {
    const { fake, store } = setup();
    const done = doneEvent();
    const results = await Promise.all(
      Array.from({ length: 30 }, () => store.putEvent(done)),
    );
    expect(results.filter((result) => result === "stored")).toHaveLength(1);
    expect(progressRow(fake)?.doneCount).toBe("1");
  });

  it("does not count a done whose id another event holds", async () => {
    const { fake, store } = setup();
    const answer = answerEvent();
    await store.putEvent(answer);
    expect(
      await store.putEvent(
        doneEvent({ id: answer.id, session: answer.session }),
      ),
    ).toBe("conflict");
    expect(fake.rows.has(row)).toBe(false);
  });

  it("says already for a done resent after its item was reset, and leaves the reset as it is", async () => {
    const { fake, store } = setup();
    const done = doneEvent();
    await store.putEvent(done);
    resetRow(fake, later);
    expect(await store.putEvent({ ...done, received: latest })).toBe("already");
    expect(progressRow(fake)).toEqual({
      doneCount: "0",
      lastDoneAt: undefined,
      resetAt: later,
    });
  });
});

describe("DynamoStore.putEvent: a done and the latest reset, by the server's time", () => {
  it("counts a done the server got after the reset, even when its `at` is before the reset", async () => {
    const { fake, store } = setup();
    resetRow(fake, received);
    const late = doneEvent({ at: "2026-12-04T08:00:00.000Z", received: later });
    expect(await store.putEvent(late)).toBe("stored");
    expect(progressRow(fake)).toEqual({
      doneCount: "1",
      lastDoneAt: later,
      resetAt: received,
    });
  });

  it.each([
    ["before the reset", before],
    ["in the reset's own millisecond", received],
  ])(
    "stores a done the server got %s, and does not count it",
    async (_name, time) => {
      const { fake, store } = setup();
      resetRow(fake, received);
      const done = doneEvent({ received: time });
      expect(await store.putEvent(done)).toBe("stored");
      expect(fake.rows.has(`EVENT|${time}#${done.id}`)).toBe(true);
      expect(fake.rows.has(`ID|${done.id}`)).toBe(true);
      expect(progressRow(fake)).toEqual({
        doneCount: "0",
        lastDoneAt: undefined,
        resetAt: received,
      });
    },
  );

  it("counts an earlier done after the reset, and keeps the later done time", async () => {
    const { fake, store } = setup();
    resetRow(fake, before);
    await store.putEvent(doneEvent({ received: latest }));
    expect(await store.putEvent(doneEvent({ received: later }))).toBe("stored");
    expect(progressRow(fake)).toEqual({
      doneCount: "2",
      lastDoneAt: latest,
      resetAt: before,
    });
  });
});

describe("DynamoStore.putEvent of a done when the table fails", () => {
  it("is a StoreError when the table is down, and writes no event and no progress", async () => {
    const { fake, store } = setup();
    fake.failWith = Object.assign(new Error("timed out"), {
      name: "TimeoutError",
    });
    await expect(store.putEvent(doneEvent())).rejects.toBeInstanceOf(
      StoreError,
    );
    expect(fake.rows.size).toBe(0);
  });

  it("is a StoreError when the transaction clashes and no marker holds the id, and writes nothing", async () => {
    const { fake, store } = setup();
    fake.cancelTransactions = [
      { Code: "None" },
      { Code: "None" },
      { Code: "TransactionConflict" },
    ];
    await expect(store.putEvent(doneEvent())).rejects.toBeInstanceOf(
      StoreError,
    );
    expect(fake.rows.size).toBe(0);
  });

  it("is a StoreError when the row cannot be read after its condition failed, and writes nothing more", async () => {
    const { fake, store } = setup();
    resetRow(fake, received);
    fake.failAfter = 1;
    await expect(
      store.putEvent(doneEvent({ received: before })),
    ).rejects.toBeInstanceOf(StoreError);
    expect(eventKeys(fake)).toEqual([]);
    expect(progressRow(fake)?.doneCount).toBe("0");
  });

  it("tries 3 times when the progress row keeps refusing, then is a StoreError, with nothing written", async () => {
    const { fake, store } = setup();
    fake.cancelTransactions = [
      { Code: "None" },
      { Code: "None" },
      { Code: "ConditionalCheckFailed" },
    ];
    await expect(store.putEvent(doneEvent())).rejects.toThrow(
      "the progress of the item kept changing",
    );
    expect(
      fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toHaveLength(3);
    expect(fake.rows.size).toBe(0);
  });

  it("is not tried again when it is throttled: one try, a StoreError, nothing written", async () => {
    const { fake, store } = setup();
    fake.cancelTransactions = [
      { Code: "None" },
      { Code: "None" },
      { Code: "ThrottlingError" },
    ];
    await expect(store.putEvent(doneEvent())).rejects.toBeInstanceOf(
      StoreError,
    );
    expect(
      fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toHaveLength(1);
    expect(fake.rows.size).toBe(0);
  });
});
