import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { SSMClient } from "@aws-sdk/client-ssm";
import { DynamoTries, type DynamoClient } from "./dynamo-tries";
import { reply, respond, say } from "./respond";
import { settingsReader, type SsmClient } from "./settings";
import type { LambdaUrlResponse, Routes, Settings, Tries } from "./types";

/** The two AWS clients the gate uses. */
export interface Clients {
  readonly dynamo: DynamoClient;
  readonly ssm: SsmClient;
}

export interface HandlerOptions {
  /** The environment to read TABLE and PARAMETER_PREFIX from. Default: process.env. */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  /** Makes the clients. It is called once. Default: the AWS SDK's clients. */
  readonly clients?: (() => Clients) | undefined;
  /** What answers every address except /api/login. Without it, they are 404. */
  readonly routes?: Routes | undefined;
  readonly now?: (() => Date) | undefined;
  readonly log?: ((message: string, error: unknown) => void) | undefined;
}

/** The SDK's clients take their region and keys from the Lambda's environment. */
function awsClients(): Clients {
  return { dynamo: new DynamoDBClient({}), ssm: new SSMClient({}) };
}

interface Ready {
  readonly tries: Tries;
  readonly settings: () => Promise<Settings>;
}

/**
 * The Lambda's entry point, made from its parts so that a test can give it fakes.
 *
 * It needs two environment variables: TABLE, the name of the DynamoDB table, and
 * PARAMETER_PREFIX, the Parameter Store path that holds the three parameters. The
 * clients are made on the first request and kept. When a variable is missing, or the
 * settings cannot be read, every request is a 503 that says only that the site is not
 * ready; the next request tries again.
 */
export function createHandler(
  options: HandlerOptions = {},
): (event: unknown) => Promise<LambdaUrlResponse> {
  const log =
    options.log ??
    ((message: string, error: unknown) => {
      console.error(message, error);
    });
  let ready: Ready | undefined;

  function build(): Ready {
    const env = options.env ?? process.env;
    const table = env.TABLE;
    const prefix = env.PARAMETER_PREFIX;
    if (table === undefined || table === "") {
      throw new Error("the environment variable TABLE is not set");
    }
    if (prefix === undefined || prefix === "") {
      throw new Error("the environment variable PARAMETER_PREFIX is not set");
    }
    const { dynamo, ssm } = (options.clients ?? awsClients)();
    const clock = options.now;
    return {
      tries: new DynamoTries(dynamo, table),
      settings: settingsReader(
        ssm,
        prefix,
        clock === undefined ? Date.now : () => clock().getTime(),
      ),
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
      routes: options.routes,
      now: options.now,
      log: options.log,
    });
  };
}

/** The Lambda's handler: set it as `lambda.handler` when the function is made. */
export const handler = createHandler();
