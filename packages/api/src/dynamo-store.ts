import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  GetItemCommand,
  PutItemCommand,
  QueryCommand,
  TransactWriteItemsCommand,
  type AttributeValue,
  type GetItemCommandOutput,
  type PutItemCommandOutput,
  type QueryCommandOutput,
  type TransactWriteItemsCommandOutput,
} from "@aws-sdk/client-dynamodb";
import {
  RESET_ITEMS_MAX,
  feedSchema,
  itemsIndexEntrySchema,
  progressEntrySchema,
  topicsIndexEntrySchema,
  type ItemsIndexEntry,
  type ProgressEntry,
  type StudyEvent,
  type TopicsIndexEntry,
} from "@joes-learning-app/schema";
import {
  StoreError,
  type FeedSnapshot,
  type PutEventResult,
  type ResetTopicResult,
  type StudyStore,
} from "./store";

/**
 * The part of the DynamoDB client that the study store uses. The real `DynamoDBClient`
 * fits it, and so does a fake in a test.
 */
export interface StoreClient {
  send(command: GetItemCommand): Promise<GetItemCommandOutput>;
  send(command: PutItemCommand): Promise<PutItemCommandOutput>;
  send(command: QueryCommand): Promise<QueryCommandOutput>;
  send(
    command: TransactWriteItemsCommand,
  ): Promise<TransactWriteItemsCommandOutput>;
}

/** The feed as the table keeps it: the list and its version. The fetch time is kept apart. */
const feedSnapshotSchema = feedSchema.pick({ version: true, entries: true });

export type Row = Record<string, AttributeValue>;

/** What a StoreError says of a fault: its kind, never its own words, which can name the account. */
export function fault(error: unknown): StoreError {
  const kind = error instanceof Error ? error.name : "an error";
  return new StoreError(`the table did not answer: ${kind}`, { cause: error });
}

/** Whether a fault is a transaction that DynamoDB cancelled: a condition failed, or it clashed with another. */
export const cancelled = (error: unknown): boolean =>
  error instanceof Error && error.name === "TransactionCanceledException";

/** Whether a fault is a condition that did not hold. */
export const conditionFailed = (error: unknown): boolean =>
  error instanceof Error && error.name === "ConditionalCheckFailedException";

/** The reason code of each part of a cancelled transaction, in order; none when it names none. */
export function reasonsOf(error: unknown): (string | undefined)[] {
  const reasons = (error as { CancellationReasons?: { Code?: string }[] })
    .CancellationReasons;
  return (reasons ?? []).map((reason) => reason.Code);
}

/**
 * Whether a transaction was cancelled because it lost a race: a condition that no longer
 * holds (the row is not as it was read) or a clash with another transaction, and nothing
 * else. A write that lost a race reads again and tries again. Any other reason (throttled,
 * not valid, or none given) is a fault of the table, so a 503, and it is not tried again.
 */
export function lostRace(error: unknown): boolean {
  if (!cancelled(error)) {
    return false;
  }
  const codes = reasonsOf(error);
  const race = ["ConditionalCheckFailed", "TransactionConflict"];
  return (
    codes.some((code) => race.includes(code ?? "")) &&
    codes.every((code) => code === "None" || race.includes(code ?? ""))
  );
}

/**
 * The put that moves the topics revision on from `expected`, only if it is still that: the
 * first one only if there is none, as the first feed is written. Every write that depends on
 * what the topics list puts it in its transaction.
 */
export function revisionMove(table: string, expected: number, at: string) {
  return {
    TableName: table,
    Item: {
      pk: { S: "TOPICS" },
      sk: { S: "revision" },
      version: { N: String(expected + 1) },
      updatedAt: { S: at },
    },
    ...(expected === 0
      ? { ConditionExpression: "attribute_not_exists(pk)" }
      : {
          ConditionExpression: "version = :expected",
          ExpressionAttributeValues: {
            ":expected": { N: String(expected) },
          },
        }),
  };
}

/**
 * Every row of one partition of the table, page by page, each page read consistently. A
 * fault of the table is a StoreError.
 */
export async function queryPartition(
  client: StoreClient,
  table: string,
  pk: string,
): Promise<Row[]> {
  const rows: Row[] = [];
  let start: Row | undefined;
  do {
    let page: QueryCommandOutput;
    try {
      page = await client.send(
        new QueryCommand({
          TableName: table,
          KeyConditionExpression: "pk = :pk",
          ExpressionAttributeValues: { ":pk": { S: pk } },
          ExclusiveStartKey: start,
          ConsistentRead: true,
        }),
      );
    } catch (error) {
      throw fault(error);
    }
    rows.push(...(page.Items ?? []));
    start = page.LastEvaluatedKey;
  } while (start !== undefined);
  return rows;
}

/** How many times a done is written again when its progress row holds a later time than it. */
const progressTries = 3;

/**
 * How a done counts on its progress row: `latest`, as the last done; `earlier`, as a done
 * before the last one that is there; `none`, not at all (it came before the latest reset).
 * An event that is not a done is always `none`.
 */
type Count = "latest" | "earlier" | "none";

/**
 * How a done counts on the row as it is now, by the server's times. Times are 24-character
 * UTC texts, so text order is time order.
 */
function countFor(row: Row | undefined, event: StudyEvent): Count {
  const resetAt = row?.resetAt?.S;
  const lastDoneAt = row?.lastDoneAt?.S;
  if (resetAt !== undefined && !(resetAt < event.received)) {
    return "none";
  }
  return lastDoneAt !== undefined && lastDoneAt > event.received
    ? "earlier"
    : "latest";
}

/** Whether the only part of an event's transaction that was refused is the progress row's condition. */
function onlyProgressRefused(error: unknown): boolean {
  const [eventPut, marker, progress] = reasonsOf(error);
  return (
    eventPut === "None" &&
    marker === "None" &&
    progress === "ConditionalCheckFailed"
  );
}

/**
 * The `reset` event the server stores for one item: a new id, and a new session, since no
 * phone session made it. The server's time is both its `at` and its `received`.
 */
function resetEvent(item: string, at: string): StudyEvent {
  return {
    id: randomUUID(),
    type: "reset",
    item,
    session: randomUUID(),
    at,
    data: {},
    received: at,
  };
}

/** An event without the server's time: what two copies of one event share. */
function withoutReceived(event: unknown): unknown {
  if (typeof event !== "object" || event === null || Array.isArray(event)) {
    return event;
  }
  return Object.fromEntries(
    Object.entries(event).filter(([name]) => name !== "received"),
  );
}

/** Whether the text is the same event as `event`, whatever its `received`. */
function sameEvent(text: string | undefined, event: StudyEvent): boolean {
  try {
    const stored: unknown = JSON.parse(text ?? "");
    return (
      typeof stored === "object" &&
      stored !== null &&
      isDeepStrictEqual(withoutReceived(stored), withoutReceived(event))
    );
  } catch {
    return false;
  }
}

/**
 * The study store on the site's one DynamoDB table (string keys `pk` and `sk`).
 *
 * An event is two items, written in one transaction, each only if its key is free:
 * `EVENT <received>#<id>` holds the event as JSON in `event`, and `ID <id>` holds `ref`,
 * the sort key of that EVENT item. The marker is what makes an id unique. Keying the
 * events by `received` lets a reader ask for what arrived since a time.
 *
 * `PROGRESS <item>` holds the item's progress since its latest reset: `doneCount` (a number),
 * `lastDoneAt` (the server's time of the last done, there only while `doneCount` is above 0)
 * and `resetAt` (the server's time of the latest reset, there once the item was reset). A done
 * updates it in the event's own transaction, and a reset in the reset's.
 *
 * `FEED current` holds `version` (a number) and `entries` (the list as JSON). The owner
 * writes it. `FEED fetched` holds `fetchedAt`, the latest time a phone fetched the feed.
 * It is a different item, so a phone's fetch can never race with the owner setting the feed.
 * `ITEM <id>` holds `manifest` (JSON), `publishedAt`, and `retired` (true once retired).
 * `TOPIC <id>` holds `topic` (JSON), `publishedAt`, and `retired` in the same way.
 *
 * Every read is consistent, because a resend must see the write that came just before.
 * A fault of the table is a StoreError. A stored feed or item that is damaged is not: a
 * feed is a plain Error, so a 500, and an item is logged by id and left out.
 */
export class DynamoStore implements StudyStore {
  constructor(
    private readonly client: StoreClient,
    private readonly table: string,
    private readonly log: (message: string, error: unknown) => void = (
      message,
      error,
    ) => {
      console.error(message, error);
    },
  ) {}

  /**
   * Stores the event once. When the transaction is cancelled, an earlier write holds the
   * id: the marker says where its event is, and the two are compared. A cancel with no
   * marker is not a duplicate, so it is a StoreError: the caller may send it again.
   *
   * A `done` also counts on its item's progress row, in the same transaction, so that the
   * row never counts an event that is not stored, or misses one that is. The row's condition
   * (see `progressCount`) refuses it when the row already holds a later server time than this
   * done: then the row is read, and the event is written again with the count that fits, up
   * to 3 times in all. Nothing else is read, and the EVENT partition never is.
   *
   * That refusal is ordinary concurrency, not a rare fault: `received` is stamped once for a
   * whole batch (events.ts) before its events are written one by one, so a reset or a done of
   * another request, stamped later, is often written first, even when every clock is right
   * (two Lambdas' clocks also differ a little). Without the read and the second write, such a
   * done would be a 503 every time it lost that race.
   */
  async putEvent(event: StudyEvent): Promise<PutEventResult> {
    let count: Count = event.type === "done" ? "latest" : "none";
    for (let attempt = 0; attempt < progressTries; attempt++) {
      try {
        await this.client.send(
          new TransactWriteItemsCommand({
            TransactItems: [
              ...this.eventPuts(event),
              ...this.progressCount(event, count),
            ],
          }),
        );
        return "stored";
      } catch (error) {
        if (!cancelled(error)) {
          throw fault(error);
        }
        if (count === "none" || !onlyProgressRefused(error)) {
          return this.compareWithStored(event, error);
        }
        // The id is free, and a write stamped later than this done got to the row first:
        // count it as the row says.
        count = countFor(await this.read("PROGRESS", event.item), event);
      }
    }
    throw new StoreError(
      "the progress of the item kept changing while a done was stored",
    );
  }

  /**
   * The two puts of an event, each only if its key is free: `EVENT <received>#<id>`, which
   * holds the event as JSON, and `ID <id>`, the marker that makes the id unique.
   */
  private eventPuts(event: StudyEvent) {
    const sort = `${event.received}#${event.id}`;
    return [
      {
        Put: {
          TableName: this.table,
          Item: {
            pk: { S: "EVENT" },
            sk: { S: sort },
            event: { S: JSON.stringify(event) },
          },
          ConditionExpression: "attribute_not_exists(pk)",
        },
      },
      {
        Put: {
          TableName: this.table,
          Item: { pk: { S: "ID" }, sk: { S: event.id }, ref: { S: sort } },
          ConditionExpression: "attribute_not_exists(pk)",
        },
      },
    ];
  }

  /**
   * The update of the item's progress row that counts a done, or none. A done counts only
   * when the server got it after the latest reset (`resetAt`), so one in the reset's own
   * millisecond does not. `latest` also makes it the last done time, only if no later one is
   * there; `earlier` only counts it. A row that is not there is made.
   */
  private progressCount(event: StudyEvent, count: Count) {
    if (count === "none") {
      return [];
    }
    const afterReset = "attribute_not_exists(resetAt) OR resetAt < :received";
    return [
      {
        Update: {
          TableName: this.table,
          Key: { pk: { S: "PROGRESS" }, sk: { S: event.item } },
          ...(count === "latest"
            ? {
                UpdateExpression:
                  "SET lastDoneAt = :received ADD doneCount :one",
                ConditionExpression: `(${afterReset}) AND (attribute_not_exists(lastDoneAt) OR lastDoneAt <= :received)`,
              }
            : {
                UpdateExpression: "ADD doneCount :one",
                ConditionExpression: afterReset,
              }),
          ExpressionAttributeValues: {
            ":received": { S: event.received },
            ":one": { N: "1" },
          },
        },
      },
    ];
  }

  private async compareWithStored(
    event: StudyEvent,
    cancel: unknown,
  ): Promise<PutEventResult> {
    const marker = await this.read("ID", event.id);
    if (marker === undefined) {
      throw new StoreError(
        "the write was cancelled but no event holds the id",
        {
          cause: cancel,
        },
      );
    }
    const ref = marker.ref?.S;
    const held = ref === undefined ? undefined : await this.read("EVENT", ref);
    if (held === undefined) {
      throw new StoreError(
        "an id marker points at an event that is not there",
        {
          cause: cancel,
        },
      );
    }
    return sameEvent(held.event?.S, event) ? "already" : "conflict";
  }

  async readFeed(): Promise<FeedSnapshot> {
    const row = await this.read("FEED", "current");
    if (row === undefined) {
      return { version: 0, entries: [] };
    }
    let entries: unknown;
    try {
      entries = JSON.parse(row.entries?.S ?? "");
    } catch (error) {
      throw new Error("the stored feed is damaged", { cause: error });
    }
    const feed = feedSnapshotSchema.safeParse({
      version: Number(row.version?.N),
      entries,
    });
    if (!feed.success) {
      throw new Error("the stored feed is not a valid feed", {
        cause: feed.error,
      });
    }
    return feed.data;
  }

  /**
   * Keeps the latest time only: a write of an older time, or of the same time, is
   * refused by its condition, and that is not a fault.
   */
  async recordFetch(at: string): Promise<void> {
    try {
      await this.client.send(
        new PutItemCommand({
          TableName: this.table,
          Item: {
            pk: { S: "FEED" },
            sk: { S: "fetched" },
            fetchedAt: { S: at },
          },
          ConditionExpression:
            "attribute_not_exists(fetchedAt) OR fetchedAt < :at",
          ExpressionAttributeValues: { ":at": { S: at } },
        }),
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.name === "ConditionalCheckFailedException"
      ) {
        return;
      }
      throw fault(error);
    }
  }

  async listItems(): Promise<ItemsIndexEntry[]> {
    const rows = await queryPartition(this.client, this.table, "ITEM");
    return rows.flatMap((row) => {
      const item = this.itemOf(row);
      return item === undefined ? [] : [item];
    });
  }

  async listTopics(): Promise<TopicsIndexEntry[]> {
    const rows = await queryPartition(this.client, this.table, "TOPIC");
    return rows.flatMap((row) => {
      const topic = this.topicOf(row);
      return topic === undefined ? [] : [topic];
    });
  }

  /**
   * The topics revision, from `TOPICS revision`, or 0 when there is none yet. A revision that
   * is not a whole number is damaged: a plain Error, so a 500, as a damaged feed is.
   */
  async topicsRevision(): Promise<number> {
    const row = await this.read("TOPICS", "revision");
    if (row === undefined) {
      return 0;
    }
    const revision = Number(row.version?.N);
    if (!Number.isInteger(revision) || revision < 1) {
      throw new Error("the stored topics revision is damaged");
    }
    return revision;
  }

  /** Every progress row, page by page. A row that is damaged is logged by its item and left out. */
  async listProgress(): Promise<ProgressEntry[]> {
    const rows = await queryPartition(this.client, this.table, "PROGRESS");
    return rows.flatMap((row) => {
      const item = row.sk?.S ?? "";
      const entry = progressEntrySchema.safeParse({
        item,
        done: Number(row.doneCount?.N),
        lastDoneAt: row.lastDoneAt?.S ?? null,
        resetAt: row.resetAt?.S ?? null,
      });
      if (!entry.success) {
        this.log(
          `a progress row is damaged and is left out: ${item}`,
          entry.error,
        );
        return [];
      }
      return [entry.data];
    });
  }

  /**
   * One try at a reset of the live topic `id` at `at`, in one transaction: for each of its
   * items, a stored `reset` event (a fresh id and session, `at` as both its times) with its ID
   * marker, and the progress row set to 0 with `resetAt`; and the topics revision moved on,
   * only if it is still the one read before the topic, so that a topic retired or given new
   * items in between cancels it. A row's own condition cancels it too when the row holds a
   * later server time: a done stamped after `at` but written first, as requests that run at
   * once do (a batch is stamped before its events are written, and the reset reads before it
   * writes). A cancel that lost a race is `stale`, with nothing written, and the route tries
   * again at a fresh time; any other is a StoreError.
   */
  async resetTopic(id: string, at: string): Promise<ResetTopicResult> {
    const revision = await this.topicsRevision();
    const row = await this.read("TOPIC", id);
    const live = row === undefined ? undefined : this.topicOf(row);
    if (live === undefined) {
      return { result: "not-found" };
    }
    const items = live.topic.phases.flatMap((phase) => phase.items);
    if (items.length > RESET_ITEMS_MAX) {
      return { result: "too-many", items: items.length };
    }
    try {
      await this.client.send(
        new TransactWriteItemsCommand({
          TransactItems: [
            ...items.flatMap((item) => [
              ...this.eventPuts(resetEvent(item, at)),
              { Update: this.progressReset(item, at) },
            ]),
            { Put: revisionMove(this.table, revision, at) },
          ],
        }),
      );
      return { result: "reset", items };
    } catch (error) {
      if (!lostRace(error)) {
        throw fault(error);
      }
      return { result: "stale" };
    }
  }

  /**
   * The update that starts an item's progress again at the server time `at`: no done, and
   * `resetAt`. Only if no later reset or done is there, so that the row's times only move on.
   */
  private progressReset(item: string, at: string) {
    return {
      TableName: this.table,
      Key: { pk: { S: "PROGRESS" }, sk: { S: item } },
      UpdateExpression:
        "SET doneCount = :zero, resetAt = :at REMOVE lastDoneAt",
      ConditionExpression:
        "(attribute_not_exists(resetAt) OR resetAt <= :at) AND (attribute_not_exists(lastDoneAt) OR lastDoneAt <= :at)",
      ExpressionAttributeValues: { ":at": { S: at }, ":zero": { N: "0" } },
    };
  }

  /** The topic a row holds, or undefined when it is retired or damaged. A damaged one is logged by id. */
  private topicOf(row: Row): TopicsIndexEntry | undefined {
    if (row.retired?.BOOL === true) {
      return undefined;
    }
    const id = row.sk?.S ?? "";
    try {
      const topic: unknown = JSON.parse(row.topic?.S ?? "");
      const entry = topicsIndexEntrySchema.parse({
        topic,
        publishedAt: row.publishedAt?.S,
      });
      if (entry.topic.id !== id) {
        throw new Error("the topic is of another id");
      }
      return entry;
    } catch (error) {
      this.log(`a topic is damaged and is left out of the list: ${id}`, error);
      return undefined;
    }
  }

  /** The item a row holds, or undefined when it is retired or damaged. A damaged one is logged by id. */
  private itemOf(row: Row): ItemsIndexEntry | undefined {
    if (row.retired?.BOOL === true) {
      return undefined;
    }
    const id = row.sk?.S ?? "";
    try {
      const manifest: unknown = JSON.parse(row.manifest?.S ?? "");
      const entry = itemsIndexEntrySchema.parse({
        manifest,
        publishedAt: row.publishedAt?.S,
      });
      if (entry.manifest.id !== id) {
        throw new Error("the manifest is of another id");
      }
      return entry;
    } catch (error) {
      this.log(`an item is damaged and is left out of the index: ${id}`, error);
      return undefined;
    }
  }

  /** One consistent read of one item. */
  private async read(pk: string, sk: string): Promise<Row | undefined> {
    try {
      const out = await this.client.send(
        new GetItemCommand({
          TableName: this.table,
          Key: { pk: { S: pk }, sk: { S: sk } },
          ConsistentRead: true,
        }),
      );
      return out.Item;
    } catch (error) {
      throw fault(error);
    }
  }
}
