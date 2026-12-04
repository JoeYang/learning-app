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
import { studyEventSchema, type StudyEvent } from "@joes-learning-app/schema";
import { fault, type Row } from "../dynamo-store";
import type { EventsPage, OwnerStore } from "../store";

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

/**
 * The owner store on the site's one DynamoDB table, over the layout that `DynamoStore`
 * documents (api.md has the whole table). It reads what the phone wrote and writes what
 * the phone reads, and never writes an EVENT, an ID or the `FEED fetched` item.
 *
 * Every read is consistent, so that the owner sees what was just stored. A fault of the
 * table is a StoreError, and a condition that did not hold is a result, never a fault.
 */
export class DynamoOwnerStore implements Pick<OwnerStore, "eventsSince"> {
  constructor(
    private readonly client: OwnerClient,
    private readonly table: string,
    private readonly log: (message: string, error: unknown) => void = (
      message,
      error,
    ) => {
      console.error(message, error);
    },
  ) {}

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
}
