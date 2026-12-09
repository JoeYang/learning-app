import { chmod, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { makeContext } from "./context";
import { writeSession } from "./session";
import { answerEvent, idN, minutesPast9 } from "./testing/events";
import type { Reaction } from "./testing/fake-http";
import { quizManifest } from "./testing/items";
import { call, useServer } from "./testing/mcp";
import { sampleTopic } from "./testing/topics";
import { useWorld } from "./testing/world";

/*
 * The failure matrix: each of the tools, called through an MCP client as Claude Code calls
 * them, against each way that the site, the token or the session can fail. Every call must be an
 * error answer whose message names the cause and holds no secret, and nothing may change: not the
 * results file, not the session file, not the live items, the topics or the feed, and nothing is
 * uploaded.
 */

const world = useWorld();
const connect = useServer(world);

const TOKEN_SHAPE = "not-the-owner-token-0000000000000000";
const resultsFile = (): string => world.repo.paths.resultsFile;
const sessionFile = (): string => join(world.repo.root, "session.json");

interface Setup {
  env?: Record<string, string>;
  /** What is in the session file: the good cookies, other cookies, or nothing at all. */
  session?: "good" | "wrong cookies" | "missing" | "damaged" | "loose";
}

/** The tools, each with a call that is good in every way but the fault. */
const TOOLS: [string, Record<string, unknown>][] = [
  ["sync_results", {}],
  ["get_feed", {}],
  [
    "set_feed",
    {
      version: 0,
      entries: [
        { item: "java-observer-1", rank: 1, why: "Start here.", warmup: [] },
      ],
    },
  ],
  ["list_items", {}],
  ["publish_item", { folder: "content/java-observer-2" }],
  ["retire_item", { id: "java-observer-1" }],
  ["list_topics", {}],
  ["publish_topic", { id: "java-patterns" }],
  ["retire_topic", { id: "java-old" }],
];

async function prepare(setup: Setup): Promise<NodeJS.ProcessEnv> {
  const { fake, repo } = world;
  fake.store.items.set("java-observer-1", {
    manifest: quizManifest(),
    publishedAt: minutesPast9(0),
    retiredAt: null,
  });
  await repo.addItem(quizManifest({ id: "java-observer-2" }));
  fake.store.topics.set("java-old", {
    topic: sampleTopic({
      id: "java-old",
      phases: [{ title: "Old", items: ["java-observer-3"] }],
    }),
    publishedAt: minutesPast9(0),
    retiredAt: null,
  });
  await repo.addTopic(
    sampleTopic({ phases: [{ title: "One", items: ["java-observer-1"] }] }),
  );
  await mkdir(join(repo.root, "results"), { recursive: true });
  await writeFile(
    resultsFile(),
    `${JSON.stringify(answerEvent({ id: idN(1), received: minutesPast9(1) }))}\n`,
  );
  const session = {
    site: fake.url,
    cookies: fake.cookies,
    savedAt: "2026-12-04T09:00:00.000Z",
  };
  switch (setup.session ?? "good") {
    case "good":
      await writeSession(sessionFile(), session);
      break;
    case "wrong cookies":
      await writeSession(sessionFile(), {
        ...session,
        cookies: { "CloudFront-Policy": "wrong", "CloudFront-Signature": "x" },
      });
      break;
    case "damaged":
      await writeFile(sessionFile(), "{not json", { mode: 0o600 });
      break;
    case "loose":
      await writeSession(sessionFile(), session);
      await chmod(sessionFile(), 0o644);
      break;
    case "missing":
      break;
  }
  return {
    STUDY_OWNER_TOKEN: fake.token,
    STUDY_SESSION_FILE: sessionFile(),
    ...setup.env,
  };
}

/** Everything that a call could change on disk, as bytes. */
async function disk(): Promise<{
  results: string | null;
  session: string | null;
  files: string[];
}> {
  const read = async (file: string): Promise<string | null> =>
    readFile(file, "utf8").catch(() => null);
  return {
    results: await read(resultsFile()),
    session: await read(sessionFile()),
    files: (await readdir(world.repo.root, { recursive: true })).sort(),
  };
}

interface Fault {
  readonly name: string;
  /** What the message must say. */
  readonly says: string | RegExp;
  readonly setup?: Setup;
  /** Whether a request may reach the site: false when the call must stop before one. */
  readonly sendsRequest: boolean;
  /** Breaks the fake site. */
  readonly breakSite?: () => Promise<void> | void;
}

const everything = /./;
const fail = (reaction: Reaction) => () => {
  world.fake.fail(everything, reaction);
};

const FAULTS: Fault[] = [
  {
    name: "the API is down",
    says: "refused the connection",
    sendsRequest: true,
    breakSite: () => world.fake.stop(),
  },
  {
    name: "the site never answers (a timeout)",
    says: "did not answer",
    sendsRequest: true,
    breakSite: fail("hang"),
  },
  {
    name: "the site answers 503",
    says: "503",
    sendsRequest: true,
    breakSite: fail({
      status: 503,
      body: { error: "the study data cannot be reached just now" },
    }),
  },
  {
    name: "the site answers 429",
    says: "429",
    sendsRequest: true,
    breakSite: fail({ status: 429, body: { error: "too many tries" } }),
  },
  {
    name: "there is no token",
    says: "STUDY_OWNER_TOKEN is not set",
    setup: { env: { STUDY_OWNER_TOKEN: "" } },
    sendsRequest: false,
  },
  {
    name: "the token is wrong (a 401)",
    says: "refused the owner token",
    setup: { env: { STUDY_OWNER_TOKEN: TOKEN_SHAPE } },
    sendsRequest: true,
  },
  {
    name: "there is no session file",
    says: "npm run study-login",
    setup: { session: "missing" },
    sendsRequest: false,
  },
  {
    name: "the session file is damaged",
    says: "damaged",
    setup: { session: "damaged" },
    sendsRequest: false,
  },
  {
    name: "the session file can be read by others",
    says: "chmod 600",
    setup: { session: "loose" },
    sendsRequest: false,
  },
  {
    name: "the gate refuses the cookies (a 403 and the login page)",
    says: "npm run study-login",
    setup: { session: "wrong cookies" },
    sendsRequest: true,
  },
];

describe.each(TOOLS)("%s", (tool, args) => {
  let secrets: string[];
  beforeEach(() => {
    secrets = [
      world.fake.token,
      world.fake.passcode,
      TOKEN_SHAPE,
      ...Object.values(world.fake.cookies),
    ];
  });

  it.each(FAULTS)(
    "when $name: an error that says so, and nothing changes",
    async (fault) => {
      const env = await prepare(fault.setup ?? {});
      await fault.breakSite?.();
      const before = await disk();
      const requests = world.fake.requests.length;
      const client = await connect({
        context: makeContext({
          env,
          repoRoot: world.repo.root,
          timeoutMs: 300,
          log: () => undefined,
        }),
      });
      const result = await call(client, tool, args);

      expect(result.isError).toBe(true);
      const said = fault.says;
      if (typeof said === "string") {
        expect(result.text).toContain(said);
      } else {
        expect(result.text).toMatch(said);
      }
      for (const secret of secrets) {
        expect(result.text).not.toContain(secret);
      }
      expect(await disk()).toEqual(before);
      expect(world.fake.uploads.received).toEqual([]);
      expect(world.fake.store.feed).toEqual({ version: 0, entries: [] });
      expect(
        world.fake.store.items.get("java-observer-1")?.retiredAt,
      ).toBeNull();
      expect(world.fake.store.items.size).toBe(1);
      expect(world.fake.store.pending.size).toBe(0);
      expect([...world.fake.store.topics.keys()]).toEqual(["java-old"]);
      expect(world.fake.store.topics.get("java-old")?.retiredAt).toBeNull();
      if (!fault.sendsRequest) {
        expect(world.fake.requests.length).toBe(requests);
      }
    },
  );
});

describe("the topic tools, with no fault", () => {
  it.each(
    TOOLS.filter(([tool]) => tool.endsWith("_topic") || tool === "list_topics"),
  )(
    "%s works with the same call, so that the matrix shows the fault and not the call",
    async (tool, args) => {
      const env = await prepare({});
      const client = await connect({
        context: makeContext({
          env,
          repoRoot: world.repo.root,
          timeoutMs: 300,
          log: () => undefined,
        }),
      });
      const result = await call(client, tool, args);
      expect(result.isError).toBe(false);
    },
  );
});

describe("the same faults, when a tool is tried again after the fault is gone", () => {
  it("works: no fault leaves the server in a bad state", async () => {
    const env = await prepare({});
    world.fake.fail(everything, "reset", { times: 1 });
    const client = await connect({
      context: makeContext({
        env,
        repoRoot: world.repo.root,
        timeoutMs: 300,
        log: () => undefined,
      }),
    });
    expect((await call(client, "list_items")).isError).toBe(true);
    const again = await call(client, "list_items");
    expect(again.isError).toBe(false);
    expect(again.text).toContain("java-observer-1");
  });
});
