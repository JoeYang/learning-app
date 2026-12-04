import {
  ConditionalCheckFailedException,
  GetItemCommand,
  PutItemCommand,
  ResourceNotFoundException,
  QueryCommand,
  TransactWriteItemsCommand,
  TransactionCanceledException,
  UpdateItemCommand,
} from "@aws-sdk/client-dynamodb";
import { describe, expect, it } from "vitest";
import { FakeDynamo } from "./fake-dynamo";

const key = (pk: string, sk: string) => ({ pk: { S: pk }, sk: { S: sk } });
const put = (pk: string, sk: string, extra: Record<string, string> = {}) =>
  new PutItemCommand({
    TableName: "t",
    Item: {
      ...key(pk, sk),
      ...Object.fromEntries(
        Object.entries(extra).map(([k, v]) => [k, { S: v }]),
      ),
    },
  });
const get = (pk: string, sk: string, consistent = true) =>
  new GetItemCommand({
    TableName: "t",
    Key: key(pk, sk),
    ConsistentRead: consistent,
  });
const query = (pk: string, over: object = {}) =>
  new QueryCommand({
    TableName: "t",
    KeyConditionExpression: "pk = :pk",
    ExpressionAttributeValues: { ":pk": { S: pk } },
    ConsistentRead: true,
    ...over,
  });
const transaction = (...keys: [string, string][]) =>
  new TransactWriteItemsCommand({
    TransactItems: keys.map(([pk, sk]) => ({
      Put: {
        TableName: "t",
        Item: key(pk, sk),
        ConditionExpression: "attribute_not_exists(pk)",
      },
    })),
  });

describe("FakeDynamo: GetItem and PutItem", () => {
  it("gives back what was put, and nothing for a key that is not there", async () => {
    const table = new FakeDynamo();
    await table.send(put("FEED", "current", { note: "x" }));
    expect((await table.send(get("FEED", "current"))).Item).toEqual({
      ...key("FEED", "current"),
      note: { S: "x" },
    });
    expect((await table.send(get("FEED", "other"))).Item).toBeUndefined();
  });

  it("keeps its own copy, so a caller cannot change a stored item", async () => {
    const table = new FakeDynamo();
    const command = put("FEED", "current", { note: "x" });
    await table.send(command);
    const item = (await table.send(get("FEED", "current"))).Item;
    if (item) {
      item.note = { S: "changed" };
    }
    expect((await table.send(get("FEED", "current"))).Item?.note).toEqual({
      S: "x",
    });
  });

  it("refuses a read that is not consistent: the store must ask for one", async () => {
    const table = new FakeDynamo();
    await expect(table.send(get("FEED", "current", false))).rejects.toThrow(
      /ConsistentRead/,
    );
    await expect(
      table.send(query("ITEM", { ConsistentRead: undefined })),
    ).rejects.toThrow(/ConsistentRead/);
  });

  it("puts over an item with no condition, and only when attribute_not_exists(pk) holds with one", async () => {
    const table = new FakeDynamo();
    await table.send(put("A", "1", { v: "first" }));
    await table.send(put("A", "1", { v: "second" }));
    expect((await table.send(get("A", "1"))).Item?.v).toEqual({ S: "second" });
    const guarded = new PutItemCommand({
      TableName: "t",
      Item: key("A", "1"),
      ConditionExpression: "attribute_not_exists(pk)",
    });
    await expect(table.send(guarded)).rejects.toBeInstanceOf(
      ConditionalCheckFailedException,
    );
  });

  it("puts a fetch time only when it is newer than the one there", async () => {
    const table = new FakeDynamo();
    const fetched = (at: string) =>
      new PutItemCommand({
        TableName: "t",
        Item: { ...key("FEED", "fetched"), fetchedAt: { S: at } },
        ConditionExpression:
          "attribute_not_exists(fetchedAt) OR fetchedAt < :at",
        ExpressionAttributeValues: { ":at": { S: at } },
      });
    await table.send(fetched("2026-12-04T08:00:00.000Z"));
    await table.send(fetched("2026-12-04T09:00:00.000Z"));
    await expect(
      table.send(fetched("2026-12-04T08:30:00.000Z")),
    ).rejects.toBeInstanceOf(ConditionalCheckFailedException);
    expect((await table.send(get("FEED", "fetched"))).Item?.fetchedAt).toEqual({
      S: "2026-12-04T09:00:00.000Z",
    });
  });

  it("does not know a condition it was not taught, and says so", async () => {
    const table = new FakeDynamo();
    const odd = new PutItemCommand({
      TableName: "t",
      Item: key("A", "1"),
      ConditionExpression: "size(pk) > :n",
    });
    await expect(table.send(odd)).rejects.toThrow(/does not know/);
  });
});

describe("FakeDynamo: Query", () => {
  it("answers the items of one pk in order of sk, and no other", async () => {
    const table = new FakeDynamo();
    for (const sk of ["c", "a", "b"]) {
      await table.send(put("ITEM", sk));
    }
    await table.send(put("EVENT", "a"));
    const out = await table.send(query("ITEM"));
    expect(out.Items?.map((item) => item.sk?.S)).toEqual(["a", "b", "c"]);
    expect(out.LastEvaluatedKey).toBeUndefined();
  });

  it("answers in pages, with the key to continue from", async () => {
    const table = new FakeDynamo();
    table.pageSize = 2;
    for (const sk of ["a", "b", "c", "d", "e"]) {
      await table.send(put("ITEM", sk));
    }
    const seen: string[][] = [];
    let start: Record<string, { S: string }> | undefined;
    do {
      const out = await table.send(
        query("ITEM", start ? { ExclusiveStartKey: start } : {}),
      );
      seen.push((out.Items ?? []).map((item) => item.sk?.S ?? ""));
      start = out.LastEvaluatedKey as typeof start;
    } while (start);
    expect(seen).toEqual([["a", "b"], ["c", "d"], ["e"]]);
  });

  it("gives a key even when a full page is the last, as DynamoDB does, and an empty page follows", async () => {
    const table = new FakeDynamo();
    table.pageSize = 2;
    for (const sk of ["a", "b"]) {
      await table.send(put("ITEM", sk));
    }
    const first = await table.send(query("ITEM"));
    expect(first.Items).toHaveLength(2);
    expect(first.LastEvaluatedKey).toEqual(key("ITEM", "b"));
    const next = await table.send(
      query("ITEM", { ExclusiveStartKey: first.LastEvaluatedKey }),
    );
    expect(next.Items).toEqual([]);
    expect(next.LastEvaluatedKey).toBeUndefined();
  });

  it("does not know a key condition it was not taught", async () => {
    const table = new FakeDynamo();
    await expect(
      table.send(query("ITEM", { KeyConditionExpression: "pk > :pk" })),
    ).rejects.toThrow(/does not know/);
  });
});

describe("FakeDynamo: TransactWriteItems", () => {
  it("writes every put, or none", async () => {
    const table = new FakeDynamo();
    await table.send(transaction(["EVENT", "t#1"], ["ID", "1"]));
    expect((await table.send(get("ID", "1"))).Item).toBeDefined();
    expect((await table.send(get("EVENT", "t#1"))).Item).toBeDefined();
    const error = await table
      .send(transaction(["EVENT", "t#2"], ["ID", "1"]))
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(TransactionCanceledException);
    expect((error as TransactionCanceledException).CancellationReasons).toEqual(
      [{ Code: "None" }, { Code: "ConditionalCheckFailed" }],
    );
    expect((await table.send(get("EVENT", "t#2"))).Item).toBeUndefined();
  });

  it("lets one of two that arrive at once write, and cancels the other", async () => {
    const table = new FakeDynamo();
    const answers = await Promise.allSettled([
      table.send(transaction(["EVENT", "t#1"], ["ID", "1"])),
      table.send(transaction(["EVENT", "t#2"], ["ID", "1"])),
    ]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
  });

  it("cancels every transaction with the reasons it was given, while that is set", async () => {
    const table = new FakeDynamo();
    table.cancelTransactions = [
      { Code: "TransactionConflict" },
      { Code: "TransactionConflict" },
    ];
    const error = await table
      .send(transaction(["EVENT", "t#1"], ["ID", "1"]))
      .catch((caught: unknown) => caught);
    expect((error as TransactionCanceledException).CancellationReasons).toEqual(
      [{ Code: "TransactionConflict" }, { Code: "TransactionConflict" }],
    );
    expect((await table.send(get("ID", "1"))).Item).toBeUndefined();
  });
});

describe("FakeDynamo: the name of the table", () => {
  const elsewhere = "elsewhere";

  it("answers to the one name it was given, in every kind of call", async () => {
    const table = new FakeDynamo("t");
    await table.send(put("A", "1"));
    const refused = ResourceNotFoundException;
    await expect(
      table.send(
        new PutItemCommand({ TableName: elsewhere, Item: key("A", "1") }),
      ),
    ).rejects.toBeInstanceOf(refused);
    await expect(
      table.send(
        new GetItemCommand({
          TableName: elsewhere,
          Key: key("A", "1"),
          ConsistentRead: true,
        }),
      ),
    ).rejects.toBeInstanceOf(refused);
    await expect(
      table.send(
        new QueryCommand({
          TableName: elsewhere,
          KeyConditionExpression: "pk = :pk",
          ExpressionAttributeValues: { ":pk": { S: "A" } },
          ConsistentRead: true,
        }),
      ),
    ).rejects.toBeInstanceOf(refused);
    await expect(
      table.send(
        new TransactWriteItemsCommand({
          TransactItems: [
            { Put: { TableName: elsewhere, Item: key("A", "2") } },
          ],
        }),
      ),
    ).rejects.toBeInstanceOf(refused);
    expect([...table.rows.keys()]).toEqual(["A|1"]);
  });

  it("answers to any name when it was given none", async () => {
    await expect(new FakeDynamo().send(put("A", "1"))).resolves.toBeDefined();
  });
});

describe("FakeDynamo: a table that fails", () => {
  it("fails every call with the fault it was given, and mends when it is cleared", async () => {
    const table = new FakeDynamo();
    const fault = new Error("connect ECONNREFUSED");
    table.failWith = fault;
    await expect(table.send(get("A", "1"))).rejects.toBe(fault);
    await expect(table.send(put("A", "1"))).rejects.toBe(fault);
    await expect(table.send(query("A"))).rejects.toBe(fault);
    await expect(table.send(transaction(["A", "1"]))).rejects.toBe(fault);
    table.failWith = undefined;
    await expect(table.send(get("A", "1"))).resolves.toBeDefined();
  });

  it("works for the calls it was told to allow, and then fails every one", async () => {
    const table = new FakeDynamo();
    table.failAfter = 2;
    await table.send(put("A", "1"));
    await table.send(put("A", "2"));
    await expect(table.send(put("A", "3"))).rejects.toThrow(/down/);
    await expect(table.send(get("A", "1"))).rejects.toThrow(/down/);
    expect(table.rows.has("A|3")).toBe(false);
    table.failAfter = undefined;
    await expect(table.send(get("A", "1"))).resolves.toBeDefined();
  });

  it("uses failWith as the fault after the allowed calls, when it is set", async () => {
    const table = new FakeDynamo();
    const fault = new Error("timed out");
    table.failAfter = 1;
    await table.send(put("A", "1"));
    table.failWith = fault;
    await expect(table.send(put("A", "2"))).rejects.toBe(fault);
  });

  it("writes nothing when the call fails", async () => {
    const table = new FakeDynamo();
    table.failWith = new Error("down");
    await table.send(put("A", "1")).catch(() => undefined);
    await table.send(transaction(["A", "2"])).catch(() => undefined);
    expect(table.rows.size).toBe(0);
  });
});

describe("FakeDynamo: the gate's tries", () => {
  it("keeps the counts as items of the same table, and shows them as items", async () => {
    const table = new FakeDynamo();
    await table.send(
      new UpdateItemCommand({
        TableName: "t",
        Key: key("TRY", "all#9"),
        UpdateExpression: "SET expires = :expires ADD n :one",
        ConditionExpression: "attribute_not_exists(n) OR n < :cap",
        ExpressionAttributeValues: {
          ":one": { N: "1" },
          ":cap": { N: "5" },
          ":expires": { N: "100" },
        },
      }),
    );
    expect(table.items.get("TRY|all#9")).toEqual({ n: 1, expires: 100 });
    expect(table.rows.get("TRY|all#9")?.n).toEqual({ N: "1" });
  });
});
