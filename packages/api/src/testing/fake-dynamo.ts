import {
  ConditionalCheckFailedException,
  GetItemCommand,
  ResourceNotFoundException,
  PutItemCommand,
  QueryCommand,
  TransactWriteItemsCommand,
  TransactionCanceledException,
  UpdateItemCommand,
  type AttributeValue,
  type CancellationReason,
  type GetItemCommandInput,
  type GetItemCommandOutput,
  type PutItemCommandInput,
  type PutItemCommandOutput,
  type QueryCommandInput,
  type QueryCommandOutput,
  type TransactWriteItemsCommandInput,
  type TransactWriteItemsCommandOutput,
  type UpdateItemCommandInput,
  type UpdateItemCommandOutput,
} from "@aws-sdk/client-dynamodb";
import { expect } from "vitest";
import type { DynamoClient } from "../dynamo-tries";

type Item = Record<string, AttributeValue>;

const takeExpression = "SET expires = :expires ADD n :one";
const takeCondition = "attribute_not_exists(n) OR n < :cap";
const giveExpression = "SET n = n - :one";
const giveCondition = "n > :zero";
const fetchCondition = "attribute_not_exists(fetchedAt) OR fetchedAt < :at";

function rowKey(item: Item | undefined): string {
  return `${item?.pk?.S ?? ""}|${item?.sk?.S ?? ""}`;
}

function refusal(): ConditionalCheckFailedException {
  return new ConditionalCheckFailedException({
    message: "The conditional request failed",
    $metadata: {},
  });
}

/**
 * A table that does what DynamoDB does with the calls the study routes and the gate
 * make, one call at a time, each atomic. It knows only the expressions they use and
 * refuses any other, so a change to an expression has to change this fake on purpose.
 * It also refuses a read that is not consistent. For tests only.
 */
export class FakeDynamo implements DynamoClient {
  /**
   * `table` is the one name this table answers to. A call for another name fails as it
   * does on DynamoDB, so a store that uses a wrong name is caught. Without it, any name works.
   */
  constructor(private readonly table?: string) {}

  /** Every item of the table, by "pk|sk". */
  readonly rows = new Map<string, Item>();
  /** The input of every UpdateItem, in order. */
  readonly calls: UpdateItemCommandInput[] = [];
  /** The name of every command that arrived, in order, failed ones included. */
  readonly sent: string[] = [];
  /** How many items a Query answers at most before it gives the key to go on from. */
  pageSize = 100;
  /** While set, every call fails with this, as a table that is down would. */
  failWith: unknown;
  /**
   * While set, this many more calls work and then every call fails: with `failWith`
   * when that is set, else with a plain "down" fault. A call that fails writes nothing.
   */
  failAfter: number | undefined;
  /** While set, every TransactWriteItems is cancelled with these reasons and writes nothing. */
  cancelTransactions: CancellationReason[] | undefined;

  /** The gate's counts of tries, as `{ n, expires }`. */
  get items(): Map<string, { n: number; expires: number }> {
    return new Map(
      [...this.rows]
        .filter(([, row]) => row.pk?.S === "TRY")
        .map(([key, row]) => [
          key,
          { n: Number(row.n?.N), expires: Number(row.expires?.N) },
        ]),
    );
  }

  send(command: UpdateItemCommand): Promise<UpdateItemCommandOutput>;
  send(command: GetItemCommand): Promise<GetItemCommandOutput>;
  send(command: PutItemCommand): Promise<PutItemCommandOutput>;
  send(command: QueryCommand): Promise<QueryCommandOutput>;
  send(
    command: TransactWriteItemsCommand,
  ): Promise<TransactWriteItemsCommandOutput>;
  async send(
    command:
      | UpdateItemCommand
      | GetItemCommand
      | PutItemCommand
      | QueryCommand
      | TransactWriteItemsCommand,
  ): Promise<unknown> {
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    this.sent.push(command.constructor.name);
    if (command instanceof UpdateItemCommand) {
      this.calls.push(command.input);
    }
    this.arrive();
    this.wantTable(command);
    if (command instanceof UpdateItemCommand) {
      return this.update(command.input);
    }
    if (command instanceof GetItemCommand) {
      return this.get(command.input);
    }
    if (command instanceof PutItemCommand) {
      return this.put(command.input);
    }
    if (command instanceof QueryCommand) {
      return this.query(command.input);
    }
    return this.transact(command.input);
  }

  /** Throws the fault of a table that is down, when it is. */
  private arrive(): void {
    if (this.failAfter !== undefined && this.failAfter > 0) {
      this.failAfter -= 1;
      return;
    }
    if (this.failWith !== undefined || this.failAfter !== undefined) {
      // A fault that is not an Error object is one of the cases under test.
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw this.failWith ?? new Error("the fake table is down");
    }
  }

  private update(input: UpdateItemCommandInput): UpdateItemCommandOutput {
    const key = rowKey(input.Key);
    const values = input.ExpressionAttributeValues ?? {};
    const row = this.rows.get(key);
    const n = Number(row?.n?.N ?? 0);
    if (input.UpdateExpression === takeExpression) {
      expect(input.ConditionExpression).toBe(takeCondition);
      if (row !== undefined && n >= Number(values[":cap"]?.N)) {
        throw refusal();
      }
      this.rows.set(key, {
        ...input.Key,
        n: { N: String(n + 1) },
        expires: { N: String(Number(values[":expires"]?.N)) },
      });
    } else if (input.UpdateExpression === giveExpression) {
      expect(input.ConditionExpression).toBe(giveCondition);
      if (row === undefined || n <= 0) {
        throw refusal();
      }
      this.rows.set(key, { ...row, n: { N: String(n - 1) } });
    } else {
      throw new Error(`the fake does not know ${input.UpdateExpression ?? ""}`);
    }
    return { $metadata: {} };
  }

  private get(input: GetItemCommandInput): GetItemCommandOutput {
    this.wantConsistent(input.ConsistentRead);
    const row = this.rows.get(rowKey(input.Key));
    return {
      $metadata: {},
      ...(row === undefined ? {} : { Item: structuredClone(row) }),
    };
  }

  private put(input: PutItemCommandInput): PutItemCommandOutput {
    const item = input.Item ?? {};
    this.check(
      input.ConditionExpression,
      this.rows.get(rowKey(item)),
      input.ExpressionAttributeValues,
    );
    this.rows.set(rowKey(item), structuredClone(item));
    return { $metadata: {} };
  }

  private query(input: QueryCommandInput): QueryCommandOutput {
    this.wantConsistent(input.ConsistentRead);
    if (input.KeyConditionExpression !== "pk = :pk") {
      throw new Error(
        `the fake does not know ${input.KeyConditionExpression ?? ""}`,
      );
    }
    const pk = input.ExpressionAttributeValues?.[":pk"]?.S;
    const after = input.ExclusiveStartKey?.sk?.S;
    const found = [...this.rows.values()]
      .filter((row) => row.pk?.S === pk)
      .filter((row) => after === undefined || (row.sk?.S ?? "") > after)
      .sort((a, b) => ((a.sk?.S ?? "") < (b.sk?.S ?? "") ? -1 : 1));
    const size = Math.min(input.Limit ?? this.pageSize, this.pageSize);
    const page = found.slice(0, size);
    const last = page.at(-1);
    return {
      $metadata: {},
      Items: structuredClone(page),
      Count: page.length,
      // Like DynamoDB: a page that reaches its limit gives a key, even at the very end.
      ...(found.length >= size && last !== undefined
        ? {
            LastEvaluatedKey: {
              pk: { S: pk ?? "" },
              sk: { S: last.sk?.S ?? "" },
            },
          }
        : {}),
    };
  }

  /** Every put is checked first and all are written together, or none is. */
  private transact(
    input: TransactWriteItemsCommandInput,
  ): TransactWriteItemsCommandOutput {
    const puts = (input.TransactItems ?? []).flatMap((entry) =>
      entry.Put === undefined ? [] : [entry.Put],
    );
    if (this.cancelTransactions !== undefined) {
      throw this.cancelled(this.cancelTransactions);
    }
    const reasons = puts.map((put): CancellationReason => {
      try {
        this.check(
          put.ConditionExpression,
          this.rows.get(rowKey(put.Item)),
          put.ExpressionAttributeValues,
        );
        return { Code: "None" };
      } catch (error) {
        if (error instanceof ConditionalCheckFailedException) {
          return { Code: "ConditionalCheckFailed" };
        }
        throw error;
      }
    });
    if (reasons.some((reason) => reason.Code !== "None")) {
      throw this.cancelled(reasons);
    }
    for (const put of puts) {
      this.rows.set(rowKey(put.Item), structuredClone(put.Item ?? {}));
    }
    return { $metadata: {} };
  }

  private cancelled(
    reasons: CancellationReason[],
  ): TransactionCanceledException {
    return new TransactionCanceledException({
      message:
        "Transaction cancelled, please refer cancellation reasons for specific reasons",
      $metadata: {},
      CancellationReasons: reasons,
    });
  }

  /** Throws ConditionalCheckFailedException unless the condition holds for the item there now. */
  private check(
    condition: string | undefined,
    current: Item | undefined,
    values: Record<string, AttributeValue> | undefined,
  ): void {
    if (condition === undefined) {
      return;
    }
    if (condition === "attribute_not_exists(pk)") {
      if (current !== undefined) {
        throw refusal();
      }
    } else if (condition === fetchCondition) {
      const had = current?.fetchedAt?.S;
      if (had !== undefined && had >= (values?.[":at"]?.S ?? "")) {
        throw refusal();
      }
    } else {
      throw new Error(`the fake does not know ${condition}`);
    }
  }

  private wantTable(command: { input: object }): void {
    const named =
      command instanceof TransactWriteItemsCommand
        ? (command.input.TransactItems ?? []).map(
            (entry) => entry.Put?.TableName,
          )
        : [(command.input as { TableName?: string }).TableName];
    if (this.table !== undefined && named.some((name) => name !== this.table)) {
      throw new ResourceNotFoundException({
        message: "Requested resource not found",
        $metadata: {},
      });
    }
  }

  private wantConsistent(consistent: boolean | undefined): void {
    if (consistent !== true) {
      throw new Error("the fake wants ConsistentRead: true on every read");
    }
  }
}
