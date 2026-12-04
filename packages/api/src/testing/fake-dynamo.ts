import {
  ConditionalCheckFailedException,
  type UpdateItemCommand,
  type UpdateItemCommandInput,
  type UpdateItemCommandOutput,
} from "@aws-sdk/client-dynamodb";
import { expect } from "vitest";
import type { DynamoClient } from "../dynamo-tries";

const takeExpression = "SET expires = :expires ADD n :one";
const takeCondition = "attribute_not_exists(n) OR n < :cap";
const giveExpression = "SET n = n - :one";
const giveCondition = "n > :zero";

/**
 * A table that does what DynamoDB does with the two update expressions the gate uses,
 * one call at a time. It refuses an expression it does not know, so a change to the
 * adapter's expressions has to change this fake on purpose. For tests only.
 */
export class FakeDynamo implements DynamoClient {
  readonly items = new Map<string, { n: number; expires: number }>();
  readonly calls: UpdateItemCommandInput[] = [];
  failWith: unknown;

  async send(command: UpdateItemCommand): Promise<UpdateItemCommandOutput> {
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    const input = command.input;
    this.calls.push(input);
    if (this.failWith !== undefined) {
      // A fault that is not an Error object is one of the cases under test.
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw this.failWith;
    }
    const key = `${input.Key?.pk?.S ?? ""}|${input.Key?.sk?.S ?? ""}`;
    const values = input.ExpressionAttributeValues ?? {};
    const item = this.items.get(key);
    const refused = new ConditionalCheckFailedException({
      message: "The conditional request failed",
      $metadata: {},
    });
    if (input.UpdateExpression === takeExpression) {
      expect(input.ConditionExpression).toBe(takeCondition);
      if (item !== undefined && item.n >= Number(values[":cap"]?.N)) {
        throw refused;
      }
      this.items.set(key, {
        n: (item?.n ?? 0) + 1,
        expires: Number(values[":expires"]?.N),
      });
    } else if (input.UpdateExpression === giveExpression) {
      expect(input.ConditionExpression).toBe(giveCondition);
      if (item === undefined || item.n <= 0) {
        throw refused;
      }
      this.items.set(key, { ...item, n: item.n - 1 });
    } else {
      throw new Error(`the fake does not know ${input.UpdateExpression ?? ""}`);
    }
    return { $metadata: {} };
  }
}
