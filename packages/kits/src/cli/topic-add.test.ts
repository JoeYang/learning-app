import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { planAdd } from "./topic-add";

const topic = {
  id: "t",
  version: 1,
  title: "Java design patterns",
  summary: "The patterns that show up in most Java code, one at a time.",
  screen: "phone",
  phases: [
    { title: "Behaviour", items: ["java-observer-1", "java-strategy-1"] },
    { title: "Structure", items: ["java-decorator-1"] },
  ],
};

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map(async (f) => {
      await chmod(join(f, "topics"), 0o700).catch(() => undefined);
      await rm(f, { recursive: true, force: true });
    }),
  );
});

/** A `topics` folder in a temp folder, with `t.json` in it (an object is written as JSON). */
async function topicFile(value: unknown): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "topic-add-"));
  roots.push(root);
  await mkdir(join(root, "topics"));
  const file = join(root, "topics", "t.json");
  await writeFile(
    file,
    typeof value === "string" ? value : JSON.stringify(value),
  );
  return file;
}

/** A topic with one phase of this many items. */
const full = (count: number) => ({
  ...topic,
  phases: [
    {
      title: "Everything",
      items: Array.from({ length: count }, (_, i) => `item-${String(i)}`),
    },
  ],
});

const shown = "content/topics/t.json";
const plan = (file: string, item = "java-bridge-1") =>
  planAdd(file, shown, "t", item);

describe("planAdd, for an item that can be added", () => {
  it("puts the id at the end of the last phase, and says which phase", async () => {
    const result = await plan(await topicFile(topic));
    expect(result).toEqual({
      plan: {
        phase: "Structure",
        next: {
          ...topic,
          phases: [
            topic.phases[0],
            {
              title: "Structure",
              items: ["java-decorator-1", "java-bridge-1"],
            },
          ],
        },
      },
    });
  });

  it("adds to a topic of one phase", async () => {
    const one = { ...topic, phases: [topic.phases[0]] };
    expect(await plan(await topicFile(one))).toEqual({
      plan: {
        phase: "Behaviour",
        next: {
          ...topic,
          phases: [
            {
              title: "Behaviour",
              items: ["java-observer-1", "java-strategy-1", "java-bridge-1"],
            },
          ],
        },
      },
    });
  });

  it("takes the 50th item of a phase, which the schema still allows", async () => {
    expect(await plan(await topicFile(full(49)), "item-49")).toHaveProperty(
      "plan",
    );
  });

  it("looks at the last phase only: an earlier phase may be full", async () => {
    const phases = [full(50).phases[0], { title: "Last", items: ["a-1"] }];
    expect(await plan(await topicFile({ ...topic, phases }))).toHaveProperty(
      "plan",
    );
  });

  it("writes nothing", async () => {
    const file = await topicFile(topic);
    const before = await readFile(file, "utf8");
    await plan(file);
    expect(await readFile(file, "utf8")).toBe(before);
    expect(await readdir(join(file, ".."))).toEqual(["t.json"]);
  });
});

describe("planAdd, for an item that is refused", () => {
  it("refuses a topic that does not exist, and names the file", async () => {
    const file = join(await topicFile(topic), "..", "missing.json");
    expect(await plan(file)).toEqual({
      refusal: [
        `there is no topic "t": ${shown} does not exist. Nothing was written. Make the topic file first, or leave out --topic.`,
      ],
    });
  });

  it.each([
    ["is not valid JSON", "{", /is not valid JSON/],
    [
      "fails the schema",
      JSON.stringify({ ...topic, screen: "tablet" }),
      /screen: Invalid option/,
    ],
    ["is empty", "", /is not valid JSON/],
  ])("refuses a topic file that %s", async (_, text, problem) => {
    const file = await topicFile(text);
    const result = await plan(file);
    expect(result).toEqual({
      refusal: [
        expect.stringMatching(problem),
        `the topic file is not good. Nothing was written. Run npm run check-topic ${shown} and fix it.`,
      ],
    });
    expect(JSON.stringify(result)).toContain(file);
  });

  it("refuses a topic file that cannot be read", async () => {
    const file = await topicFile(topic);
    await chmod(file, 0o000);
    // A process that runs as root can read a file that has no permissions.
    if (process.getuid?.() === 0) return;
    expect(await plan(file)).toEqual({
      refusal: [
        `could not read ${file}: EACCES.`,
        `the topic file is not good. Nothing was written. Run npm run check-topic ${shown} and fix it.`,
      ],
    });
  });

  it("refuses a topic file that is not named after its id", async () => {
    const file = join(await topicFile(topic), "..", "other.json");
    await writeFile(file, JSON.stringify(topic));
    expect(await planAdd(file, shown, "other", "java-bridge-1")).toEqual({
      refusal: [
        `${file}: id: the id is "t", so the file must be named t.json, not other.json. Rename the file, or change the id.`,
        `the topic file is not good. Nothing was written. Run npm run check-topic ${shown} and fix it.`,
      ],
    });
  });

  it("refuses a topic file that is under a file, and says why", async () => {
    const file = await topicFile(topic);
    await writeFile(join(file, "..", "plain"), "x");
    expect(await plan(join(file, "..", "plain", "t.json"))).toEqual({
      refusal: [
        expect.stringMatching(/^could not read .*: ENOTDIR\.$/),
        expect.stringMatching(/^the topic file is not good\./),
      ],
    });
  });

  it.each([
    ["java-observer-1", 1, "Behaviour"],
    ["java-strategy-1", 1, "Behaviour"],
    ["java-decorator-1", 2, "Structure"],
  ])("refuses %s, which is in the topic already", async (id, phase, title) => {
    expect(await plan(await topicFile(topic), id)).toEqual({
      refusal: [
        `the topic t lists ${id} already (phase ${String(phase)}, "${title}"). Nothing was written. Leave out --topic to make the folder alone.`,
      ],
    });
  });

  it("refuses a 51st item in the last phase", async () => {
    expect(await plan(await topicFile(full(50)), "item-50")).toEqual({
      refusal: [
        'the last phase ("Everything") of the topic t has 50 items already, the most allowed. Nothing was written. Start a new phase in the topic first.',
      ],
    });
  });

  it("refuses when the last of the 20 phases is full", async () => {
    const phases = Array.from({ length: 20 }, (_, p) => ({
      title: `Phase ${String(p)}`,
      items: Array.from({ length: 50 }, (_, i) => `item-${String(p * 50 + i)}`),
    }));
    expect(await plan(await topicFile({ ...topic, phases }))).toEqual({
      refusal: [
        'the last phase ("Phase 19") of the topic t has 50 items already, the most allowed. Nothing was written. Start a new phase in the topic first.',
      ],
    });
  });
});
