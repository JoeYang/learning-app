import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { checkTopic } from "../check/check-topic";
import type { CheckResult } from "../check/types";
import { main, USAGE } from "./check-topic";

const run = promisify(execFile);
/** Starting a process takes a moment. */
const TIMEOUT = 60_000;

const topic = {
  id: "java-design-patterns",
  version: 1,
  title: "Java design patterns",
  summary: "The patterns that show up in most Java code, one at a time.",
  screen: "phone",
  phases: [{ title: "Behaviour", items: ["java-observer-1"] }],
};

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((f) => rm(f, { recursive: true, force: true })),
  );
});

/** A content folder in a temp folder with the item folder `java-observer-1`; answers the topic file. */
async function topicFile(value: unknown): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "check-topic-cli-"));
  roots.push(root);
  await mkdir(join(root, "topics"));
  await mkdir(join(root, "java-observer-1"));
  const file = join(root, "topics", "java-design-patterns.json");
  await writeFile(file, JSON.stringify(value));
  return file;
}

/** Runs `main` and collects what it printed. */
async function cli(
  argv: string[],
  check?: (file: string) => Promise<CheckResult>,
) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(
    argv,
    { out: (line) => out.push(line), err: (line) => err.push(line) },
    check,
  );
  return { code, out, err };
}

describe("check-topic main", () => {
  it("exits 0 and prints one line when the topic passes", async () => {
    const file = await topicFile(topic);
    expect(await cli([file])).toEqual({
      code: 0,
      out: [`check-topic: ${file}: passed`],
      err: [],
    });
  });

  it("exits 1 and prints a FAIL line for a schema error", async () => {
    const file = await topicFile({ ...topic, screen: "tablet" });
    expect(await cli([file])).toEqual({
      code: 1,
      out: [
        `FAIL topic: ${file}: screen: Invalid option: expected one of "phone"|"desktop"`,
      ],
      err: [],
    });
  });

  it("exits 1 and prints a FAIL line for each item that has no folder", async () => {
    const file = await topicFile({
      ...topic,
      phases: [{ title: "Behaviour", items: ["java-observer-1", "no-folder"] }],
    });
    const { code, out } = await cli([file]);
    expect(code).toBe(1);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(
      /^FAIL items: phase 1 \("Behaviour"\): the item no-folder has no folder: .*no-folder does not exist\. /,
    );
  });

  it("exits 1 for a file that does not exist, and says so", async () => {
    const { code, out } = await cli([join(tmpdir(), "no-such-topic.json")]);
    expect(code).toBe(1);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^FAIL topic: .* does not exist\. /);
  });

  it("keeps one line for each problem, whatever the message holds", async () => {
    const { out } = await cli(["x"], () =>
      Promise.resolve({
        ok: false,
        problems: [{ check: "topic", message: "first line\nsecond  line\r\n" }],
      }),
    );
    expect(out).toEqual(["FAIL topic: first line second line"]);
  });

  it("exits 2 and prints the usage when no file is given", async () => {
    const { code, out, err } = await cli([]);
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(err).toEqual([
      "check-topic: give the topic file to check, such as content/topics/java-design-patterns.json.",
      USAGE,
    ]);
  });

  it("exits 2 when more than one file is given", async () => {
    const { code, err } = await cli(["a", "b"]);
    expect(code).toBe(2);
    expect(err[0]).toBe("check-topic: give one file, not 2.");
  });

  it("exits 2 for an option it does not know", async () => {
    const { code, err } = await cli(["--fast", "a"]);
    expect(code).toBe(2);
    expect(err[0]).toMatch(/^check-topic: .*--fast/);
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
    expect(err).toEqual(["check-topic: error: disk is gone"]);
  });

  it("takes a path that starts with a hyphen after --", async () => {
    const { code, out } = await cli(["--", "-odd-topic.json"]);
    expect(code).toBe(1);
    expect(out[0]).toMatch(/^FAIL topic: -odd-topic\.json does not exist/);
  });

  it("checks with checkTopic by default", async () => {
    const file = await topicFile(topic);
    expect((await checkTopic(file)).ok).toBe(true);
    expect((await cli([file])).code).toBe(0);
  });
});

describe(
  "the check-topic command, run as npm run runs it",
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
      "check-topic.ts",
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

    it("exits 0 for a topic that passes", async () => {
      const file = await topicFile(topic);
      const result = await command([file]);
      expect(result.code).toBe(0);
      expect(result.stdout).toBe(`check-topic: ${file}: passed\n`);
    });

    it("exits 1 for a topic that is refused", async () => {
      const file = await topicFile({ ...topic, version: 0 });
      const result = await command([file]);
      expect(result.code).toBe(1);
      expect(result.stdout).toMatch(/^FAIL topic: .*version: /);
      expect(result.stdout.trim().split("\n")).toHaveLength(1);
    });

    it("exits 2 when no file is given", async () => {
      const result = await command([]);
      expect(result.code).toBe(2);
      expect(result.stderr).toContain("give the topic file to check");
      expect(result.stderr).toContain("Usage: npm run check-topic <file>");
    });

    it("is a script of the root package.json, which runs this file", async () => {
      const { scripts } = JSON.parse(
        await readFile(join(root, "package.json"), "utf8"),
      ) as { scripts: Record<string, string> };
      expect(scripts["check-topic"]).toBe(
        "tsx packages/kits/src/cli/check-topic.ts",
      );
    });
  },
);
