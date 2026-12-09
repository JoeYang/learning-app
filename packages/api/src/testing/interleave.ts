import { TransactWriteItemsCommand } from "@aws-sdk/client-dynamodb";
import type { StoreClient } from "../dynamo-store";
import { DynamoOwnerStore } from "../owner/dynamo-owner-store";
import type { FakeDynamo } from "./fake-dynamo";
import { sampleTopic } from "./sample";

/**
 * A client of the fake table for a store under test, that lets another writer in between: just
 * before each of the first `times` transactions the store sends, `between` runs to the end on
 * the same table. So the other write lands after the store's reads and before its write, as a
 * request on another Lambda can. For tests only.
 */
export function writeBetween(
  fake: FakeDynamo,
  between: () => Promise<unknown>,
  times = Number.POSITIVE_INFINITY,
): StoreClient {
  let left = times;
  const send = async (command: unknown): Promise<unknown> => {
    if (command instanceof TransactWriteItemsCommand && left > 0) {
      left -= 1;
      await between();
    }
    return (fake.send as (command: unknown) => Promise<unknown>)(command);
  };
  return { send: send as StoreClient["send"] };
}

/**
 * Another topic write: each call publishes a new topic (`other-1`, `other-2`, ...) through the
 * owner store, at the topics revision it reads, so that the revision moves on by one.
 */
export function anotherTopicWrite(
  fake: FakeDynamo,
  table: string,
  at: string,
): () => Promise<unknown> {
  const owner = new DynamoOwnerStore(fake, table, () => undefined);
  let n = 0;
  return async () => {
    n += 1;
    const id = `other-${String(n)}`;
    const topic = sampleTopic({
      id,
      phases: [{ title: "Other", items: [`${id}-item`] }],
    });
    const result = await owner.putLiveTopic(
      topic,
      at,
      await owner.topicsRevision(),
    );
    if (result.result !== "live") {
      throw new Error(`the other topic write did not land: ${result.result}`);
    }
  };
}
