import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import * as fsp from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { awsThatStores, everythingShown, failingWrite } from "../testing/aws";
import { failed, fakeReport, fakeRunner } from "../testing/fakes";
import { CommandFailed, DeployError, type Runner } from "./run";
import {
  newOwnerToken,
  ownerTokenFile,
  parameters,
  type Files,
} from "./secrets";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "owner-token-test-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const env = { AWS_ACCESS_KEY_ID: "ASIATESTONLY", PATH: "/usr/bin" };
const deployDir = () => join(dir, ".deploy");
const tokenPath = () => join(deployDir(), ownerTokenFile);
const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");

const options = (
  run: Runner,
  extra: Partial<Parameters<typeof newOwnerToken>[0]> = {},
) => ({
  run,
  env,
  dir: deployDir(),
  report: fakeReport(),
  dryRun: false,
  ...extra,
});

/** The token that a run wrote: its one line, without the line end. */
const tokenWritten = () => readFileSync(tokenPath(), "utf8").replace(/\n$/, "");

describe("the owner token's parameter", () => {
  it("is the one that packages/api reads, beside the passcode's, under the prefix infra/main.tf sets", () => {
    expect(parameters.ownerTokenHash).toBe("/learning-app/owner-token-hash");
    const reader = readFileSync(
      new URL("../../../packages/api/src/settings.ts", import.meta.url),
      "utf8",
    );
    expect(reader).toContain("/owner-token-hash`");
    expect(ownerTokenFile).toBe("owner-token");
  });
});

describe("newOwnerToken", () => {
  it("stores the SHA-256 of the token, in hex, as a SecureString, by file://, over the old one", async () => {
    const { run, puts } = awsThatStores();
    await newOwnerToken(options(run));
    expect(puts).toHaveLength(1);
    const [put] = puts;
    expect(put?.name).toBe("/learning-app/owner-token-hash");
    expect(put?.type).toBe("SecureString");
    expect(put?.overwrite).toBe(true);
    expect(put?.mode).toBe(0o600);
    expect(put?.value).toBe(sha256(tokenWritten()));
    expect(put?.value).toMatch(/^[0-9a-f]{64}$/);
  });

  it("writes the token to .deploy/owner-token, for the owner only, as one line of 32 random bytes in base64url", async () => {
    const { run } = awsThatStores();
    const path = await newOwnerToken(options(run));
    expect(path).toBe(tokenPath());
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(statSync(deployDir()).mode & 0o777).toBe(0o700);
    const text = readFileSync(path, "utf8");
    expect(text).toMatch(/^[A-Za-z0-9_-]{43}\n$/);
    expect(Buffer.from(text.trim(), "base64url")).toHaveLength(32);
  });

  it("makes a new token each time, and a replace puts the new hash over the old and the new token over the old", async () => {
    const first = awsThatStores();
    await newOwnerToken(options(first.run));
    const oldToken = tokenWritten();
    const second = awsThatStores();
    await newOwnerToken(options(second.run));
    const newToken = tokenWritten();
    expect(newToken).not.toBe(oldToken);
    expect(second.puts[0]?.overwrite).toBe(true);
    expect(second.puts[0]?.value).toBe(sha256(newToken));
    expect(second.puts[0]?.value).not.toBe(first.puts[0]?.value);
  });

  it("puts no token and no hash on any command line, and prints neither", async () => {
    const { run, calls } = awsThatStores();
    const report = fakeReport();
    await newOwnerToken(options(run, { report }));
    const token = tokenWritten();
    const shown = everythingShown(calls, report);
    expect(shown).not.toContain(token);
    expect(shown).not.toContain(sha256(token));
    expect(calls.every((call) => call.args.includes("--value"))).toBe(true);
    for (const call of calls) {
      const value = call.args[call.args.indexOf("--value") + 1] ?? "";
      expect(value).toMatch(/^file:\/\//);
    }
  });

  it("prints the path of the file that holds the token", async () => {
    const { run, calls } = awsThatStores();
    const report = fakeReport();
    await newOwnerToken(options(run, { report }));
    expect(everythingShown(calls, report)).toContain(tokenPath());
  });

  it("leaves only the token file in .deploy/: its temporary files are gone", async () => {
    const { run, puts } = awsThatStores();
    await newOwnerToken(options(run));
    expect(readdirSync(deployDir())).toEqual([ownerTokenFile]);
    expect(existsSync(puts[0]?.path ?? "")).toBe(false);
  });

  it("writes the file before it stores the hash, and moves it into place only after", async () => {
    const seen: string[] = [];
    const { run } = awsThatStores(() => {
      seen.push(...readdirSync(deployDir()).sort());
      return undefined;
    });
    await newOwnerToken(options(run));
    // While aws runs there is the new token in a temporary file, and the hash's own.
    expect(seen).toEqual(["owner-token-hash.tmp", "owner-token.new"]);
  });

  it("keeps the old token file, and removes its own files, after a failed aws call", async () => {
    mkdirSync(deployDir(), { recursive: true });
    writeFileSync(tokenPath(), "the-old-token\n", { mode: 0o600 });
    const { run, puts } = awsThatStores(() =>
      failed("An error occurred (AccessDeniedException)"),
    );
    const report = fakeReport();
    const failure = await newOwnerToken(options(run, { report })).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("owner token");
    const message = (failure as DeployError).message;
    expect(message).toContain("AccessDeniedException");
    expect(message).toContain("old token still works");
    expect(readFileSync(tokenPath(), "utf8")).toBe("the-old-token\n");
    expect(readdirSync(deployDir())).toEqual([ownerTokenFile]);
    expect(existsSync(puts[0]?.path ?? "")).toBe(false);
    expect(message).not.toContain(puts[0]?.value ?? "no hash");
  });

  it("makes no token file at all when the first aws call fails", async () => {
    const { run } = awsThatStores(() =>
      failed("An error occurred (Throttling)"),
    );
    await expect(newOwnerToken(options(run))).rejects.toThrow(/owner token: /);
    expect(readdirSync(deployDir())).toEqual([]);
  });

  it("removes its files after a write that fails half-way, and calls aws no more", async () => {
    const { run, calls } = awsThatStores();
    const failure = await newOwnerToken(
      options(run, { files: failingWrite }),
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).message).toContain("ENOSPC");
    expect(calls).toEqual([]);
    expect(readdirSync(deployDir())).toEqual([]);
  });

  it("keeps the new token's file, and says where it is, when it cannot be moved into place after the hash is stored", async () => {
    const files: Files = {
      mkdir: fsp.mkdir,
      readFile: fsp.readFile,
      rm: fsp.rm,
      stat: fsp.stat,
      writeFile: fsp.writeFile,
      rename: () => Promise.reject(new Error("EACCES: permission denied")),
    };
    const { run, puts } = awsThatStores();
    const failure = await newOwnerToken(options(run, { files })).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    const message = (failure as DeployError).message;
    expect(message).toContain("EACCES");
    expect(message).toContain(`${tokenPath()}.new`);
    // The hash is stored, so the only copy of the token that works is the one kept.
    const kept = readFileSync(`${tokenPath()}.new`, "utf8").trim();
    expect(sha256(kept)).toBe(puts[0]?.value);
    expect(message).not.toContain(kept);
    expect(existsSync(tokenPath())).toBe(false);
  });

  it("stops, with the step named and nothing left, when aws is not installed", async () => {
    const { run } = fakeRunner(
      () => new CommandFailed("aws", [], {}, 'the program "aws" was not found'),
    );
    await expect(newOwnerToken(options(run))).rejects.toThrow(
      /owner token: .*not found/,
    );
    expect(readdirSync(deployDir())).toEqual([]);
  });

  it("replaces a token file that has another mode", async () => {
    mkdirSync(deployDir(), { recursive: true });
    writeFileSync(tokenPath(), "old\n", { mode: 0o644 });
    const { run } = awsThatStores();
    await newOwnerToken(options(run));
    expect(statSync(tokenPath()).mode & 0o777).toBe(0o600);
    expect(tokenWritten()).not.toBe("old");
  });

  it("cleans a temporary file that an earlier run left behind", async () => {
    mkdirSync(deployDir(), { recursive: true });
    writeFileSync(`${tokenPath()}.new`, "left-over\n");
    const { run } = awsThatStores();
    await newOwnerToken(options(run));
    expect(readdirSync(deployDir())).toEqual([ownerTokenFile]);
  });

  describe("in a dry run", () => {
    it("runs nothing and writes nothing, and shows the command with … for the value", async () => {
      const { run, calls } = awsThatStores();
      const report = fakeReport();
      const path = await newOwnerToken(options(run, { report, dryRun: true }));
      expect(path).toBe(tokenPath());
      expect(calls).toEqual([]);
      expect(existsSync(deployDir())).toBe(false);
      const said = report.said.join("\n");
      expect(said).toContain(
        "would run: aws ssm put-parameter --name /learning-app/owner-token-hash --type SecureString --overwrite --value …",
      );
      expect(said).toContain(tokenPath());
      expect(said).not.toMatch(/[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/);
    });

    it("leaves an existing token file as it is", async () => {
      mkdirSync(deployDir(), { recursive: true });
      writeFileSync(tokenPath(), "mine\n", { mode: 0o600 });
      const { run } = awsThatStores();
      await newOwnerToken(options(run, { dryRun: true }));
      expect(readFileSync(tokenPath(), "utf8")).toBe("mine\n");
      expect(readdirSync(deployDir())).toEqual([ownerTokenFile]);
    });
  });
});
