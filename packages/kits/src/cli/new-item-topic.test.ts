import { execFile } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { topicSchema } from "@joes-learning-app/schema";
import { check, format } from "prettier";
import { afterEach, describe, expect, it } from "vitest";
import { checkTopic } from "../check/check-topic";
import { main, type Options } from "./new-item";

const run = promisify(execFile);
/** Starting a process takes a moment. */
const TIMEOUT = 60_000;

const topic = {
  id: "java-design-patterns",
  version: 1,
  title: "Java design patterns",
  summary: "The patterns that show up in most Java code, one at a time.",
  screen: "phone",
  phases: [
    { title: "Behaviour", items: ["java-observer-1", "java-strategy-1"] },
    { title: "Structure", items: ["java-decorator-1"] },
  ],
};

const temps: string[] = [];
afterEach(async () => {
  await Promise.all(
    temps.splice(0).map((f) => rm(f, { recursive: true, force: true })),
  );
});

/** A working folder with `content/topics/java-design-patterns.json`, and the folders of its items. */
async function workspace(value: unknown = topic) {
  const cwd = await mkdtemp(join(tmpdir(), "new-item-topic-"));
  temps.push(cwd);
  await mkdir(join(cwd, "content", "topics"), { recursive: true });
  for (const id of ["java-observer-1", "java-strategy-1", "java-decorator-1"]) {
    await mkdir(join(cwd, "content", id));
  }
  const file = join(cwd, "content", "topics", "java-design-patterns.json");
  await writeFile(
    file,
    typeof value === "string" ? value : JSON.stringify(value),
  );
  return { cwd, file };
}

/** Runs `main` in a folder and collects what it printed. */
async function cli(argv: string[], cwd: string, options: Options = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(
    argv,
    { out: (line) => out.push(line), err: (line) => err.push(line) },
    { cwd, ...options },
  );
  return { code, out, err };
}

const add = (id: string, topicId = "java-design-patterns") => [
  "--kind",
  "quiz",
  "--id",
  id,
  "--topic",
  topicId,
];

/** The topic file, read and parsed by the schema. */
async function readTopic(file: string) {
  return topicSchema.parse(JSON.parse(await readFile(file, "utf8")));
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

const failWith = (code: string) => () =>
  Promise.reject(Object.assign(new Error("injected"), { code }));

describe("new-item --topic, the item is added", () => {
  it("adds the id to the last phase, and says so", async () => {
    const { cwd, file } = await workspace();
    const { code, out, err } = await cli(add("java-bridge-1"), cwd);
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect(out).toEqual([
      "new-item: wrote content/java-bridge-1 (a quiz item, 1 file)",
      `new-item: added java-bridge-1 to the last phase ("Structure") of the topic java-design-patterns (${join("content", "topics", "java-design-patterns.json")})`,
      "Next: edit the files, then run: npm run check-item content/java-bridge-1",
    ]);
    expect(await readTopic(file)).toEqual({
      ...topic,
      phases: [
        topic.phases[0],
        {
          title: "Structure",
          items: ["java-decorator-1", "java-bridge-1"],
        },
      ],
    });
    expect(await exists(join(cwd, "content", "java-bridge-1"))).toBe(true);
  });

  it("leaves a topic that check-topic passes, and no other file", async () => {
    const { cwd, file } = await workspace();
    await cli(add("java-bridge-1"), cwd);
    expect(await checkTopic(file)).toEqual({ ok: true, problems: [] });
    expect(await readdir(join(cwd, "content", "topics"))).toEqual([
      "java-design-patterns.json",
    ]);
  });

  it("adds to a topic of one phase, and twice in a row", async () => {
    const { cwd, file } = await workspace({
      ...topic,
      phases: [{ title: "Only", items: ["java-observer-1"] }],
    });
    expect((await cli(add("a-1"), cwd)).code).toBe(0);
    expect((await cli(add("a-2"), cwd)).code).toBe(0);
    const { phases } = await readTopic(file);
    expect(phases).toEqual([
      { title: "Only", items: ["java-observer-1", "a-1", "a-2"] },
    ]);
  });

  it("takes --topic=<id> too, and finds the topic next to --dir", async () => {
    const { cwd } = await workspace();
    await mkdir(join(cwd, "other", "topics"), { recursive: true });
    const file = join(cwd, "other", "topics", "t.json");
    await writeFile(file, JSON.stringify({ ...topic, id: "t" }));
    const dir = join(cwd, "other", "item-1");
    const { code } = await cli(
      ["--kind", "quiz", "--id", "item-1", `--dir=${dir}`, "--topic=t"],
      cwd,
    );
    expect(code).toBe(0);
    expect((await readTopic(file)).phases[1]?.items).toEqual([
      "java-decorator-1",
      "item-1",
    ]);
  });

  it("keeps the version of the topic, and reminds to raise it when it is above 1", async () => {
    const { cwd, file } = await workspace({ ...topic, version: 3 });
    const { code, out } = await cli(add("java-bridge-1"), cwd);
    expect(code).toBe(0);
    expect(out).toEqual([
      "new-item: wrote content/java-bridge-1 (a quiz item, 1 file)",
      `new-item: added java-bridge-1 to the last phase ("Structure") of the topic java-design-patterns (${join("content", "topics", "java-design-patterns.json")})`,
      'new-item: note: the topic is at version 3, and new-item does not raise it. Raise "version" by hand before you publish the changed topic.',
      "Next: edit the files, then run: npm run check-item content/java-bridge-1",
    ]);
    expect((await readTopic(file)).version).toBe(3);
  });

  it("does not remind when the topic is at version 1", async () => {
    const { cwd } = await workspace();
    const { out } = await cli(add("java-bridge-1"), cwd);
    expect(out.join("\n")).not.toContain("note:");
  });

  it("does not touch any topic without --topic", async () => {
    const { cwd, file } = await workspace();
    const before = await readFile(file, "utf8");
    await cli(["--kind", "quiz", "--id", "java-bridge-1"], cwd);
    expect(await readFile(file, "utf8")).toBe(before);
  });
});

describe("new-item --topic, the layout of the topic file", () => {
  /** A topic as prettier lays it out, which is what `npm run lint` wants of a file in the repo. */
  const clean = (value: unknown) =>
    format(JSON.stringify(value, null, 2), { parser: "json" });

  it("keeps a prettier-clean topic prettier-clean", async () => {
    const { cwd, file } = await workspace(await clean(topic));
    expect((await cli(add("java-bridge-1"), cwd)).code).toBe(0);
    const text = await readFile(file, "utf8");
    expect(await check(text, { parser: "json" })).toBe(true);
    expect(text.endsWith("}\n")).toBe(true);
  });

  it("puts the ids of a phase on one line when they fit, as prettier does", async () => {
    const { cwd, file } = await workspace(await clean(topic));
    await cli(add("java-bridge-1"), cwd);
    expect(await readFile(file, "utf8")).toContain(
      '"items": ["java-decorator-1", "java-bridge-1"]',
    );
  });

  it("puts one id on a line when they do not fit in 80 columns, and is still clean", async () => {
    const ids = Array.from(
      { length: 4 },
      (_, i) => `a-long-item-id-${String(i)}`,
    );
    const long = { ...topic, phases: [{ title: "Long", items: ids }] };
    const { cwd, file } = await workspace(await clean(long));
    await cli(add("a-long-item-id-4"), cwd);
    const text = await readFile(file, "utf8");
    expect(text).toContain('"items": [\n');
    expect(await check(text, { parser: "json" })).toBe(true);
  });

  it("makes a file clean even when it was not clean before", async () => {
    const { cwd, file } = await workspace(JSON.stringify(topic));
    await cli(add("java-bridge-1"), cwd);
    expect(await check(await readFile(file, "utf8"), { parser: "json" })).toBe(
      true,
    );
  });

  it("uses the prettier config of the folder", async () => {
    const { cwd, file } = await workspace(await clean(topic));
    await writeFile(join(cwd, ".prettierrc.json"), '{ "tabWidth": 4 }');
    await cli(add("java-bridge-1"), cwd);
    expect((await readFile(file, "utf8")).split("\n")[1]).toBe(
      '    "id": "java-design-patterns",',
    );
  });

  it("refuses, and writes nothing, when the prettier config cannot be read", async () => {
    const { cwd, file } = await workspace(await clean(topic));
    await writeFile(join(cwd, ".prettierrc.json"), "{");
    const before = await readFile(file, "utf8");
    const { code, out, err } = await cli(add("java-bridge-1"), cwd);
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(err).toEqual([
      expect.stringMatching(
        /^new-item: could not lay out .*java-design-patterns\.json with prettier: .+ Nothing was written\.$/,
      ),
    ]);
    expect(await readFile(file, "utf8")).toBe(before);
    expect(await exists(join(cwd, "content", "java-bridge-1"))).toBe(false);
  });
});

describe("new-item --topic, what it refuses", () => {
  /** Runs it, and checks that it refused and left every file as it was. */
  async function refused(argv: string[], cwd: string, file: string) {
    const before = await readFile(file, "utf8").catch(() => undefined);
    const folders = await readdir(join(cwd, "content"));
    const result = await cli(argv, cwd);
    expect(result.code).toBe(2);
    expect(result.out).toEqual([]);
    expect(await readFile(file, "utf8").catch(() => undefined)).toBe(before);
    expect(await readdir(join(cwd, "content"))).toEqual(folders);
    expect(await readdir(join(cwd, "content", "topics"))).toEqual(
      before === undefined ? [] : ["java-design-patterns.json"],
    );
    return result.err;
  }

  it("refuses a topic that does not exist, and names the file", async () => {
    const { cwd, file } = await workspace();
    const err = await refused(add("java-bridge-1", "no-such-topic"), cwd, file);
    expect(err).toEqual([
      `new-item: there is no topic "no-such-topic": ${join("content", "topics", "no-such-topic.json")} does not exist. Nothing was written. Make the topic file first, or leave out --topic.`,
    ]);
  });

  it.each([["Bad_Topic"], ["../x"], ["a/b"], [""]])(
    "refuses %j as a topic id",
    async (id) => {
      const { cwd, file } = await workspace();
      const err = await refused(add("java-bridge-1", id), cwd, file);
      expect(err).toEqual([
        `new-item: ${JSON.stringify(id)} is not a valid topic id: must be lowercase letters and digits, joined by single hyphens.`,
      ]);
    },
  );

  it("is a usage error to give --topic with no value", async () => {
    const { cwd, file } = await workspace();
    const err = await refused(
      ["--kind", "quiz", "--id", "x-1", "--topic"],
      cwd,
      file,
    );
    expect(err[0]).toMatch(/^new-item: .*--topic/);
  });

  it("refuses a topic file that is not good, and tells how to check it", async () => {
    const { cwd, file } = await workspace("{");
    const err = await refused(add("java-bridge-1"), cwd, file);
    expect(err).toHaveLength(2);
    expect(err[0]).toContain(`new-item: ${file} is not valid JSON`);
    expect(err[1]).toBe(
      `new-item: the topic file is not good. Nothing was written. Run npm run check-topic ${join("content", "topics", "java-design-patterns.json")} and fix it.`,
    );
  });

  it("refuses an id that the topic lists already", async () => {
    const { cwd, file } = await workspace();
    const err = await refused(add("java-strategy-1"), cwd, file);
    expect(err).toEqual([
      'new-item: the topic java-design-patterns lists java-strategy-1 already (phase 1, "Behaviour"). Nothing was written. Leave out --topic to make the folder alone.',
    ]);
  });

  it("refuses an item folder that exists, and leaves the topic as it was", async () => {
    const { cwd, file } = await workspace();
    await mkdir(join(cwd, "content", "java-bridge-1"));
    const before = await readFile(file, "utf8");
    const { code, err } = await cli(add("java-bridge-1"), cwd);
    expect(code).toBe(2);
    expect(err[0]).toMatch(/already exists\. Nothing was written\./);
    expect(await readFile(file, "utf8")).toBe(before);
  });
});

describe("new-item --topic, the last phase is full", () => {
  /** A topic whose last phase has this many items. */
  const full = (count: number) => ({
    ...topic,
    phases: [
      {
        title: "Everything",
        items: Array.from({ length: count }, (_, i) => `item-${String(i)}`),
      },
    ],
  });

  it("refuses the 51st item, and writes nothing", async () => {
    const { cwd, file } = await workspace(full(50));
    const before = await readFile(file, "utf8");
    const { code, out, err } = await cli(add("item-50"), cwd);
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(err).toEqual([
      'new-item: the last phase ("Everything") of the topic java-design-patterns has 50 items already, the most allowed. Nothing was written. Start a new phase in the topic first.',
    ]);
    expect(await readFile(file, "utf8")).toBe(before);
    expect(await exists(join(cwd, "content", "item-50"))).toBe(false);
  });
});

describe("new-item --topic, when writing fails", () => {
  it("leaves the topic and the folder as they were when the topic cannot be written", async () => {
    const { cwd, file } = await workspace();
    const before = await readFile(file, "utf8");
    const { code, out, err } = await cli(add("java-bridge-1"), cwd, {
      write: (path, data) =>
        path.endsWith(".tmp") ? failWith("ENOSPC")() : writeFile(path, data),
    });
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(err).toEqual([
      `new-item: could not update ${join("content", "topics", "java-design-patterns.json")}: ENOSPC. Nothing was left behind.`,
    ]);
    expect(await readFile(file, "utf8")).toBe(before);
    expect(await exists(join(cwd, "content", "java-bridge-1"))).toBe(false);
    expect(await readdir(join(cwd, "content", "topics"))).toEqual([
      "java-design-patterns.json",
    ]);
  });

  it("leaves nothing behind when a half-written topic cannot be moved into place", async () => {
    const { cwd, file } = await workspace();
    const { code, err } = await cli(add("java-bridge-1"), cwd, {
      // After the copy is written, a folder takes the place of the topic file: the move fails.
      write: async (path, data) => {
        await writeFile(path, data);
        if (path.endsWith(".tmp")) {
          await rm(file);
          await mkdir(file);
        }
      },
    });
    expect(code).toBe(2);
    expect(err).toEqual([
      expect.stringMatching(
        /^new-item: could not update .*java-design-patterns\.json: (EISDIR|ENOTEMPTY|EEXIST)\. Nothing was left behind\.$/,
      ),
    ]);
    expect(await exists(join(cwd, "content", "java-bridge-1"))).toBe(false);
    expect(await readdir(join(cwd, "content", "topics"))).toEqual([
      "java-design-patterns.json",
    ]);
  });

  it("names each path that cannot be removed, with the first error, when the cleanup fails too", async () => {
    const { cwd, file } = await workspace();
    const before = await readFile(file, "utf8");
    const tried: string[] = [];
    const { code, out, err } = await cli(add("java-bridge-1"), cwd, {
      write: (path, data) =>
        path.endsWith(".tmp") ? failWith("ENOSPC")() : writeFile(path, data),
      remove: (path) => {
        tried.push(path);
        return failWith("EACCES")();
      },
    });
    expect(code).toBe(2);
    expect(out).toEqual([]);
    // Both removals were tried, although the first one failed.
    expect(tried).toEqual([
      expect.stringMatching(/java-design-patterns\.json\.\d+\.tmp$/),
      join(cwd, "content", "java-bridge-1"),
    ]);
    expect(err).toEqual([
      expect.stringMatching(
        /^new-item: could not update .*java-design-patterns\.json: ENOSPC\. Cleanup failed too: could not remove .*java-design-patterns\.json\.\d+\.tmp \(EACCES\), content\/java-bridge-1 \(EACCES\)\. Remove them by hand\.$/,
      ),
    ]);
    expect(await readFile(file, "utf8")).toBe(before);
  });

  it("names only the path that cannot be removed when the other one is gone", async () => {
    const { cwd } = await workspace();
    const { err } = await cli(add("java-bridge-1"), cwd, {
      write: (path, data) =>
        path.endsWith(".tmp") ? failWith("ENOSPC")() : writeFile(path, data),
      remove: (path) =>
        path.endsWith(".tmp") ? rm(path, { force: true }) : failWith("EBUSY")(),
    });
    expect(err).toEqual([
      expect.stringMatching(
        /ENOSPC\. Cleanup failed too: could not remove content\/java-bridge-1 \(EBUSY\)\. Remove it by hand\.$/,
      ),
    ]);
  });

  it("does not touch the topic when the item cannot be written", async () => {
    const { cwd, file } = await workspace();
    const before = await readFile(file, "utf8");
    const { code, err } = await cli(add("java-bridge-1"), cwd, {
      write: failWith("ENOSPC"),
    });
    expect(code).toBe(2);
    expect(err[0]).toMatch(/could not write .*: ENOSPC\. Nothing was left/);
    expect(await readFile(file, "utf8")).toBe(before);
    expect(await exists(join(cwd, "content", "java-bridge-1"))).toBe(false);
  });
});

describe(
  "the new-item command with --topic, then the checks, as npm runs them",
  { timeout: TIMEOUT },
  () => {
    const root = resolve(import.meta.dirname, "../../../..");
    const tsx = join(root, "node_modules", ".bin", "tsx");
    const cliDir = join(root, "packages", "kits", "src", "cli");

    async function command(script: string, args: string[]) {
      try {
        const { stdout } = await run(tsx, [join(cliDir, script), ...args], {
          cwd: root,
        });
        return { code: 0, stdout };
      } catch (error) {
        const failed = error as { code: number; stdout: string };
        return { code: failed.code, stdout: failed.stdout };
      }
    }

    it("makes an item that check-item and check-topic pass", async () => {
      const { cwd, file } = await workspace();
      const dir = join(cwd, "content", "java-bridge-1");
      const made = await command("new-item.ts", [
        "--kind",
        "quiz",
        "--id",
        "java-bridge-1",
        "--dir",
        dir,
        "--topic",
        "java-design-patterns",
      ]);
      expect(made.code).toBe(0);
      expect((await command("check-item.ts", [dir])).stdout).toBe(
        `check-item: ${dir}: passed\n`,
      );
      expect((await command("check-topic.ts", [file])).stdout).toBe(
        `check-topic: ${file}: passed\n`,
      );
    });
  },
);
