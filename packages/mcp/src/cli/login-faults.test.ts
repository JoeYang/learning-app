import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { LoginIo } from "./login";
import { FakeApi } from "../testing/fake-api";
import { runLogin } from "../testing/run-login";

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
  describe("when it does not sign in, it writes nothing and says why", () => {
    const sessionBefore = async (): Promise<string | null> =>
      readFile(file, "utf8").catch(() => null);

    it("exits 1 for a wrong passcode, and leaves an old session as it was", async () => {
      await run(["--site", fake.url]);
      const before = await sessionBefore();
      const result = await run([], { passcode: "wrong passcode" });
      expect(result.code).toBe(1);
      expect(result.all).toContain("wrong passcode.");
      expect(await sessionBefore()).toBe(before);
    });

    it("exits 1 for a wrong passcode with no session before: no file, no folder", async () => {
      const result = await run(["--site", fake.url], { passcode: "wrong one" });
      expect(result.code).toBe(1);
      await expect(stat(join(dir, "config"))).rejects.toThrow();
    });

    it("exits 1 for too many wrong tries, and says to wait", async () => {
      for (let i = 0; i < 5; i += 1) {
        await run(["--site", fake.url], { passcode: "wrong" });
      }
      const result = await run(["--site", fake.url]);
      expect(result.code).toBe(1);
      expect(result.all).toContain("too many wrong tries");
      expect(result.all).toContain("15 minutes");
      expect(await sessionBefore()).toBeNull();
    });

    it("exits 1 when the site is down", async () => {
      await fake.stop();
      const result = await run(["--site", fake.url]);
      expect(result.code).toBe(1);
      expect(result.all).toContain("refused the connection");
      expect(await sessionBefore()).toBeNull();
    });

    it("exits 1 when the site never answers", async () => {
      fake.fail("/api/login", "hang");
      const result = await run(["--site", fake.url], { timeoutMs: 150 });
      expect(result.code).toBe(1);
      expect(result.all).toContain("did not answer");
    });

    it.each([
      ["broken JSON", "malformed"],
      ["a page that is not the login", "html"],
      ["a cut connection", "reset"],
    ] as const)("exits 1 for %s", async (_name, reaction) => {
      fake.fail("/api/login", reaction);
      const result = await run(["--site", fake.url]);
      expect(result.code).toBe(1);
      expect(await sessionBefore()).toBeNull();
    });

    it("exits 1 when the site answers 503 (no passcode set yet), with what it said", async () => {
      fake.fail("/api/login", {
        status: 503,
        body: { error: "no passcode has been set" },
      });
      const result = await run(["--site", fake.url]);
      expect(result.code).toBe(1);
      expect(result.all).toContain("503");
      expect(result.all).toContain("no passcode has been set");
    });

    it("exits 1 when the site gives no cookies with a 200", async () => {
      fake.fail("/api/login", { status: 200, body: { ok: true } });
      const result = await run(["--site", fake.url]);
      expect(result.code).toBe(1);
      expect(result.all).toContain("no login cookies");
      expect(await sessionBefore()).toBeNull();
    });

    it("exits 1 when the session cannot be saved", async () => {
      await writeFile(join(dir, "config"), "a file where the folder should be");
      const result = await run(["--site", fake.url]);
      expect(result.code).toBe(1);
      expect(result.all).toContain("could not save");
    });

    it("never repeats the passcode, whatever the answer", async () => {
      const outputs: string[] = [];
      for (const reaction of [
        { status: 400, body: { error: `bad ${fake.passcode}` } },
        { status: 500, body: { error: "x" } },
        "malformed",
      ] as const) {
        fake.heal();
        fake.fail("/api/login", reaction);
        outputs.push((await run(["--site", fake.url])).all);
      }
      for (const output of outputs) {
        expect(output).not.toContain(fake.passcode);
      }
    });
  });
});
