import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeSession } from "./session";
import { FakeApi } from "./testing/fake-api";

/*
 * These tests start `main.ts` as Claude Code does: a child process, tsx, and the protocol over
 * stdio. They only read (list_items, get_feed), because the server writes `results/` in the
 * repo that it is in.
 */

const repoRoot = resolve(import.meta.dirname, "..", "..", "..");
const tsx = join(repoRoot, "node_modules", ".bin", "tsx");
const main = join(repoRoot, "packages", "mcp", "src", "main.ts");

const TOOLS = [
  "get_feed",
  "list_items",
  "list_topics",
  "publish_item",
  "publish_topic",
  "retire_item",
  "retire_topic",
  "set_feed",
  "sync_results",
];

let dir: string;
let fake: FakeApi;
const open: Client[] = [];
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "study-stdio-"));
  fake = await FakeApi.start();
});
afterEach(async () => {
  await Promise.all(open.splice(0).map((client) => client.close()));
  await fake.close();
  await rm(dir, { recursive: true, force: true });
});

/** Starts the server as a child process, with this environment, and joins a client to it. */
async function start(env: Record<string, string>) {
  const transport = new StdioClientTransport({
    command: tsx,
    args: [main],
    cwd: repoRoot,
    env,
    stderr: "pipe",
  });
  const errors: unknown[] = [];
  const client = new Client({ name: "test", version: "0.0.0" });
  client.onerror = (error) => {
    errors.push(error);
  };
  const stderr: string[] = [];
  await client.connect(transport);
  transport.stderr?.on("data", (chunk: Buffer) => {
    stderr.push(chunk.toString());
  });
  open.push(client);
  return { client, errors, stderr };
}

async function text(client: Client, name: string) {
  const result = await client.callTool({ name, arguments: {} });
  const [block] = result.content as { text?: string }[];
  return { text: block?.text ?? "", isError: result.isError === true };
}

describe("main.ts over stdio", () => {
  it("starts with no token and no session, and lists the tools", async () => {
    const { client, errors } = await start({
      STUDY_OWNER_TOKEN: "",
      STUDY_SESSION_FILE: join(dir, "none", "session.json"),
    });
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(TOOLS);
    expect(errors).toEqual([]);
  }, 30_000);

  it("answers the token error when a tool is called with no token", async () => {
    const { client } = await start({
      STUDY_OWNER_TOKEN: "",
      STUDY_SESSION_FILE: join(dir, "none", "session.json"),
    });
    const result = await text(client, "get_feed");
    expect(result.isError).toBe(true);
    expect(result.text).toContain("STUDY_OWNER_TOKEN is not set");
  }, 30_000);

  it("answers the login error when there is a token and no session", async () => {
    const { client } = await start({
      STUDY_OWNER_TOKEN: fake.token,
      STUDY_SESSION_FILE: join(dir, "none", "session.json"),
    });
    const result = await text(client, "list_items");
    expect(result.isError).toBe(true);
    expect(result.text).toContain("npm run study-login");
    expect(result.text).not.toContain(fake.token);
  }, 30_000);

  it("reads the session on each call, so that a login after the start works", async () => {
    const file = join(dir, "session.json");
    const { client } = await start({
      STUDY_OWNER_TOKEN: fake.token,
      STUDY_SESSION_FILE: file,
    });
    expect((await text(client, "list_items")).isError).toBe(true);
    await writeSession(file, {
      site: fake.url,
      cookies: fake.cookies,
      savedAt: "2026-12-04T09:00:00.000Z",
    });
    const result = await text(client, "list_items");
    expect(result).toEqual({
      text: "No items are published yet.",
      isError: false,
    });
  }, 30_000);

  it("saves the cookies that the site renews, with mode 0600, and writes nothing to stdout but the protocol", async () => {
    const file = join(dir, "session.json");
    await writeSession(file, {
      site: fake.url,
      cookies: fake.cookies,
      savedAt: "2026-12-04T09:00:00.000Z",
    });
    fake.renewCookies = true;
    const { client, errors, stderr } = await start({
      STUDY_OWNER_TOKEN: fake.token,
      STUDY_SESSION_FILE: file,
    });
    expect((await text(client, "get_feed")).isError).toBe(false);
    const saved = JSON.parse(await readFile(file, "utf8")) as {
      cookies: Record<string, string>;
    };
    expect(saved.cookies["CloudFront-Policy"]).not.toBe(
      fake.cookies["CloudFront-Policy"],
    );
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect(errors).toEqual([]);
    expect(stderr.join("")).not.toContain(fake.token);
  }, 30_000);
});
