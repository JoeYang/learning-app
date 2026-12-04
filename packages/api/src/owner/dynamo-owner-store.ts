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
  utcTimestamp,
  type FeedEntry,
  type Manifest,
  type StudyEvent,
} from "@joes-learning-app/schema";
import { DynamoStore, conditionFailed, fault, type Row } from "../dynamo-store";
import type {
  EventsPage,
  ItemRecord,
  OwnerFeed,
  OwnerStore,
  PutLiveResult,
  SetFeedResult,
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

/** The part of the owner store that is done: results, the feed and the items. Retiring is next. */
type WithoutRetire = Omit<OwnerStore, "retireItem">;

/**
 * The owner store on the site's one DynamoDB table, over the layout that `DynamoStore`
 * documents (api.md has the whole table). It reads what the phone wrote and writes what
 * the phone reads, and never writes an EVENT, an ID or the `FEED fetched` item.
 *
 * Every read is consistent, so that the owner sees what was just stored. A fault of the
 * table is a StoreError, and a condition that did not hold is a result, never a fault.
 */
export class DynamoOwnerStore implements WithoutRetire {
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
    const items: ItemRecord[] = [];
    let start: Row | undefined;
    do {
      let page: QueryCommandOutput;
      try {
        page = await this.client.send(
          new QueryCommand({
            TableName: this.table,
            KeyConditionExpression: "pk = :pk",
            ExpressionAttributeValues: { ":pk": { S: "ITEM" } },
            ExclusiveStartKey: start,
            ConsistentRead: true,
          }),
        );
      } catch (error) {
        throw fault(error);
      }
      for (const row of page.Items ?? []) {
        const item = this.recordOf(row);
        if (item !== undefined) {
          items.push(item);
        }
      }
      start = page.LastEvaluatedKey;
    } while (start !== undefined);
    return items;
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
  async putLiveItem(manifest: Manifest, at: string): Promise<PutLiveResult> {
    try {
      await this.client.send(
        new PutItemCommand({
          TableName: this.table,
          Item: {
            pk: { S: "ITEM" },
            sk: { S: manifest.id },
            manifest: { S: JSON.stringify(manifest) },
            publishedAt: { S: at },
            version: { N: String(manifest.version) },
          },
          ConditionExpression: "attribute_not_exists(pk) OR version < :version",
          ExpressionAttributeValues: {
            ":version": { N: String(manifest.version) },
          },
        }),
      );
      return { result: "live" };
    } catch (error) {
      if (!conditionFailed(error)) {
        throw fault(error);
      }
    }
    const current = await this.read("ITEM", manifest.id);
    return { result: "conflict", version: versionOf(current) };
  }

  /** The record a row holds, or undefined when it is damaged. A damaged one is logged by id. */
  private recordOf(row: Row): ItemRecord | undefined {
    const id = row.sk?.S ?? "";
    try {
      const manifest = manifestSchema.parse(JSON.parse(row.manifest?.S ?? ""));
      if (manifest.id !== id) {
        throw new Error("the manifest is of another id");
      }
      const publishedAt = utcTimestamp.parse(row.publishedAt?.S);
      // A record that says it is retired but not when (it was not made here): the time it
      // was published stands in, so that the item is never shown live.
      const retiredAt = utcTimestamp.safeParse(row.retiredAt?.S);
      return {
        manifest,
        publishedAt,
        retiredAt:
          row.retired?.BOOL === true
            ? retiredAt.success
              ? retiredAt.data
              : publishedAt
            : null,
      };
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

/**
 * The version an ITEM row stands at: its own `version`, or else the one in its manifest
 * (a row that was not made here), or 0 when there is none to read.
 */
function versionOf(row: Row | undefined): number {
  const own = Number(row?.version?.N);
  if (Number.isInteger(own)) {
    return own;
  }
  try {
    const manifest = JSON.parse(row?.manifest?.S ?? "") as {
      version?: unknown;
    };
    return typeof manifest.version === "number" &&
      Number.isInteger(manifest.version)
      ? manifest.version
      : 0;
  } catch {
    return 0;
  }
}
