import {
  GetItemCommand,
  TransactWriteItemsCommand,
  TransactionCanceledException,
  type AttributeValue,
} from "@aws-sdk/client-dynamodb";
import { describe, expect, it } from "vitest";
import { FakeDynamo } from "./fake-dynamo";

const row = { pk: { S: "PROGRESS" }, sk: { S: "a-1" } };
const marker = { pk: { S: "ID" }, sk: { S: "x" } };

const t0 = "2026-12-05T09:00:00.000Z";
const t1 = "2026-12-05T09:00:00.001Z";
const t2 = "2026-12-05T09:00:00.002Z";

/** The three updates of a progress row, as the study store sends them. */
const updates = {
  latest: (received: string) => ({
    UpdateExpression: "SET lastDoneAt = :received ADD doneCount :one",
    ConditionExpression:
      "(attribute_not_exists(resetAt) OR resetAt < :received) AND (attribute_not_exists(lastDoneAt) OR lastDoneAt <= :received)",
    ExpressionAttributeValues: {
      ":received": { S: received },
      ":one": { N: "1" },
    },
  }),
  earlier: (received: string) => ({
    UpdateExpression: "ADD doneCount :one",
    ConditionExpression: "attribute_not_exists(resetAt) OR resetAt < :received",
    ExpressionAttributeValues: {
      ":received": { S: received },
      ":one": { N: "1" },
    },
  }),
  reset: (at: string) => ({
    UpdateExpression: "SET doneCount = :zero, resetAt = :at REMOVE lastDoneAt",
    ConditionExpression:
      "(attribute_not_exists(resetAt) OR resetAt <= :at) AND (attribute_not_exists(lastDoneAt) OR lastDoneAt <= :at)",
    ExpressionAttributeValues: { ":at": { S: at }, ":zero": { N: "0" } },
  }),
};

/** One transaction: a put of a fresh marker, and one update of the progress row. */
function write(update: ReturnType<(typeof updates)[keyof typeof updates]>) {
  return new TransactWriteItemsCommand({
    TransactItems: [
      {
        Put: {
          TableName: "t",
          Item: marker,
          ConditionExpression: "attribute_not_exists(pk)",
        },
      },
      { Update: { TableName: "t", Key: row, ...update } },
    ],
  });
}

async function progressOf(
  table: FakeDynamo,
): Promise<Record<string, AttributeValue> | undefined> {
  const out = await table.send(
    new GetItemCommand({ TableName: "t", Key: row, ConsistentRead: true }),
  );
  return out.Item;
}

/** Sends the update in a transaction, and takes the marker away again so that the next one can be put. */
async function apply(
  table: FakeDynamo,
  update: ReturnType<(typeof updates)[keyof typeof updates]>,
): Promise<void> {
  await table.send(write(update));
  table.rows.delete("ID|x");
}

async function reasonsOf(
  table: FakeDynamo,
  command: TransactWriteItemsCommand,
) {
  const error = await table.send(command).catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(TransactionCanceledException);
  return (error as TransactionCanceledException).CancellationReasons;
}

describe("FakeDynamo: the updates of a progress row, in a transaction", () => {
  it("makes the row on the first done, with a count of 1 and its time", async () => {
    const table = new FakeDynamo("t");
    await table.send(write(updates.latest(t1)));
    expect(await progressOf(table)).toEqual({
      ...row,
      doneCount: { N: "1" },
      lastDoneAt: { S: t1 },
    });
    expect(table.rows.has("ID|x")).toBe(true);
  });

  it("adds one and moves the time on for a later done, or the same time", async () => {
    const table = new FakeDynamo("t");
    await apply(table, updates.latest(t1));
    await apply(table, updates.latest(t1));
    await apply(table, updates.latest(t2));
    expect(await progressOf(table)).toMatchObject({
      doneCount: { N: "3" },
      lastDoneAt: { S: t2 },
    });
  });

  it("refuses to move the time back, and writes nothing of the transaction", async () => {
    const table = new FakeDynamo("t");
    await apply(table, updates.latest(t2));
    expect(await reasonsOf(table, write(updates.latest(t1)))).toEqual([
      { Code: "None" },
      { Code: "ConditionalCheckFailed" },
    ]);
    expect(table.rows.has("ID|x")).toBe(false);
    expect(await progressOf(table)).toMatchObject({ doneCount: { N: "1" } });
  });

  it("adds one and keeps the later time for an earlier done", async () => {
    const table = new FakeDynamo("t");
    await apply(table, updates.latest(t2));
    await apply(table, updates.earlier(t1));
    expect(await progressOf(table)).toMatchObject({
      doneCount: { N: "2" },
      lastDoneAt: { S: t2 },
    });
  });

  it("resets the count, takes the done time away and keeps the reset time", async () => {
    const table = new FakeDynamo("t");
    await apply(table, updates.latest(t0));
    await apply(table, updates.latest(t1));
    await apply(table, updates.reset(t1));
    expect(await progressOf(table)).toEqual({
      ...row,
      doneCount: { N: "0" },
      resetAt: { S: t1 },
    });
  });

  it("makes the row on a reset of an item with none", async () => {
    const table = new FakeDynamo("t");
    await apply(table, updates.reset(t1));
    expect(await progressOf(table)).toEqual({
      ...row,
      doneCount: { N: "0" },
      resetAt: { S: t1 },
    });
  });

  it("counts a done only when it came after the reset, not in the same millisecond", async () => {
    const table = new FakeDynamo("t");
    await apply(table, updates.reset(t1));
    for (const update of [updates.latest(t1), updates.earlier(t1)]) {
      expect(await reasonsOf(table, write(update))).toEqual([
        { Code: "None" },
        { Code: "ConditionalCheckFailed" },
      ]);
    }
    await apply(table, updates.latest(t2));
    expect(await progressOf(table)).toMatchObject({
      doneCount: { N: "1" },
      lastDoneAt: { S: t2 },
      resetAt: { S: t1 },
    });
  });

  it("refuses a reset older than the done or the reset already there", async () => {
    const table = new FakeDynamo("t");
    await apply(table, updates.latest(t2));
    expect(await reasonsOf(table, write(updates.reset(t1)))).toEqual([
      { Code: "None" },
      { Code: "ConditionalCheckFailed" },
    ]);
    await apply(table, updates.reset(t2));
    expect(await reasonsOf(table, write(updates.reset(t1)))).toEqual([
      { Code: "None" },
      { Code: "ConditionalCheckFailed" },
    ]);
    await apply(table, updates.reset(t2));
    expect(await progressOf(table)).toMatchObject({ resetAt: { S: t2 } });
  });

  it("does not know another update expression, and says so", async () => {
    const table = new FakeDynamo("t");
    await expect(
      table.send(
        write({
          ...updates.latest(t1),
          UpdateExpression: "SET doneCount = doneCount + :one",
        }),
      ),
    ).rejects.toThrow(
      "the fake does not know SET doneCount = doneCount + :one",
    );
  });

  it("does not take a progress update with another condition", async () => {
    const table = new FakeDynamo("t");
    await expect(
      table.send(
        write({
          ...updates.latest(t1),
          ConditionExpression: "attribute_exists(pk)",
        }),
      ),
    ).rejects.toThrow("the fake wants the condition of SET lastDoneAt");
  });
});
