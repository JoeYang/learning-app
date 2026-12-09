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
// The owner store's: a feed is replaced only at the version that was read, an item is
// put live only at a higher version, and an item is retired only if it is there.
const feedCondition = "version = :expected";
const itemCondition = "attribute_not_exists(pk) OR version < :version";
const existsCondition = "attribute_exists(pk)";
// A topic is retired once: the second of two retires at once keeps the first one's time.
const onceCondition = "attribute_exists(pk) AND attribute_not_exists(retired)";
const retireExpression = "SET retired = :retired, retiredAt = :at";
// The study store's progress row: a done counts only when it came after the latest reset, by
// the server's time, and the two times of the row only move on.
const afterReset = "attribute_not_exists(resetAt) OR resetAt < :received";
const latestCondition = `(${afterReset}) AND (attribute_not_exists(lastDoneAt) OR lastDoneAt <= :received)`;
const resetCondition =
  "(attribute_not_exists(resetAt) OR resetAt <= :at) AND (attribute_not_exists(lastDoneAt) OR lastDoneAt <= :at)";

/** What each update of a progress row does to the row, and the one condition it goes with. */
const progressUpdates: Readonly<
  Record<
    string,
    {
      condition: string;
      apply: (row: Item, values: Record<string, AttributeValue>) => Item;
    }
  >
> = {
  "SET lastDoneAt = :received ADD doneCount :one": {
    condition: latestCondition,
    apply: (row, values) => ({
      ...row,
      doneCount: added(row, values),
      lastDoneAt: structuredClone(values[":received"] ?? { S: "" }),
    }),
  },
  "ADD doneCount :one": {
    condition: afterReset,
    apply: (row, values) => ({ ...row, doneCount: added(row, values) }),
  },
  "SET doneCount = :zero, resetAt = :at REMOVE lastDoneAt": {
    condition: resetCondition,
    apply: (row, values) => {
      const kept = { ...row };
      delete kept.lastDoneAt;
      return {
        ...kept,
        doneCount: structuredClone(values[":zero"] ?? { N: "0" }),
        resetAt: structuredClone(values[":at"] ?? { S: "" }),
      };
    },
  },
};

/** `ADD doneCount :one`: a count that is not there is 0. */
function added(
  row: Item,
  values: Record<string, AttributeValue>,
): AttributeValue {
  return {
    N: String(Number(row.doneCount?.N ?? 0) + Number(values[":one"]?.N)),
  };
}

const queryConditions = [
  "pk = :pk",
  "pk = :pk AND sk >= :since",
  "pk = :pk AND sk > :after",
];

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
    } else if (input.UpdateExpression === retireExpression) {
      this.check(input.ConditionExpression, row, values);
      this.rows.set(key, this.retired(row, input.Key, values));
    } else {
      throw new Error(`the fake does not know ${input.UpdateExpression ?? ""}`);
    }
    return { $metadata: {} };
  }

  /** The item as `SET retired = :retired, retiredAt = :at` leaves it. */
  private retired(
    row: Item | undefined,
    itemKey: Item | undefined,
    values: Record<string, AttributeValue>,
  ): Item {
    return {
      ...(row ?? itemKey),
      retired: structuredClone(values[":retired"] ?? { BOOL: true }),
      retiredAt: structuredClone(values[":at"] ?? { S: "" }),
    };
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
    const condition = input.KeyConditionExpression ?? "";
    if (!queryConditions.includes(condition)) {
      throw new Error(`the fake does not know ${condition}`);
    }
    const values = input.ExpressionAttributeValues ?? {};
    const pk = values[":pk"]?.S;
    // The lower bound of the sort key: from the key condition, or the key to go on from.
    const from = condition.endsWith(">= :since")
      ? { at: values[":since"]?.S ?? "", inclusive: true }
      : condition.endsWith("> :after")
        ? { at: values[":after"]?.S ?? "", inclusive: false }
        : undefined;
    const after = input.ExclusiveStartKey?.sk?.S;
    const found = [...this.rows.values()]
      .filter((row) => row.pk?.S === pk)
      .filter((row) => {
        const sk = row.sk?.S ?? "";
        return (
          from === undefined || (from.inclusive ? sk >= from.at : sk > from.at)
        );
      })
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

  /** Every put and update is checked first and all are written together, or none is. */
  private transact(
    input: TransactWriteItemsCommandInput,
  ): TransactWriteItemsCommandOutput {
    const entries = (input.TransactItems ?? []).flatMap((entry) => {
      if (entry.Put !== undefined) {
        const { Item, ConditionExpression, ExpressionAttributeValues } =
          entry.Put;
        return [
          {
            key: rowKey(Item),
            condition: ConditionExpression,
            values: ExpressionAttributeValues,
            write: () => {
              this.rows.set(rowKey(Item), structuredClone(Item ?? {}));
            },
          },
        ];
      }
      if (entry.Update !== undefined) {
        const { Key, UpdateExpression, ConditionExpression } = entry.Update;
        const values = entry.Update.ExpressionAttributeValues ?? {};
        const progress = Object.hasOwn(progressUpdates, UpdateExpression ?? "")
          ? progressUpdates[UpdateExpression ?? ""]
          : undefined;
        if (progress !== undefined) {
          if (ConditionExpression !== progress.condition) {
            throw new Error(
              `the fake wants the condition of ${UpdateExpression ?? ""} to be ${progress.condition}`,
            );
          }
          return [
            {
              key: rowKey(Key),
              condition: ConditionExpression,
              values,
              write: () => {
                const current = this.rows.get(rowKey(Key)) ?? { ...Key };
                this.rows.set(rowKey(Key), progress.apply(current, values));
              },
            },
          ];
        }
        if (UpdateExpression !== retireExpression) {
          throw new Error(`the fake does not know ${UpdateExpression ?? ""}`);
        }
        return [
          {
            key: rowKey(Key),
            condition: ConditionExpression,
            values,
            write: () => {
              this.rows.set(
                rowKey(Key),
                this.retired(this.rows.get(rowKey(Key)), Key, values),
              );
            },
          },
        ];
      }
      return [];
    });
    // DynamoDB takes at most 100 actions in one transaction, of every kind (Put, Update, Delete
    // and ConditionCheck), each on an item of its own.
    const actions = (input.TransactItems ?? []).map((entry) =>
      rowKey(
        entry.Put?.Item ??
          entry.Update?.Key ??
          entry.Delete?.Key ??
          entry.ConditionCheck?.Key,
      ),
    );
    if (actions.length > 100 || new Set(actions).size < actions.length) {
      throw Object.assign(
        new Error(
          "a transaction holds at most 100 actions, each on an item of its own",
        ),
        { name: "ValidationException" },
      );
    }
    if (this.cancelTransactions !== undefined) {
      throw this.cancelled(this.cancelTransactions);
    }
    const reasons = entries.map((entry): CancellationReason => {
      try {
        this.check(entry.condition, this.rows.get(entry.key), entry.values);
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
    for (const entry of entries) {
      entry.write();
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
    } else if (condition === existsCondition) {
      if (current === undefined) {
        throw refusal();
      }
    } else if (condition === onceCondition) {
      if (current === undefined || current.retired !== undefined) {
        throw refusal();
      }
    } else if (condition === afterReset || condition === latestCondition) {
      const received = values?.[":received"]?.S ?? "";
      const resetAt = current?.resetAt?.S;
      const lastDoneAt = current?.lastDoneAt?.S;
      if (
        (resetAt !== undefined && !(resetAt < received)) ||
        (condition === latestCondition &&
          lastDoneAt !== undefined &&
          !(lastDoneAt <= received))
      ) {
        throw refusal();
      }
    } else if (condition === resetCondition) {
      const at = values?.[":at"]?.S ?? "";
      const resetAt = current?.resetAt?.S;
      const lastDoneAt = current?.lastDoneAt?.S;
      if (
        (resetAt !== undefined && !(resetAt <= at)) ||
        (lastDoneAt !== undefined && !(lastDoneAt <= at))
      ) {
        throw refusal();
      }
    } else if (condition === feedCondition) {
      // A feed that is not there has no version, and a comparison with it is false.
      if (
        current?.version?.N === undefined ||
        Number(current.version.N) !== Number(values?.[":expected"]?.N)
      ) {
        throw refusal();
      }
    } else if (condition === itemCondition) {
      // An item with no version is not lower than any: the comparison is false.
      if (
        current !== undefined &&
        !(Number(current.version?.N) < Number(values?.[":version"]?.N))
      ) {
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
            (entry) =>
              entry.Put?.TableName ??
              entry.Update?.TableName ??
              entry.Delete?.TableName ??
              entry.ConditionCheck?.TableName,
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
