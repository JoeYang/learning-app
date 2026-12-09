import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { CheckResult } from "@joes-learning-app/kits";
import {
  ownerItemsQuerySchema,
  retireInputSchema,
  setFeedInputSchema,
  slugId,
} from "@joes-learning-app/schema";
import { z } from "zod";
import { retireItem, listItems } from "./item-tools";
import { publishItem } from "./publish";
import { publishTopic } from "./publish-topic";
import { syncResults } from "./results";
import { listTopics, retireTopic } from "./topic-tools";
import { getFeed, runTool, setFeed } from "./tools";
import type { OwnerClient, Paths, ToolOutcome } from "./types";

/** What one tool call works with: the client of the owner routes, and the places on disk. */
export interface ToolContext {
  readonly client: OwnerClient;
  readonly paths: Paths;
}

export interface ServerDeps {
  /**
   * Makes what a call needs. It is called for each tool call, so that a new login or a new token
   * works without a restart. It throws a `StudyError` when the token or the session is missing.
   */
  readonly context: () => Promise<ToolContext>;
  /** The checker of `packages/kits`, which `publish_item` runs first. */
  readonly checkItem: (folder: string) => Promise<CheckResult>;
  /** Where an internal error is logged: stderr, never stdout, which is the protocol. */
  readonly log?: (line: string) => void;
}

const INSTRUCTIONS = [
  "Tools of the study app: you read the person's results, set their feed and publish content.",
  "Start with sync_results (new answers are added to results/events.jsonl), and list_items for what is published.",
  "To change the feed: get_feed, then set_feed with the version that get_feed gave.",
  "To publish: make the item under content/<id> (see docs/content-format.md), then publish_item with that folder. It runs check-item first and uploads nothing if it fails.",
  "list_topics shows the live topics: each puts published items in order, and an item is in one live topic at most. To publish a topic: write content/topics/<id>.json (see docs/content-format.md), then publish_topic with its id.",
].join(" ");

/** The annotations of a tool, with the hints that the protocol names. */
const hints = (
  readOnly: boolean,
  destructive: boolean,
  idempotent: boolean,
) => ({
  readOnlyHint: readOnly,
  destructiveHint: destructive,
  idempotentHint: idempotent,
  openWorldHint: true,
});

function answer(outcome: ToolOutcome): CallToolResult {
  return {
    content: [{ type: "text", text: outcome.text }],
    isError: !outcome.ok,
  };
}

/**
 * The MCP server, with its tools. Each is registered with `registerTool`, with a title, a
 * description, the hints of the protocol and an input schema built from `packages/schema`. A
 * `StudyError` is an `isError` answer with its message; any other error is "internal error".
 */
export function createServer(deps: ServerDeps): McpServer {
  const server = new McpServer(
    { name: "study", version: "0.0.0" },
    { instructions: INSTRUCTIONS },
  );
  const run = (task: (context: ToolContext) => Promise<string>) =>
    runTool(async () => task(await deps.context()), deps.log).then(answer);

  server.registerTool(
    "sync_results",
    {
      title: "Sync results",
      description:
        "Fetch the answers, ratings and progress that the phone sent since the last sync, and append each new event once to results/events.jsonl. Answers a short summary: how many events, the sessions, the dates, the answers with first-try correct, the ratings and the items. Safe to run again: it writes nothing when nothing is new, and nothing at all when a page fails or the file is damaged.",
      annotations: hints(false, false, true),
    },
    () => run(({ client, paths }) => syncResults(client, paths)),
  );

  server.registerTool(
    "get_feed",
    {
      title: "Get the feed",
      description:
        "Read the feed that the phone shows: its version, when a phone last fetched it, each entry with its reason and warm-up questions, and the JSON that set_feed takes.",
      annotations: hints(true, false, true),
    },
    () => run(({ client }) => getFeed(client)),
  );

  server.registerTool(
    "set_feed",
    {
      title: "Set the feed",
      description:
        "Replace the feed. Pass the version that get_feed gave and the whole new list of entries ({item, rank, why, warmup: [{item, q}]}). Every item must be live, and each warm-up question must be a question of its item. An old version is refused: call get_feed again.",
      inputSchema: setFeedInputSchema.shape,
      annotations: hints(false, true, false),
    },
    (args) => run(({ client }) => setFeed(client, args)),
  );

  server.registerTool(
    "list_items",
    {
      title: "List items",
      description:
        "List every published item, retired ones too, with its kind, track, version, times, its resets (how many, and the latest) and its scores since the latest reset (answers, correct, first-try correct, sessions, done, last rating). Pass a track to keep the items of that track.",
      inputSchema: ownerItemsQuerySchema.shape,
      annotations: hints(true, false, true),
    },
    (args) => run(({ client }) => listItems(client, args)),
  );

  server.registerTool(
    "publish_item",
    {
      title: "Publish an item",
      description:
        "Publish an item folder, such as content/java-observer-1. It runs check-item first and, when that fails, answers the problems and uploads nothing. Then it posts the manifest, uploads the entry file and confirms, which makes the version live. The version in manifest.json must be above the live one.",
      inputSchema: {
        folder: z
          .string()
          .min(1)
          .max(200)
          .describe(
            "A folder directly inside content/, such as content/java-observer-1",
          ),
      },
      annotations: hints(false, false, false),
    },
    ({ folder }) =>
      run(({ client, paths }) =>
        publishItem({ client, paths, checkItem: deps.checkItem }, folder),
      ),
  );

  server.registerTool(
    "retire_item",
    {
      title: "Retire an item",
      description:
        "Hide an item from the index and from the feed. Its results are kept. A later, higher version of it makes it live again. An item that a live topic lists is not retired: publish the topic without it, or retire the topic, first.",
      inputSchema: retireInputSchema.shape,
      annotations: hints(false, true, true),
    },
    ({ id }) => run(({ client }) => retireItem(client, id)),
  );

  server.registerTool(
    "list_topics",
    {
      title: "List topics",
      description:
        "List every live topic, as the app gets it: its id, version, screen (phone or desktop), title, when it was published, and each phase with its item ids in order. A retired topic is not listed.",
      annotations: hints(true, false, true),
    },
    () => run(({ client }) => listTopics(client)),
  );

  server.registerTool(
    "publish_topic",
    {
      title: "Publish a topic",
      description:
        "Publish the topic in content/topics/<id>.json. It checks the file against the topic schema first and sends nothing when it fails. Every item the topic lists must be live and in no other live topic, and the version in the file must be above the stored one. The topic is live as soon as this answers.",
      inputSchema: {
        id: slugId.describe(
          "The topic's id: the name of its file in content/topics/, without .json",
        ),
      },
      annotations: hints(false, false, false),
    },
    ({ id }) => run(({ client, paths }) => publishTopic({ client, paths }, id)),
  );

  server.registerTool(
    "retire_topic",
    {
      title: "Retire a topic",
      description:
        "Take a topic out of the app's list. Its items are kept, and are free to be in another topic. A later, higher version of it makes it live again.",
      inputSchema: retireInputSchema.shape,
      annotations: hints(false, true, true),
    },
    ({ id }) => run(({ client }) => retireTopic(client, id)),
  );

  return server;
}
