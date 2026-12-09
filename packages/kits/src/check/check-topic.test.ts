import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkTopic } from "./check-topic";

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
const itemIds = ["java-observer-1", "java-strategy-1", "java-decorator-1"];

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((f) => rm(f, { recursive: true, force: true })),
  );
});

/**
 * A content folder in a temp folder, with a folder for each id in `ids` and `topics/java-design-patterns.json`
 * with this topic. Answers the content folder and the topic file.
 */
async function content(value: unknown, ids: string[] = itemIds) {
  const root = await mkdtemp(join(tmpdir(), "check-topic-"));
  roots.push(root);
  await mkdir(join(root, "topics"));
  for (const id of ids) await mkdir(join(root, id));
  const file = join(root, "topics", "java-design-patterns.json");
  await writeFile(file, JSON.stringify(value));
  return { root, file };
}

/** The messages for a topic file, each with its check name in front. */
async function problems(file: string): Promise<string[]> {
  const result = await checkTopic(file);
  expect(result.ok).toBe(result.problems.length === 0);
  return result.problems.map((p) => `${p.check}: ${p.message}`);
}

const fix = "Make it with npm run new-item, or take the id out of the topic.";

describe("checkTopic, for a topic that passes", () => {
  it("passes a phone topic whose item folders exist", async () => {
    const { file } = await content(topic);
    expect(await checkTopic(file)).toEqual({ ok: true, problems: [] });
  });

  it("passes a desktop topic", async () => {
    const { file } = await content({ ...topic, screen: "desktop" });
    expect(await problems(file)).toEqual([]);
  });

  it("passes when an item folder is a link to a folder", async () => {
    const { root, file } = await content(topic, [
      "java-strategy-1",
      "java-decorator-1",
    ]);
    await mkdir(join(root, "elsewhere"));
    await symlink("elsewhere", join(root, "java-observer-1"));
    expect(await problems(file)).toEqual([]);
  });
});

describe("checkTopic, for a file that fails", () => {
  it("answers the problems of the schema", async () => {
    const { file } = await content({ ...topic, screen: "tablet" });
    expect(await problems(file)).toEqual([
      `topic: ${file}: screen: Invalid option: expected one of "phone"|"desktop"`,
    ]);
  });

  it("does not look for the item folders when the schema fails", async () => {
    const { file } = await content({ ...topic, screen: "tablet" }, []);
    expect(await problems(file)).toHaveLength(1);
  });

  it("answers a file that is not named after the id of its topic, and does not look for the folders", async () => {
    const { root } = await content(topic, []);
    const file = join(root, "topics", "other.json");
    await writeFile(file, JSON.stringify(topic));
    expect(await problems(file)).toEqual([
      `topic: ${file}: id: the id is "java-design-patterns", so the file must be named java-design-patterns.json, not other.json. Rename the file, or change the id.`,
    ]);
  });

  it("answers a file that does not exist", async () => {
    const { root } = await content(topic);
    const file = join(root, "topics", "missing.json");
    expect(await problems(file)).toEqual([
      `topic: ${file} does not exist. Give the path of a topic file, such as content/topics/java-design-patterns.json.`,
    ]);
  });
});

describe("checkTopic, the item folders", () => {
  it("names the phase and the id of each item that has no folder", async () => {
    const { root, file } = await content(topic, ["java-strategy-1"]);
    expect(await problems(file)).toEqual([
      `items: phase 1 ("Behaviour"): the item java-observer-1 has no folder: ${join(root, "java-observer-1")} does not exist. ${fix}`,
      `items: phase 2 ("Structure"): the item java-decorator-1 has no folder: ${join(root, "java-decorator-1")} does not exist. ${fix}`,
    ]);
  });

  it("looks next to the topics folder, not inside it", async () => {
    const { root, file } = await content(topic, []);
    await mkdir(join(root, "topics", "java-observer-1"));
    expect(await problems(file)).toHaveLength(3);
  });

  it("refuses an item whose folder is a file", async () => {
    const { root, file } = await content(topic, [
      "java-strategy-1",
      "java-decorator-1",
    ]);
    await writeFile(join(root, "java-observer-1"), "x");
    expect(await problems(file)).toEqual([
      `items: phase 1 ("Behaviour"): the item java-observer-1 has no folder: ${join(root, "java-observer-1")} is not a folder. ${fix}`,
    ]);
  });

  it("says what went wrong when a folder cannot be looked at", async () => {
    const { root, file } = await content(topic, [
      "java-strategy-1",
      "java-decorator-1",
    ]);
    await symlink("java-observer-1", join(root, "java-observer-1")); // a link to itself
    expect(await problems(file)).toEqual([
      `items: phase 1 ("Behaviour"): could not read ${join(root, "java-observer-1")}: ELOOP.`,
    ]);
  });

  it("checks the 1000 items that the schema allows", async () => {
    const phases = Array.from({ length: 20 }, (_, p) => ({
      title: `Phase ${String(p)}`,
      items: Array.from({ length: 50 }, (_, i) => `item-${String(p * 50 + i)}`),
    }));
    const ids = phases.flatMap((phase) => phase.items);
    const { file } = await content({ ...topic, phases }, ids.slice(1));
    expect(await problems(file)).toEqual([
      expect.stringContaining('phase 1 ("Phase 0"): the item item-0 has no'),
    ]);
  });
});
