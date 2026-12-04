import { chmod, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeSession } from "../session";
import { FakeApi } from "../testing/fake-api";
import { runLogin } from "../testing/run-login";
import type { LoginIo } from "./login";

let fake: FakeApi;
let dir: string;
let file: string;
beforeEach(async () => {
  fake = await FakeApi.start();
  dir = await mkdtemp(join(tmpdir(), "study-login-"));
  file = join(dir, "config", "joes-learning-app", "session.json");
});
afterEach(async () => {
  await fake.close();
  await rm(dir, { recursive: true, force: true });
});

const run = (
  argv: string[],
  options: Partial<LoginIo> & { passcode?: string } = {},
) => runLogin({ passcode: fake.passcode, file }, argv, options);

describe("study-login", () => {
  describe("a usage error exits 2, sends nothing and writes nothing", () => {
    it.each([
      ["no --site and no saved session", []],
      ["a site that is plain http", ["--site", "http://example.com"]],
      ["a site with a path", ["--site", "https://example.com/app"]],
      ["a site that is not a URL", ["--site", "not a url"]],
      ["a site with a password", ["--site", "https://u:p@example.com"]],
      ["an option that is not known", ["--site", "https://example.com", "--x"]],
      ["the passcode as an option", ["--passcode", "secret1"]],
      ["a positional argument", ["https://example.com"]],
      ["--site with no value", ["--site"]],
    ])("for %s", async (_name, argv) => {
      const result = await run(argv);
      expect(result.code).toBe(2);
      expect(result.err.join("\n")).toContain("Usage");
      expect(fake.requests).toEqual([]);
      await expect(stat(join(dir, "config"))).rejects.toThrow();
      expect(result.all).not.toContain("secret1");
    });

    it("for a passcode that is empty, or too long, or cannot be read", async () => {
      expect((await run(["--site", fake.url], { passcode: "" })).code).toBe(2);
      expect(
        (await run(["--site", fake.url], { passcode: "x".repeat(201) })).code,
      ).toBe(2);
      const unreadable = await run(["--site", fake.url], {
        readPasscode: () => Promise.reject(new Error("cancelled")),
      });
      expect(unreadable.code).toBe(2);
      expect(unreadable.all).toContain("cancelled");
      expect(fake.requests).toEqual([]);
    });

    it("does not take the passcode from the environment", async () => {
      const result = await run(["--site", fake.url], {
        passcode: "",
        env: { STUDY_SESSION_FILE: file, STUDY_PASSCODE: fake.passcode },
      });
      expect(result.code).toBe(2);
      expect(fake.requests).toEqual([]);
    });

    it("says what a saved session that others can read means: give --site", async () => {
      await writeSession(file, {
        site: fake.url,
        cookies: {},
        savedAt: "2026-01-01T00:00:00.000Z",
      });
      await chmod(file, 0o644);
      const result = await run([]);
      expect(result.code).toBe(2);
      expect(result.all).toContain("--site");
      expect(fake.requests).toEqual([]);
    });
  });
});
