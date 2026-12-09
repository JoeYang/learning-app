import { TransactWriteItemsCommand } from "@aws-sdk/client-dynamodb";
import { describe, expect, it } from "vitest";
import { FakeDynamo } from "./fake-dynamo";

/** A transaction of `n` puts, each of its own key unless `same` names one key for all. */
function puts(n: number, same?: string) {
  return new TransactWriteItemsCommand({
    TransactItems: Array.from({ length: n }, (_, i) => ({
      Put: {
        TableName: "t",
        Item: { pk: { S: "X" }, sk: { S: same ?? `k-${String(i)}` } },
      },
    })),
  });
}

describe("FakeDynamo: the limits of a transaction, as DynamoDB has them", () => {
  it("takes 100 actions in one transaction", async () => {
    const table = new FakeDynamo("t");
    await table.send(puts(100));
    expect(table.rows.size).toBe(100);
  });

  it("refuses 101 actions as not valid, and writes nothing", async () => {
    const table = new FakeDynamo("t");
    const error = await table
      .send(puts(101))
      .catch((caught: unknown) => caught);
    expect((error as Error).name).toBe("ValidationException");
    expect(table.rows.size).toBe(0);
  });

  it("refuses two actions on one item as not valid, and writes nothing", async () => {
    const table = new FakeDynamo("t");
    const error = await table
      .send(puts(2, "same"))
      .catch((caught: unknown) => caught);
    expect((error as Error).name).toBe("ValidationException");
    expect(table.rows.size).toBe(0);
  });

  it.each([
    [
      "a ConditionCheck",
      {
        ConditionCheck: {
          TableName: "t",
          Key: { pk: { S: "Y" }, sk: { S: "c" } },
          ConditionExpression: "attribute_exists(pk)",
        },
      },
    ],
    [
      "a Delete",
      { Delete: { TableName: "t", Key: { pk: { S: "Y" }, sk: { S: "d" } } } },
    ],
  ])(
    "counts %s as an action: 100 puts and it are 101, refused, with nothing written",
    async (_name, action) => {
      const table = new FakeDynamo("t");
      const command = puts(100);
      command.input.TransactItems?.push(action);
      const error = await table
        .send(command)
        .catch((caught: unknown) => caught);
      expect((error as Error).name).toBe("ValidationException");
      expect(table.rows.size).toBe(0);
    },
  );

  it("refuses a ConditionCheck on an item that a Put of the same transaction writes", async () => {
    const table = new FakeDynamo("t");
    const command = puts(1);
    command.input.TransactItems?.push({
      ConditionCheck: {
        TableName: "t",
        Key: { pk: { S: "X" }, sk: { S: "k-0" } },
        ConditionExpression: "attribute_not_exists(pk)",
      },
    });
    const error = await table.send(command).catch((caught: unknown) => caught);
    expect((error as Error).name).toBe("ValidationException");
    expect(table.rows.size).toBe(0);
  });
});
