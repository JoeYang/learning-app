import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { PollyClient as AwsPollyClient } from "@aws-sdk/client-polly";
import { S3Client } from "@aws-sdk/client-s3";
import { SSMClient } from "@aws-sdk/client-ssm";
import { DynamoStore, type StoreClient } from "./dynamo-store";
import { DynamoTries, type DynamoClient } from "./dynamo-tries";
import { DynamoOwnerStore, type OwnerClient } from "./owner/dynamo-owner-store";
import { PollySpeech, type PollyClient } from "./owner/polly";
import { PUBLISH_BODY_MAX, PUBLISH_PATH } from "./owner/publish";
import { createOwnerRoutes } from "./owner/router";
import { PUBLISH_TOPIC_BODY_MAX, PUBLISH_TOPIC_PATH } from "./owner/topics";
import {
  S3Uploads,
  presignWith,
  type ObjectsClient,
  type PresignPost,
} from "./owner/s3-uploads";
import { reply, respond, say } from "./respond";
import { createRoutes } from "./routes";
import { settingsReader, type SsmClient } from "./settings";
import type { LambdaUrlResponse, Routes, Settings, Tries } from "./types";

/**
 * The AWS clients the Lambda uses. The one DynamoDB client serves the gate, the study
 * store and the owner store; the S3 client reads and writes the files of an item, and
 * `presign` signs an upload form with the same keys; Polly speaks.
 */
export interface Clients {
  readonly dynamo: DynamoClient & StoreClient & OwnerClient;
  readonly ssm: SsmClient;
  readonly s3: ObjectsClient;
  readonly presign: PresignPost;
  readonly polly: PollyClient;
}

export interface HandlerOptions {
  /** The environment to read TABLE, BUCKET and PARAMETER_PREFIX from. Default: process.env. */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  /** Makes the clients. It is called once. Default: the AWS SDK's clients. */
  readonly clients?: (() => Clients) | undefined;
  /** What answers every address except /api/login. Default: the study routes and the owner routes. */
  readonly routes?: Routes | undefined;
  readonly now?: (() => Date) | undefined;
  readonly log?: ((message: string, error: unknown) => void) | undefined;
}

/** The SDK's clients take their region and keys from the Lambda's environment. */
function awsClients(): Clients {
  const s3 = new S3Client({});
  return {
    dynamo: new DynamoDBClient({}),
    ssm: new SSMClient({}),
    s3,
    presign: presignWith(s3),
    polly: new AwsPollyClient({}),
  };
}

interface Ready {
  readonly tries: Tries;
  readonly routes: Routes;
  readonly settings: () => Promise<Settings>;
}

/**
 * The Lambda's entry point, made from its parts so that a test can give it fakes.
 *
 * It needs three environment variables: TABLE, the name of the DynamoDB table, BUCKET,
 * the name of the S3 bucket whose `items/` the owner publishes to, and PARAMETER_PREFIX,
 * the Parameter Store path that holds the parameters. The clients are made on the first
 * request and kept. When a variable is missing, or the settings cannot be read, every
 * request is a 503 that says only that the site is not ready; the next request tries again.
 *
 * Every address but /api/login goes to the study routes (events, items, topics, progress), which keep
 * their data on the same table, and every address under /api/owner/ to the owner routes,
 * which check the owner token first, unless `routes` is given.
 */
export function createHandler(
  options: HandlerOptions = {},
): (event: unknown) => Promise<LambdaUrlResponse> {
  const log =
    options.log ??
    ((message: string, error: unknown) => {
      // A refusal of the owner token is a line with no fault to show.
      if (error === undefined) {
        console.error(message);
      } else {
        console.error(message, error);
      }
    });
  let ready: Ready | undefined;

  function build(): Ready {
    const env = options.env ?? process.env;
    const table = env.TABLE;
    const bucket = env.BUCKET;
    const prefix = env.PARAMETER_PREFIX;
    if (table === undefined || table === "") {
      throw new Error("the environment variable TABLE is not set");
    }
    if (bucket === undefined || bucket === "") {
      throw new Error("the environment variable BUCKET is not set");
    }
    if (prefix === undefined || prefix === "") {
      throw new Error("the environment variable PARAMETER_PREFIX is not set");
    }
    const { dynamo, ssm, s3, presign, polly } = (
      options.clients ?? awsClients
    )();
    const clock = options.now;
    const settings = settingsReader(
      ssm,
      prefix,
      clock === undefined ? Date.now : () => clock().getTime(),
      log,
    );
    const tries = new DynamoTries(dynamo, table);
    const now = clock ?? (() => new Date());
    const owner = createOwnerRoutes({
      store: new DynamoOwnerStore(dynamo, table, log),
      uploads: new S3Uploads(s3, presign, bucket, log),
      speech: new PollySpeech(polly),
      settings,
      tries,
      now,
      log,
    });
    return {
      tries,
      routes: createRoutes({
        store: new DynamoStore(dynamo, table, log),
        now: options.now,
        log,
        owner,
      }),
      settings,
    };
  }

  return async (event) => {
    let world: Ready;
    let settings: Settings;
    try {
      world = ready ??= build();
      settings = await world.settings();
    } catch (error) {
      log("the settings could not be read", error);
      return reply(say(503, "the site is not ready; try again in a moment"));
    }
    return respond(event, {
      settings,
      tries: world.tries,
      routes: options.routes ?? world.routes,
      // The publish routes take a manifest or a topic that may be over 64 KiB; every other
      // POST keeps that cap.
      bodyCaps: {
        [PUBLISH_PATH]: PUBLISH_BODY_MAX,
        [PUBLISH_TOPIC_PATH]: PUBLISH_TOPIC_BODY_MAX,
      },
      now: options.now,
      log: options.log,
    });
  };
}

/** The Lambda's handler: set it as `lambda.handler` when the function is made. */
export const handler = createHandler();
