import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deckLook } from "./deck-look";

let root: string;
let out: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "deck-look-"));
  out = join(root, "content", "small-deck");
  await mkdir(join(root, "content"));
});

afterEach(async () => {
  await chmod(join(root, "content", "topics"), 0o700).catch(() => undefined);
  await rm(root, { recursive: true, force: true });
});

const topic = (screen: string, ids: string[], id = `${screen}-topic`) => ({
  id,
  version: 1,
  title: "Some topic",
  summary: "A topic for the tests.",
  screen,
  phases: [{ title: "Only phase", items: ids }],
});

/** Puts topic files, by file name, in the topics folder next to the item. */
async function topics(files: Record<string, unknown>) {
  const folder = join(root, "content", "topics");
  await mkdir(folder, { recursive: true });
  for (const [name, value] of Object.entries(files)) {
    await writeFile(
      join(folder, name),
      typeof value === "string" ? value : JSON.stringify(value),
    );
  }
}

describe("deckLook", () => {
  const id = "small-deck";

  it("is the screen of the topic that lists the deck", async () => {
    await topics({ "phone-topic.json": topic("phone", [id]) });
    expect(await deckLook(out, id)).toBe("phone");
    await topics({
      "phone-topic.json": topic("phone", ["other"]),
      "desktop-topic.json": topic("desktop", ["x", id]),
    });
    expect(await deckLook(out, id)).toBe("desktop");
  });

  it("is nothing for a deck that no topic lists", async () => {
    expect(await deckLook(out, id)).toBeUndefined();
    await topics({
      "phone-topic.json": topic("phone", [
        "other",
        "small-dec",
        "small-deck-2",
      ]),
    });
    expect(await deckLook(out, id)).toBeUndefined();
    expect(await deckLook(out, "")).toBeUndefined();
  });

  it("is the phone for a deck in a phone topic and a desktop topic, as the phone has the shorter limit", async () => {
    await topics({
      "a-desktop.json": topic("desktop", [id], "a-desktop"),
      "z-phone.json": topic("phone", [id], "z-phone"),
    });
    expect(await deckLook(out, id)).toBe("phone");
    await topics({
      "a-phone.json": topic("phone", [id], "a-phone"),
      "z-desktop.json": topic("desktop", [id], "z-desktop"),
    });
    expect(await deckLook(out, id)).toBe("phone");
  });

  it("leaves out a topic file that cannot be used, and uses the others", async () => {
    await topics({
      "a-bad.json": "{ not json",
      "b-phone.json": topic("phone", [id], "b-phone"),
      "c-wrong-name.json": topic("desktop", [id], "other-id"),
      "d-bad-screen.json": topic("tablet", [id], "d-bad-screen"),
    });
    expect(await deckLook(out, id)).toBe("phone");
    await rm(join(root, "content", "topics", "b-phone.json"));
    expect(await deckLook(out, id)).toBeUndefined();
  });

  it("reads only the .json files, and nothing when `topics` is a file", async () => {
    await topics({ "phone-topic.txt": topic("phone", [id]) });
    expect(await deckLook(out, id)).toBeUndefined();
    await rm(join(root, "content", "topics"), { recursive: true });
    await writeFile(join(root, "content", "topics"), "a file");
    expect(await deckLook(out, id)).toBeUndefined();
  });

  it("is nothing when the topics folder cannot be read, and the check says why", async () => {
    await topics({ "phone-topic.json": topic("phone", [id]) });
    await chmod(join(root, "content", "topics"), 0o000);
    // A process that runs as root can read a folder that has no permissions.
    if (process.getuid?.() === 0) return;
    expect(await deckLook(out, id)).toBeUndefined();
  });
});
