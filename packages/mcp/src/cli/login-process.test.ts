import { spawn } from "node:child_process";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readSession } from "../session";
import { FakeApi } from "../testing/fake-api";

/*
 * `npm run study-login` is `tsx packages/mcp/src/cli/login.ts`. These tests start it that way, as a
 * child process with a pipe for stdin: the passcode goes in through the pipe, and never through
 * the arguments or the environment.
 */

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const tsx = join(repoRoot, "node_modules", ".bin", "tsx");
const script = join(repoRoot, "packages", "mcp", "src", "cli", "login.ts");

let fake: FakeApi;
let dir: string;
beforeEach(async () => {
  fake = await FakeApi.start();
  dir = await mkdtemp(join(tmpdir(), "study-login-proc-"));
});
afterEach(async () => {
  await fake.close();
  await rm(dir, { recursive: true, force: true });
});

function login(args: string[], stdin: string) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>(
    (resolveRun, reject) => {
      const child = spawn(tsx, [script, ...args], {
        cwd: repoRoot,
        env: {
          PATH: process.env.PATH ?? "",
          STUDY_SESSION_FILE: join(dir, "session.json"),
        },
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
      child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
      child.on("error", reject);
      child.on("close", (code) => {
        resolveRun({ code, stdout, stderr });
      });
      child.stdin.end(stdin);
    },
  );
}

describe("study-login as a command", () => {
  it("reads the passcode from a pipe, signs in and saves the session with mode 0600", async () => {
    const result = await login(["--site", fake.url], `${fake.passcode}\n`);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(`signed in to ${fake.url}`);
    expect(result.stdout + result.stderr).not.toContain(fake.passcode);
    expect((await readSession(join(dir, "session.json"))).site).toBe(fake.url);
    expect((await stat(join(dir, "session.json"))).mode & 0o777).toBe(0o600);
  }, 30_000);

  it("exits 1 for a wrong passcode and writes nothing", async () => {
    const result = await login(["--site", fake.url], "not the passcode\n");
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("wrong passcode");
    await expect(stat(join(dir, "session.json"))).rejects.toThrow();
  }, 30_000);

  it("exits 2 with the usage when there is no site", async () => {
    const result = await login([], `${fake.passcode}\n`);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("Usage: npm run study-login");
    expect(fake.requests).toEqual([]);
  }, 30_000);
});
