import {
  UpdateItemCommand,
  type UpdateItemCommandInput,
  type UpdateItemCommandOutput,
} from "@aws-sdk/client-dynamodb";
import { TriesError, type Tries } from "./types";

/**
 * The part of the DynamoDB client that the tries use. The real `DynamoDBClient` fits
 * it, and so does a fake in a test.
 */
export interface DynamoClient {
  send(command: UpdateItemCommand): Promise<UpdateItemCommandOutput>;
}

/** The table drops a count this long after its window has ended (DynamoDB's TTL). */
const keepAfterWindow = 3600;

/**
 * Counts of wrong tries on the site's one DynamoDB table. Each count is an item with
 * the string keys pk = TRY and sk = <scope>#<window>, holding the number n and the
 * epoch seconds `expires`, which the table's TTL setting uses to drop it later.
 */
export class DynamoTries implements Tries {
  constructor(
    private readonly client: DynamoClient,
    private readonly table: string,
  ) {}

  /** One conditional write: the count goes up only while it is under the cap. */
  async take(key: string, cap: number, until: number): Promise<boolean> {
    return this.update({
      Key: { pk: { S: "TRY" }, sk: { S: key } },
      UpdateExpression: "SET expires = :expires ADD n :one",
      ConditionExpression: "attribute_not_exists(n) OR n < :cap",
      ExpressionAttributeValues: {
        ":one": { N: "1" },
        ":cap": { N: String(cap) },
        ":expires": { N: String(until + keepAfterWindow) },
      },
    });
  }

  /** Takes one off the count, never below 0. A count the table has dropped needs nothing. */
  async give(key: string): Promise<void> {
    await this.update({
      Key: { pk: { S: "TRY" }, sk: { S: key } },
      UpdateExpression: "SET n = n - :one",
      ConditionExpression: "n > :zero",
      ExpressionAttributeValues: {
        ":one": { N: "1" },
        ":zero": { N: "0" },
      },
    });
  }

  /**
   * Sends one update. Answers true when it was made and false when its condition was
   * not met. Any other fault is a TriesError.
   */
  private async update(
    update: Omit<UpdateItemCommandInput, "TableName">,
  ): Promise<boolean> {
    try {
      await this.client.send(
        new UpdateItemCommand({ ...update, TableName: this.table }),
      );
      return true;
    } catch (error) {
      if (
        error instanceof Error &&
        error.name === "ConditionalCheckFailedException"
      ) {
        return false;
      }
      const kind = error instanceof Error ? error.name : "an error";
      throw new TriesError(`the table did not answer: ${kind}`, {
        cause: error,
      });
    }
  }
}
