import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeSession } from "../session";
import { answerEvent, idN, minutesPast9 } from "../testing/events";
import { FakeApi } from "../testing/fake-api";

/*
 * The hook is started by Claude Code as a command, so these tests start it that way: tsx on
 * session-start.ts, as a child process. The repo root is the one that the file is in, so what
 * is in this repo's own results/ decides which form of the line comes: the tests check the form,
 * and the in-process tests check the count and the day.
 */

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const tsx = join(repoRoot, "node_modules", ".bin", "tsx");
const script = join(
  repoRoot,
  "packages",
  "mcp",
  "src",
  "cli",
  "session-start.ts",
);

let fake: FakeApi;
let dir: string;
beforeEach(async () => {
  fake = await FakeApi.start();
  dir = await mkdtemp(join(tmpdir(), "study-hook-"));
});
afterEach(async () => {
  await fake.close();
  await rm(dir, { recursive: true, force: true });
});

function hook(env: Record<string, string>) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>(
    (resolveRun, reject) => {
      const child = spawn(tsx, [script], {
        cwd: dir,
        env: { PATH: process.env.PATH ?? "", ...env },
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
      child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
      child.on("error", reject);
      child.on("close", (code) => {
        resolveRun({ code, stdout, stderr });
      });
    },
  );
}

describe("the SessionStart hook as a command", () => {
  it("prints one line with the number of new results, and exits 0", async () => {
    fake.store.events.push(
      answerEvent({ id: idN(1), received: minutesPast9(1) }),
      answerEvent({ id: idN(2), received: minutesPast9(2) }),
    );
    const file = join(dir, "session.json");
    await writeSession(file, {
      site: fake.url,
      cookies: fake.cookies,
      savedAt: "2026-12-04T09:00:00.000Z",
    });
    const result = await hook({
      STUDY_OWNER_TOKEN: fake.token,
      STUDY_SESSION_FILE: file,
    });
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(
      /^\d+ new results (\(none synced yet\)|since [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2})\n$/,
    );
    expect(result.stderr).toBe("");
    expect(fake.requests.every((r) => r.method === "GET")).toBe(true);
  }, 30_000);

  it("prints one line and exits 0 when it cannot find out", async () => {
    const result = await hook({
      STUDY_OWNER_TOKEN: "",
      STUDY_SESSION_FILE: join(dir, "none.json"),
    });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe(
      "study: could not check for new results (STUDY_OWNER_TOKEN is not set)\n",
    );
    expect(fake.requests).toEqual([]);
  }, 30_000);
});
