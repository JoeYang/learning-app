import { isDeepStrictEqual } from "node:util";
import {
  GetItemCommand,
  PutItemCommand,
  QueryCommand,
  TransactWriteItemsCommand,
  UpdateItemCommand,
  type GetItemCommandOutput,
  type PutItemCommandOutput,
  type QueryCommandOutput,
  type TransactWriteItemsCommandOutput,
  type UpdateItemCommandOutput,
} from "@aws-sdk/client-dynamodb";
import {
  manifestSchema,
  studyEventSchema,
  topicSchema,
  utcTimestamp,
  type FeedEntry,
  type Manifest,
  type StudyEvent,
  type Topic,
} from "@joes-learning-app/schema";
import {
  DynamoStore,
  cancelled,
  conditionFailed,
  fault,
  queryPartition,
  type Row,
} from "../dynamo-store";
import type {
  EventsPage,
  FeedSnapshot,
  ItemRecord,
  OwnerFeed,
  OwnerStore,
  PutLiveResult,
  PutTopicResult,
  RetireResult,
  RetireTopicResult,
  SetFeedResult,
  TopicRecord,
} from "../store";

/**
 * The part of the DynamoDB client that the owner store uses: the study store's calls and
 * an update. The real `DynamoDBClient` fits it, and so does the fake in a test.
 */
export interface OwnerClient {
  send(command: GetItemCommand): Promise<GetItemCommandOutput>;
  send(command: PutItemCommand): Promise<PutItemCommandOutput>;
  send(command: QueryCommand): Promise<QueryCommandOutput>;
  send(command: UpdateItemCommand): Promise<UpdateItemCommandOutput>;
  send(
    command: TransactWriteItemsCommand,
  ): Promise<TransactWriteItemsCommandOutput>;
}

/** How many times a retire reads and writes again when the feed or the topics changed under it. */
const retireTries = 3;

/**
 * The owner store on the site's one DynamoDB table, over the layout that `DynamoStore`
 * documents (api.md has the whole table). It reads what the phone wrote and writes what
 * the phone reads, and never writes an EVENT, an ID or the `FEED fetched` item.
 *
 * Every read is consistent, so that the owner sees what was just stored. A fault of the
 * table is a StoreError, and a condition that did not hold is a result, never a fault.
 */
export class DynamoOwnerStore implements OwnerStore {
  private readonly study: DynamoStore;

  constructor(
    private readonly client: OwnerClient,
    private readonly table: string,
    private readonly log: (message: string, error: unknown) => void = (
      message,
      error,
    ) => {
      console.error(message, error);
    },
  ) {
    this.study = new DynamoStore(client, table, log);
  }

  /**
   * Up to `limit` events from `since`, oldest first. An event's key is its `received`
   * time and its id, so that events received in the same millisecond are in a fixed
   * order, and a page can end among them: `after` is the key of the last event of the
   * page before, and the next page starts just after it. One more than `limit` is
   * asked for, so that the last page says it is the last.
   */
  async eventsSince(
    since: string,
    after: string | undefined,
    limit: number,
  ): Promise<EventsPage> {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new RangeError("the limit must be a whole number, 1 or more");
    }
    const resume = after !== undefined && after >= since;
    let page: QueryCommandOutput;
    try {
      page = await this.client.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: resume
            ? "pk = :pk AND sk > :after"
            : "pk = :pk AND sk >= :since",
          ExpressionAttributeValues: {
            ":pk": { S: "EVENT" },
            ...(resume
              ? { ":after": { S: after } }
              : { ":since": { S: since } }),
          },
          Limit: limit + 1,
          ConsistentRead: true,
        }),
      );
    } catch (error) {
      throw fault(error);
    }
    const rows = page.Items ?? [];
    const taken = rows.slice(0, limit);
    const next =
      rows.length > limit
        ? (taken.at(-1)?.sk?.S ?? null)
        : (page.LastEvaluatedKey?.sk?.S ?? null);
    const events = taken.flatMap((row) => {
      const event = this.eventOf(row);
      return event === undefined ? [] : [event];
    });
    return { events, next };
  }

  /** The event a row holds, or undefined when it is damaged or is not the event of its key. A damaged one is logged by key. */
  private eventOf(row: Row): StudyEvent | undefined {
    const key = row.sk?.S ?? "";
    try {
      const event = studyEventSchema.parse(JSON.parse(row.event?.S ?? ""));
      if (key !== `${event.received}#${event.id}`) {
        throw new Error("the event is not the one that its key names");
      }
      return event;
    } catch (error) {
      this.log(
        `an event is damaged and is left out of the results: ${key}`,
        error,
      );
      return undefined;
    }
  }

  /**
   * The feed as the phone reads it, and when a phone last fetched it. It reads and
   * records nothing: the fetch item is the phone route's own.
   */
  async readFeed(): Promise<OwnerFeed> {
    const snapshot = await this.study.readFeed();
    const fetched = (await this.read("FEED", "fetched"))?.fetchedAt?.S;
    return {
      ...snapshot,
      lastFetchedAt:
        fetched !== undefined && utcTimestamp.safeParse(fetched).success
          ? fetched
          : null,
    };
  }

  /**
   * One conditional write: the feed is stored at `expected + 1` only if the stored
   * version is `expected`, or there is no feed and `expected` is 0. When the condition
   * fails, the stored version is read and given back, so that the caller can say it.
   */
  async setFeed(
    expected: number,
    entries: readonly FeedEntry[],
    at: string,
  ): Promise<SetFeedResult> {
    const version = expected + 1;
    try {
      await this.client.send(
        new PutItemCommand({
          TableName: this.table,
          Item: {
            pk: { S: "FEED" },
            sk: { S: "current" },
            version: { N: String(version) },
            entries: { S: JSON.stringify(entries) },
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
        }),
      );
      return { result: "set", version };
    } catch (error) {
      if (!conditionFailed(error)) {
        throw fault(error);
      }
    }
    const current = await this.read("FEED", "current");
    return { result: "conflict", version: Number(current?.version?.N ?? 0) };
  }

  /**
   * Every ITEM record, page by page, retired ones too. A record that is damaged is
   * logged by id and left out, as the phone's index leaves it out.
   */
  async listAllItems(): Promise<ItemRecord[]> {
    const rows = await queryPartition(this.client, this.table, "ITEM");
    return rows.flatMap((row) => {
      const item = this.recordOf(row);
      return item === undefined ? [] : [item];
    });
  }

  async readItem(id: string): Promise<ItemRecord | undefined> {
    const row = await this.read("ITEM", id);
    return row === undefined ? undefined : this.recordOf(row);
  }

  /**
   * One conditional put, of the whole record: it is stored only if there is none or its
   * `version` is lower than this manifest's. The record has no `retired`, so that a
   * retired item that gets a higher version is live again. The version is its own
   * attribute because a condition cannot look inside the manifest's JSON. A phone's
   * index reads `manifest` and `publishedAt` and ignores the rest.
   */
  putLiveItem(manifest: Manifest, at: string): Promise<PutLiveResult> {
    return this.putLive("ITEM", "manifest", manifest, at);
  }

  /**
   * The conditional put of a whole record, an ITEM or a TOPIC: `value` is kept as JSON in
   * `field`, with its own `version` beside it so that the condition can read it. When the
   * condition fails, the stored version is read and given back.
   */
  private async putLive(
    pk: string,
    field: string,
    value: { readonly id: string; readonly version: number },
    at: string,
  ): Promise<PutLiveResult> {
    try {
      await this.client.send(
        new PutItemCommand(this.livePut(pk, field, value, at)),
      );
      return { result: "live" };
    } catch (error) {
      if (!conditionFailed(error)) {
        throw fault(error);
      }
    }
    const current = await this.read(pk, value.id);
    return { result: "conflict", version: versionOf(current, field) };
  }

  /**
   * The put of a whole record, with its condition: only if there is none, or its `version` is
   * lower than this one's.
   */
  private livePut(
    pk: string,
    field: string,
    value: { readonly id: string; readonly version: number },
    at: string,
  ) {
    return {
      TableName: this.table,
      Item: {
        pk: { S: pk },
        sk: { S: value.id },
        [field]: { S: JSON.stringify(value) },
        publishedAt: { S: at },
        version: { N: String(value.version) },
      },
      ConditionExpression: "attribute_not_exists(pk) OR version < :version",
      ExpressionAttributeValues: {
        ":version": { N: String(value.version) },
      },
    };
  }

  /**
   * Marks the item retired and, when the feed names it (an entry of it, or a warm-up
   * question from it), writes the feed without them at the next version. Both writes are
   * one transaction, so that no phone can see the item gone from the feed and still in
   * the index, or the other way round; and the feed is written only at the version that
   * was read, so that a set feed that arrives meanwhile is not overwritten with a stale
   * list. A lost race reads and writes again, up to 3 times in all, and then it is a
   * `conflict`. A retired item that is retired again keeps the time it was first retired.
   *
   * An item that a live topic lists is not retired: the answer names the topics. The topics
   * revision is read before the topics, and the write moves it on only if it is still that,
   * so a topic published between the check and the write cancels the write, and the next
   * try sees it.
   */
  async retireItem(id: string, at: string): Promise<RetireResult> {
    for (let attempt = 0; attempt < retireTries; attempt++) {
      const revision = await this.topicsRevision();
      const item = await this.read("ITEM", id);
      if (item === undefined) {
        return "not-found";
      }
      const heldBy = (await this.listAllTopics())
        .filter(
          ({ topic, retiredAt }) =>
            retiredAt === null &&
            topic.phases.some((phase) => phase.items.includes(id)),
        )
        .map(({ topic }) => topic.id);
      if (heldBy.length > 0) {
        return { heldBy };
      }
      const feed = await this.study.readFeed();
      const entries = withoutItem(feed.entries, id);
      const feedChanges = !isDeepStrictEqual(entries, feed.entries);
      const retire = item.retired?.BOOL !== true;
      if (!feedChanges && !retire) {
        return "retired";
      }
      try {
        await this.writeRetire(
          id,
          at,
          retire,
          feedChanges ? { feed, entries } : undefined,
          revision,
        );
        return "retired";
      } catch (error) {
        if (!lostRace(error)) {
          throw fault(error);
        }
        // The item, the feed or the topics are not as they were read: read them again.
      }
    }
    return "conflict";
  }

  /**
   * The writes of one retire, in one transaction: the item's mark and the feed, each when it
   * is needed, and always the topics revision moved on from `revision`.
   */
  private async writeRetire(
    id: string,
    at: string,
    retire: boolean,
    feed: { feed: FeedSnapshot; entries: FeedEntry[] } | undefined,
    revision: number,
  ): Promise<void> {
    const mark = this.retiredMark("ITEM", id, at);
    const rewrite = (change: { feed: FeedSnapshot; entries: FeedEntry[] }) => ({
      TableName: this.table,
      Item: {
        pk: { S: "FEED" },
        sk: { S: "current" },
        version: { N: String(change.feed.version + 1) },
        entries: { S: JSON.stringify(change.entries) },
        updatedAt: { S: at },
      },
      ConditionExpression: "version = :expected",
      ExpressionAttributeValues: {
        ":expected": { N: String(change.feed.version) },
      },
    });
    await this.client.send(
      new TransactWriteItemsCommand({
        TransactItems: [
          ...(retire ? [{ Update: mark }] : []),
          ...(feed === undefined ? [] : [{ Put: rewrite(feed) }]),
          { Put: this.revisionMove(revision, at) },
        ],
      }),
    );
  }

  /**
   * Every TOPIC record, page by page, retired ones too. A record that is damaged is logged
   * by id and left out.
   */
  async listAllTopics(): Promise<TopicRecord[]> {
    const rows = await queryPartition(this.client, this.table, "TOPIC");
    return rows.flatMap((row) => {
      const topic = this.topicRecordOf(row);
      return topic === undefined ? [] : [topic];
    });
  }

  async readTopic(id: string): Promise<TopicRecord | undefined> {
    const row = await this.read("TOPIC", id);
    return row === undefined ? undefined : this.topicRecordOf(row);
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

  /**
   * One transaction: the put of the whole TOPIC record, as for an item (only if there is none
   * or its `version` is lower, and with no `retired`, so that a retired topic that gets a
   * higher version is live again), and the topics revision moved on from `revision`, only if
   * it is still that. When the transaction is cancelled, the topic is read: when the topic's
   * own condition failed, or its version is not lower, it is a `conflict` with the stored
   * version; else the revision moved: `stale`.
   */
  async putLiveTopic(
    topic: Topic,
    at: string,
    revision: number,
  ): Promise<PutTopicResult> {
    let refused: boolean;
    try {
      await this.client.send(
        new TransactWriteItemsCommand({
          TransactItems: [
            { Put: this.livePut("TOPIC", "topic", topic, at) },
            { Put: this.revisionMove(revision, at) },
          ],
        }),
      );
      return { result: "live" };
    } catch (error) {
      if (!lostRace(error)) {
        throw fault(error);
      }
      // DynamoDB names the reason of each part, in order: the first is the topic's own.
      refused = reasonsOf(error)[0] === "ConditionalCheckFailed";
    }
    const current = await this.read("TOPIC", topic.id);
    const stored = current === undefined ? 0 : versionOf(current, "topic");
    return refused || stored >= topic.version
      ? { result: "conflict", version: stored }
      : { result: "stale" };
  }

  /**
   * The put that moves the topics revision on from `expected`, only if it is still that: the
   * first one only if there is none, as the first feed is written.
   */
  private revisionMove(expected: number, at: string) {
    return {
      TableName: this.table,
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
   * Marks the topic retired, and moves the topics revision on, in one transaction: the mark
   * only if the topic is not retired yet, so that a topic retired again keeps the time it was
   * first retired, and the revision only if it is still the one read before the topic. When
   * the transaction is cancelled (another retire came first, or another write of the topics),
   * it reads both again, up to 3 times in all, and then it is a `conflict`. No feed or item
   * changes: a topic is not in the feed, and its items stay as they are.
   */
  async retireTopic(id: string, at: string): Promise<RetireTopicResult> {
    for (let attempt = 0; attempt < retireTries; attempt++) {
      const revision = await this.topicsRevision();
      const row = await this.read("TOPIC", id);
      if (row === undefined) {
        return "not-found";
      }
      if (row.retired?.BOOL === true) {
        return "retired";
      }
      try {
        await this.client.send(
          new TransactWriteItemsCommand({
            TransactItems: [
              { Update: this.retiredMark("TOPIC", id, at, true) },
              { Put: this.revisionMove(revision, at) },
            ],
          }),
        );
        return "retired";
      } catch (error) {
        if (!lostRace(error)) {
          throw fault(error);
        }
        // The topic or the revision is not as it was read: read them again.
      }
    }
    return "conflict";
  }

  /** The topic record a row holds, or undefined when it is damaged. A damaged one is logged by id. */
  private topicRecordOf(row: Row): TopicRecord | undefined {
    const id = row.sk?.S ?? "";
    try {
      const topic = topicSchema.parse(JSON.parse(row.topic?.S ?? ""));
      if (topic.id !== id) {
        throw new Error("the topic is of another id");
      }
      return { topic, ...timesOf(row) };
    } catch (error) {
      this.log(`a topic is damaged and is left out: ${id}`, error);
      return undefined;
    }
  }

  /**
   * The update that marks a record retired at `at`, only if the record is there; with `once`,
   * only if it is not retired yet, so that a retire that lost a race keeps the first time.
   */
  private retiredMark(pk: string, id: string, at: string, once = false) {
    return {
      TableName: this.table,
      Key: { pk: { S: pk }, sk: { S: id } },
      UpdateExpression: "SET retired = :retired, retiredAt = :at",
      ConditionExpression: once
        ? "attribute_exists(pk) AND attribute_not_exists(retired)"
        : "attribute_exists(pk)",
      ExpressionAttributeValues: {
        ":retired": { BOOL: true },
        ":at": { S: at },
      },
    };
  }

  /** The record a row holds, or undefined when it is damaged. A damaged one is logged by id. */
  private recordOf(row: Row): ItemRecord | undefined {
    const id = row.sk?.S ?? "";
    try {
      const manifest = manifestSchema.parse(JSON.parse(row.manifest?.S ?? ""));
      if (manifest.id !== id) {
        throw new Error("the manifest is of another id");
      }
      return { manifest, ...timesOf(row) };
    } catch (error) {
      this.log(`an item is damaged and is left out: ${id}`, error);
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

/** The reason code of each part of a cancelled transaction, in order; none when it names none. */
function reasonsOf(error: unknown): (string | undefined)[] {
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
function lostRace(error: unknown): boolean {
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

/** The feed's entries without the item's own, and without the warm-up questions that come from it. */
function withoutItem(entries: readonly FeedEntry[], id: string): FeedEntry[] {
  return entries
    .filter((entry) => entry.item !== id)
    .map((entry) => ({
      ...entry,
      warmup: entry.warmup.filter((question) => question.item !== id),
    }));
}

/**
 * When a record went live, and when it was retired or null while it is live. A time that is
 * not a UTC time throws. A record that says it is retired but not when (it was not made
 * here) gets the time it was published, so that it is never shown live.
 */
function timesOf(row: Row): { publishedAt: string; retiredAt: string | null } {
  const publishedAt = utcTimestamp.parse(row.publishedAt?.S);
  const retiredAt = utcTimestamp.safeParse(row.retiredAt?.S);
  return {
    publishedAt,
    retiredAt:
      row.retired?.BOOL === true
        ? retiredAt.success
          ? retiredAt.data
          : publishedAt
        : null,
  };
}

/**
 * The version a row stands at: its own `version`, or else the one in the JSON of `field`
 * (a row that was not made here), or 0 when there is none to read.
 */
function versionOf(row: Row | undefined, field: string): number {
  const own = Number(row?.version?.N);
  if (Number.isInteger(own)) {
    return own;
  }
  try {
    const value = JSON.parse(row?.[field]?.S ?? "") as {
      version?: unknown;
    };
    return typeof value.version === "number" && Number.isInteger(value.version)
      ? value.version
      : 0;
  } catch {
    return 0;
  }
}
