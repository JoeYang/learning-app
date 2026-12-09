import {
  ConditionalCheckFailedException,
  GetItemCommand,
  PutItemCommand,
  ResourceNotFoundException,
  QueryCommand,
  TransactWriteItemsCommand,
  TransactionCanceledException,
  UpdateItemCommand,
  type QueryCommandOutput,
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

const numbered = (pk: string, sk: string, version: number) =>
  new PutItemCommand({
    TableName: "t",
    Item: { ...key(pk, sk), version: { N: String(version) } },
  });
const putIf = (
  pk: string,
  sk: string,
  version: number,
  condition: string,
  values: Record<string, number>,
) =>
  new PutItemCommand({
    TableName: "t",
    Item: { ...key(pk, sk), version: { N: String(version) } },
    ConditionExpression: condition,
    ExpressionAttributeValues: Object.fromEntries(
      Object.entries(values).map(([name, n]) => [name, { N: String(n) }]),
    ),
  });
const retire = (
  pk: string,
  sk: string,
  at = "2026-12-05T00:00:00.000Z",
  condition = "attribute_exists(pk)",
) =>
  new UpdateItemCommand({
    TableName: "t",
    Key: key(pk, sk),
    UpdateExpression: "SET retired = :retired, retiredAt = :at",
    ConditionExpression: condition,
    ExpressionAttributeValues: { ":retired": { BOOL: true }, ":at": { S: at } },
  });

describe("FakeDynamo: the conditions of the owner store", () => {
  const feed = "version = :expected";
  const item = "attribute_not_exists(pk) OR version < :version";

  it("replaces a feed only at the version that was read", async () => {
    const table = new FakeDynamo();
    await table.send(numbered("FEED", "current", 3));
    await expect(
      table.send(putIf("FEED", "current", 4, feed, { ":expected": 2 })),
    ).rejects.toBeInstanceOf(ConditionalCheckFailedException);
    await table.send(putIf("FEED", "current", 4, feed, { ":expected": 3 }));
    expect((await table.send(get("FEED", "current"))).Item?.version?.N).toBe(
      "4",
    );
  });

  it("refuses to replace a feed that is not there, because it has no version to equal", async () => {
    const table = new FakeDynamo();
    await expect(
      table.send(putIf("FEED", "current", 1, feed, { ":expected": 0 })),
    ).rejects.toBeInstanceOf(ConditionalCheckFailedException);
  });

  it("puts an item live when there is none, or its version is lower, and not otherwise", async () => {
    const table = new FakeDynamo();
    await table.send(putIf("ITEM", "a", 1, item, { ":version": 1 }));
    await expect(
      table.send(putIf("ITEM", "a", 1, item, { ":version": 1 })),
    ).rejects.toBeInstanceOf(ConditionalCheckFailedException);
    await table.send(putIf("ITEM", "a", 2, item, { ":version": 2 }));
    await expect(
      table.send(putIf("ITEM", "a", 1, item, { ":version": 1 })),
    ).rejects.toBeInstanceOf(ConditionalCheckFailedException);
    expect((await table.send(get("ITEM", "a"))).Item?.version?.N).toBe("2");
  });

  it("does not put over an item that has no version: the comparison is false", async () => {
    const table = new FakeDynamo();
    await table.send(put("ITEM", "a"));
    await expect(
      table.send(putIf("ITEM", "a", 2, item, { ":version": 2 })),
    ).rejects.toBeInstanceOf(ConditionalCheckFailedException);
  });

  it("retires an item that is there, keeping its other fields, and refuses one that is not", async () => {
    const table = new FakeDynamo();
    await table.send(put("ITEM", "a", { manifest: "{}" }));
    await table.send(retire("ITEM", "a"));
    const row = (await table.send(get("ITEM", "a"))).Item;
    expect(row?.retired?.BOOL).toBe(true);
    expect(row?.retiredAt?.S).toBe("2026-12-05T00:00:00.000Z");
    expect(row?.manifest?.S).toBe("{}");
    await expect(table.send(retire("ITEM", "b"))).rejects.toBeInstanceOf(
      ConditionalCheckFailedException,
    );
    expect((await table.send(get("ITEM", "b"))).Item).toBeUndefined();
  });

  it("retires a topic once: a second retire is refused and the first time stays", async () => {
    const once = "attribute_exists(pk) AND attribute_not_exists(retired)";
    const table = new FakeDynamo();
    await table.send(put("TOPIC", "t", { topic: "{}" }));
    await table.send(retire("TOPIC", "t", "2026-12-05T00:00:00.000Z", once));
    await expect(
      table.send(retire("TOPIC", "t", "2026-12-06T00:00:00.000Z", once)),
    ).rejects.toBeInstanceOf(ConditionalCheckFailedException);
    expect((await table.send(get("TOPIC", "t"))).Item?.retiredAt?.S).toBe(
      "2026-12-05T00:00:00.000Z",
    );
    await expect(
      table.send(retire("TOPIC", "none", undefined, once)),
    ).rejects.toBeInstanceOf(ConditionalCheckFailedException);
  });
});

describe("FakeDynamo: a Query with a lower bound", () => {
  const bounded = (condition: string, values: Record<string, string>) =>
    query("EVENT", {
      KeyConditionExpression: condition,
      ExpressionAttributeValues: {
        ":pk": { S: "EVENT" },
        ...Object.fromEntries(
          Object.entries(values).map(([name, text]) => [name, { S: text }]),
        ),
      },
    });
  const seed = async (table: FakeDynamo) => {
    for (const sk of ["09#a", "10#b", "10#c", "11#d"]) {
      await table.send(put("EVENT", sk));
    }
    await table.send(put("OTHER", "10#z"));
  };
  const sks = (out: QueryCommandOutput) =>
    (out.Items ?? []).map((row) => row.sk?.S);

  it("answers from a sort key, and that key too", async () => {
    const table = new FakeDynamo();
    await seed(table);
    const out = await table.send(
      bounded("pk = :pk AND sk >= :since", { ":since": "10#b" }),
    );
    expect(sks(out)).toEqual(["10#b", "10#c", "11#d"]);
  });

  it("answers from after a sort key, and not that key", async () => {
    const table = new FakeDynamo();
    await seed(table);
    const out = await table.send(
      bounded("pk = :pk AND sk > :after", { ":after": "10#b" }),
    );
    expect(sks(out)).toEqual(["10#c", "11#d"]);
  });

  it("takes a time that is a prefix of a key as the start of the keys that begin with it", async () => {
    const table = new FakeDynamo();
    await seed(table);
    const out = await table.send(
      bounded("pk = :pk AND sk >= :since", { ":since": "10" }),
    );
    expect(sks(out)).toEqual(["10#b", "10#c", "11#d"]);
  });

  it("pages with a limit, and the key to go on from, from the bound", async () => {
    const table = new FakeDynamo();
    await seed(table);
    const first = await table.send(
      new QueryCommand({
        ...bounded("pk = :pk AND sk >= :since", { ":since": "10" }).input,
        Limit: 2,
      }),
    );
    expect(sks(first)).toEqual(["10#b", "10#c"]);
    expect(first.LastEvaluatedKey?.sk?.S).toBe("10#c");
  });

  it("does not know any other condition on the sort key", async () => {
    const table = new FakeDynamo();
    await expect(
      table.send(bounded("pk = :pk AND sk < :since", { ":since": "10" })),
    ).rejects.toThrow(/does not know/);
  });
});

describe("FakeDynamo: a transaction with an update", () => {
  const retireAndPut = (feedVersion: number, expected: number) =>
    new TransactWriteItemsCommand({
      TransactItems: [
        {
          Update: {
            TableName: "t",
            Key: key("ITEM", "a"),
            UpdateExpression: "SET retired = :retired, retiredAt = :at",
            ConditionExpression: "attribute_exists(pk)",
            ExpressionAttributeValues: {
              ":retired": { BOOL: true },
              ":at": { S: "2026-12-05T00:00:00.000Z" },
            },
          },
        },
        {
          Put: {
            TableName: "t",
            Item: {
              ...key("FEED", "current"),
              version: { N: String(feedVersion) },
            },
            ConditionExpression: "version = :expected",
            ExpressionAttributeValues: { ":expected": { N: String(expected) } },
          },
        },
      ],
    });

  it("writes the update and the put together", async () => {
    const table = new FakeDynamo("t");
    await table.send(put("ITEM", "a"));
    await table.send(numbered("FEED", "current", 3));
    await table.send(retireAndPut(4, 3));
    expect((await table.send(get("ITEM", "a"))).Item?.retired?.BOOL).toBe(true);
    expect((await table.send(get("FEED", "current"))).Item?.version?.N).toBe(
      "4",
    );
  });

  it("writes neither when the put's condition fails, and says which failed", async () => {
    const table = new FakeDynamo("t");
    await table.send(put("ITEM", "a"));
    await table.send(numbered("FEED", "current", 3));
    const error = await table
      .send(retireAndPut(8, 7))
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(TransactionCanceledException);
    expect((error as TransactionCanceledException).CancellationReasons).toEqual(
      [{ Code: "None" }, { Code: "ConditionalCheckFailed" }],
    );
    expect((await table.send(get("ITEM", "a"))).Item?.retired).toBeUndefined();
  });

  it("writes neither when the item to retire is not there", async () => {
    const table = new FakeDynamo("t");
    await table.send(numbered("FEED", "current", 3));
    await expect(table.send(retireAndPut(4, 3))).rejects.toBeInstanceOf(
      TransactionCanceledException,
    );
    expect((await table.send(get("FEED", "current"))).Item?.version?.N).toBe(
      "3",
    );
  });

  it("answers to the name of the table for an update too", async () => {
    const table = new FakeDynamo("other");
    await expect(table.send(retireAndPut(4, 3))).rejects.toBeInstanceOf(
      ResourceNotFoundException,
    );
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
