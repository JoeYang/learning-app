import {
  chmod,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TOPIC_MAX_BYTES as SCHEMA_TOPIC_MAX_BYTES } from "@joes-learning-app/schema";
import { afterEach, describe, expect, it } from "vitest";
import { TOPIC_MAX_BYTES, readTopicFile } from "./topic-file";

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

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((f) => rm(f, { recursive: true, force: true })),
  );
});

/** A `topics` folder in a temp folder. */
async function topicsFolder(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "topic-file-"));
  roots.push(root);
  const folder = join(root, "topics");
  await mkdir(folder);
  return folder;
}

/** A topic file with this content: an object is written as JSON, a string as it is. */
async function topicFile(value: unknown): Promise<string> {
  const file = join(await topicsFolder(), "java-design-patterns.json");
  await writeFile(
    file,
    typeof value === "string" ? value : JSON.stringify(value),
  );
  return file;
}

/** The messages for a topic file, each with its check name in front. */
async function problems(file: string, maxBytes?: number): Promise<string[]> {
  const read = await readTopicFile(file, maxBytes);
  expect(read.topic === undefined).toBe(read.problems.length > 0);
  return read.problems.map((p) => `${p.check}: ${p.message}`);
}

describe("readTopicFile, for a topic that passes", () => {
  it("answers the topic, parsed by the schema, and no problem", async () => {
    const read = await readTopicFile(await topicFile(topic));
    expect(read).toEqual({ problems: [], topic });
  });

  it("passes a desktop topic", async () => {
    const read = await readTopicFile(
      await topicFile({ ...topic, screen: "desktop" }),
    );
    expect(read.topic?.screen).toBe("desktop");
  });
});

describe("readTopicFile, the name of the file", () => {
  /** A topic file with this name in a `topics` folder. */
  async function named(name: string, value: unknown = topic): Promise<string> {
    const file = join(await topicsFolder(), name);
    await writeFile(file, JSON.stringify(value));
    return file;
  }

  it("refuses a file that is not named after the id of the topic, and says both names", async () => {
    const file = await named("other.json");
    expect(await problems(file)).toEqual([
      `topic: ${file}: id: the id is "java-design-patterns", so the file must be named java-design-patterns.json, not other.json. Rename the file, or change the id.`,
    ]);
  });

  it.each([
    ["java-design-patterns"],
    ["java-design-patterns.JSON"],
    ["java-design-patterns.json.bak"],
    ["java-design-patterns-2.json"],
    [".json"],
  ])("refuses the file name %j", async (name) => {
    const found = await problems(await named(name));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(`not ${name}. Rename the file`);
  });

  it("takes the id from the content, so a link with another name is refused too", async () => {
    const file = await named("java-design-patterns.json");
    const link = join(file, "..", "alias.json");
    await symlink(file, link);
    expect(await problems(link)).toHaveLength(1);
  });

  it("does not report the name while the schema fails", async () => {
    const file = await named("other.json", { ...topic, screen: "tablet" });
    const found = await problems(file);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("screen:");
  });
});

describe("readTopicFile, for a topic that fails the schema", () => {
  it("names the file and the field", async () => {
    const file = await topicFile({ ...topic, screen: "tablet" });
    expect(await problems(file)).toEqual([
      `topic: ${file}: screen: Invalid option: expected one of "phone"|"desktop"`,
    ]);
  });

  it("lists every fault, not only the first", async () => {
    const found = (
      await problems(
        await topicFile({ ...topic, version: 0, title: " ", colour: "red" }),
      )
    ).join("\n");
    expect(found.split("\n")).toHaveLength(3);
    expect(found).toContain("version:");
    expect(found).toContain("title: must not be blank");
    expect(found).toContain('Unrecognized key: "colour"');
  });

  it("refuses an item that is in the topic twice, and a phase with no item", async () => {
    const file = await topicFile({
      ...topic,
      phases: [
        { title: "A", items: ["java-observer-1"] },
        { title: "B", items: ["java-observer-1"] },
        { title: "C", items: [] },
      ],
    });
    expect(await problems(file)).toEqual([
      `topic: ${file}: phases.2.items: Too small: expected array to have >=1 items`,
      `topic: ${file}: phases.1.items.0: the item java-observer-1 is in the topic twice`,
    ]);
  });

  it.each([["[]"], ["null"], ['"text"'], ["7"]])(
    "refuses %s as the whole file",
    async (text) => {
      const file = await topicFile(text);
      const found = await problems(file);
      expect(found).toHaveLength(1);
      expect(found[0]).toContain(`topic: ${file}: (whole file): `);
    },
  );
});

describe("readTopicFile, for a file that cannot be used", () => {
  const hint =
    "Give the path of a topic file, such as content/topics/java-design-patterns.json.";

  it("says that a file does not exist", async () => {
    const file = join(await topicsFolder(), "java-design-patterns.json");
    expect(await problems(file)).toEqual([
      `topic: ${file} does not exist. ${hint}`,
    ]);
  });

  it("says that a folder is not a file", async () => {
    const folder = await topicsFolder();
    expect(await problems(folder)).toEqual([
      `topic: ${folder} is not a file. ${hint}`,
    ]);
  });

  it.each([[""], ["{"], ["not json"], ['{"id": "a",}']])(
    "says that %j is not valid JSON",
    async (text) => {
      const file = await topicFile(text);
      const found = await problems(file);
      expect(found).toHaveLength(1);
      expect(found[0]).toMatch(
        new RegExp(`^topic: ${file} is not valid JSON: .+`),
      );
    },
  );

  it("says what went wrong when the file cannot be read", async () => {
    const file = await topicFile(topic);
    await chmod(file, 0o000);
    // A process that runs as root can read a file that has no permissions.
    const asRoot = process.getuid?.() === 0;
    expect(await problems(file)).toEqual(
      asRoot ? [] : [`topic: could not read ${file}: EACCES.`],
    );
  });

  it("says what went wrong when a folder above it is a file", async () => {
    const folder = await topicsFolder();
    await writeFile(join(folder, "plain"), "x");
    const file = join(folder, "plain", "java-design-patterns.json");
    expect(await problems(file)).toEqual([
      `topic: could not read ${file}: ENOTDIR.`,
    ]);
  });
});

describe("readTopicFile, the size of the file", () => {
  /** The topic, padded with spaces after it to exactly this many bytes. */
  const padded = (bytes: number) => {
    const text = JSON.stringify(topic);
    return text + " ".repeat(bytes - text.length);
  };

  it("passes a file of exactly the limit, and refuses one byte more", async () => {
    const limit = JSON.stringify(topic).length + 10;
    expect(await problems(await topicFile(padded(limit)), limit)).toEqual([]);
    const over = await topicFile(padded(limit + 1));
    expect(await problems(over, limit)).toEqual([
      `topic: ${over} is ${String(limit + 1)} bytes. The most allowed is ${String(limit)} bytes.`,
    ]);
  });

  it("does not parse a file that is over the limit", async () => {
    const file = await topicFile("{".repeat(50));
    expect(await problems(file, 49)).toEqual([
      `topic: ${file} is 50 bytes. The most allowed is 49 bytes.`,
    ]);
  });

  it("has a default limit of 256 KiB", async () => {
    expect(TOPIC_MAX_BYTES).toBe(256 * 1024);
    // One limit for a topic file: the one that the API and the MCP server use too.
    expect(TOPIC_MAX_BYTES).toBe(SCHEMA_TOPIC_MAX_BYTES);
    expect(await problems(await topicFile(padded(TOPIC_MAX_BYTES)))).toEqual(
      [],
    );
    const over = await topicFile(padded(TOPIC_MAX_BYTES + 1));
    expect(await problems(over)).toEqual([
      `topic: ${over} is 262145 bytes. The most allowed is 262144 bytes.`,
    ]);
  });
});
