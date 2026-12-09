import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { checkItem } from "../check/check-item";
import type { CheckResult } from "../check/types";
import { main, USAGE } from "./check-item";

const run = promisify(execFile);
/** Starting a process and Chromium takes a moment. */
const TIMEOUT = 60_000;

const question = {
  id: "obs-3",
  prompt: "Who is told when the subject changes?",
  options: ["The observers", "The subject"],
  answer: 0,
  why: "The subject notifies every observer it holds.",
};
const quiz = {
  id: "try-quiz",
  version: 1,
  title: "A try quiz",
  track: "Tests",
  minutes: 5,
  kind: "quiz",
  questions: [question],
};

const folders: string[] = [];
afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((f) => rm(f, { recursive: true, force: true })),
  );
});

async function folderWith(manifest: unknown): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "check-item-cli-"));
  folders.push(folder);
  await writeFile(join(folder, "manifest.json"), JSON.stringify(manifest));
  return folder;
}

/** Runs `main` and collects what it printed. */
async function cli(
  argv: string[],
  check?: (folder: string) => Promise<CheckResult>,
) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(
    argv,
    {
      out: (line) => out.push(line),
      err: (line) => err.push(line),
    },
    check,
  );
  return { code, out, err };
}

describe("check-item main", () => {
  it("exits 0 and prints one line when the item passes", async () => {
    const folder = await folderWith(quiz);
    expect(await cli([folder])).toEqual({
      code: 0,
      out: [`check-item: ${folder}: passed`],
      err: [],
    });
  });

  it("exits 1 and prints one FAIL line for each problem", async () => {
    const folder = await folderWith({
      ...quiz,
      questions: [
        { ...question, why: " " },
        { ...question, id: "obs-4", why: undefined },
      ],
    });
    const { code, out, err } = await cli([folder]);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatch(
      /^FAIL questions: manifest\.json: question 1 \("obs-3"\) has a blank why/,
    );
    expect(out[1]).toMatch(
      /^FAIL questions: manifest\.json: question 2 \("obs-4"\) has no why/,
    );
  });

  it("exits 1 for a folder that does not exist, and says so", async () => {
    const { code, out } = await cli([join(tmpdir(), "no-such-item-folder")]);
    expect(code).toBe(1);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^FAIL folder: .* does not exist\. /);
  });

  it("exits 1 and names the limit for an item that is too long for its topic", async () => {
    const root = await mkdtemp(join(tmpdir(), "check-item-cli-"));
    folders.push(root);
    await mkdir(join(root, "topics"));
    await writeFile(
      join(root, "topics", "t.json"),
      JSON.stringify({
        id: "t",
        version: 1,
        title: "A topic",
        summary: "A topic for a test.",
        screen: "phone",
        phases: [{ title: "Only phase", items: [quiz.id] }],
      }),
    );
    const folder = join(root, quiz.id);
    await mkdir(folder);
    await writeFile(
      join(folder, "manifest.json"),
      JSON.stringify({ ...quiz, minutes: 11 }),
    );
    const { code, out } = await cli([folder]);
    expect(code).toBe(1);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(
      /^FAIL screen: the item takes 11 minutes, but the topic t \(.*t\.json\) is for a phone, and an item in it takes at most 10 minutes\./,
    );
    await writeFile(
      join(folder, "manifest.json"),
      JSON.stringify({ ...quiz, minutes: 10 }),
    );
    expect(await cli([folder])).toEqual({
      code: 0,
      out: [`check-item: ${folder}: passed`],
      err: [],
    });
  });

  it("keeps one line for each problem, whatever the message holds", async () => {
    const { out } = await cli(["x"], () =>
      Promise.resolve({
        ok: false,
        problems: [
          { check: "runtime", message: "first line\nsecond  line\r\n" },
        ],
      }),
    );
    expect(out).toEqual(["FAIL runtime: first line second line"]);
  });

  it("exits 2 when Chromium would not start", async () => {
    const { code, out } = await cli(["x"], () =>
      Promise.resolve({
        ok: false,
        problems: [
          { check: "browser", message: "Chromium would not start: nope" },
        ],
      }),
    );
    expect(code).toBe(2);
    expect(out).toEqual(["FAIL browser: Chromium would not start: nope"]);
  });

  it("exits 2 and prints the usage when no folder is given", async () => {
    const { code, out, err } = await cli([]);
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(err).toEqual([
      "check-item: give the folder of the item to check.",
      USAGE,
    ]);
  });

  it("exits 2 when more than one folder is given", async () => {
    const { code, err } = await cli(["a", "b"]);
    expect(code).toBe(2);
    expect(err[0]).toBe("check-item: give one folder, not 2.");
  });

  it("exits 2 for an option it does not know", async () => {
    const { code, err } = await cli(["--fast", "a"]);
    expect(code).toBe(2);
    expect(err[0]).toMatch(/^check-item: .*--fast/);
    expect(err.at(-1)).toBe(USAGE);
  });

  it("prints the usage and exits 0 for --help", async () => {
    expect(await cli(["--help"])).toEqual({ code: 0, out: [USAGE], err: [] });
    expect(await cli(["-h"])).toEqual({ code: 0, out: [USAGE], err: [] });
  });

  it("exits 2, and says what failed, when the check itself throws", async () => {
    const { code, out, err } = await cli(["x"], () =>
      Promise.reject(new Error("disk is gone")),
    );
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(err).toEqual(["check-item: error: disk is gone"]);
  });

  it("takes a path that starts with a hyphen after --", async () => {
    const { code, out } = await cli(["--", "-odd-folder"]);
    expect(code).toBe(1);
    expect(out[0]).toMatch(/^FAIL folder: -odd-folder does not exist/);
  });

  it("checks with checkItem by default", async () => {
    const folder = await folderWith(quiz);
    const direct = await checkItem(folder);
    expect(direct.ok).toBe(true);
    expect((await cli([folder])).code).toBe(0);
  });
});

describe(
  "the check-item command, run as npm run runs it",
  { timeout: TIMEOUT },
  () => {
    const root = resolve(import.meta.dirname, "../../../..");
    const tsx = join(root, "node_modules", ".bin", "tsx");
    const script = join(
      root,
      "packages",
      "kits",
      "src",
      "cli",
      "check-item.ts",
    );

    /** Runs the script with tsx, and answers its exit code and its two streams. */
    async function command(args: string[]) {
      try {
        const { stdout, stderr } = await run(tsx, [script, ...args], {
          cwd: root,
        });
        return { code: 0, stdout, stderr };
      } catch (error) {
        const failed = error as {
          code: number;
          stdout: string;
          stderr: string;
        };
        return {
          code: failed.code,
          stdout: failed.stdout,
          stderr: failed.stderr,
        };
      }
    }

    it("exits 0 for an item that passes", async () => {
      const folder = await folderWith(quiz);
      const result = await command([folder]);
      expect(result.code).toBe(0);
      expect(result.stdout).toBe(`check-item: ${folder}: passed\n`);
    });

    it("exits 1 for an item that is refused", async () => {
      const folder = await folderWith({
        ...quiz,
        questions: [{ ...question, why: undefined }],
      });
      const result = await command([folder]);
      expect(result.code).toBe(1);
      expect(result.stdout).toMatch(
        /^FAIL questions: manifest\.json: question 1 \("obs-3"\) has no why/,
      );
      expect(result.stdout.trim().split("\n")).toHaveLength(1);
    });

    it("exits 2 when no folder is given", async () => {
      const result = await command([]);
      expect(result.code).toBe(2);
      expect(result.stderr).toContain("give the folder of the item to check");
      expect(result.stderr).toContain("Usage: npm run check-item <folder>");
    });
  },
);
