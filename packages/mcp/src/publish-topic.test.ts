import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TOPIC_MAX_BYTES } from "@joes-learning-app/schema";
import { beforeEach, describe, expect, it } from "vitest";
import { publishTopic } from "./publish-topic";
import { minutesPast9 } from "./testing/events";
import type { Reaction } from "./testing/fake-http";
import { failureOf } from "./testing/harness";
import { deckManifest, quizManifest } from "./testing/items";
import { sampleTopic } from "./testing/topics";
import { useWorld } from "./testing/world";

const world = useWorld();

const deps = () => {
  const { client, paths } = world.deps();
  return { client, paths };
};

/** The two items that the sample topic lists, both live. */
beforeEach(() => {
  for (const manifest of [quizManifest(), deckManifest()]) {
    world.fake.store.items.set(manifest.id, {
      manifest,
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
  }
});

const sent = () => world.fake.requestsTo("/api/owner/topics/publish");
const stored = () => world.fake.store.topics.get("java-patterns");

describe("publishTopic", () => {
  it("publishes content/topics/<id>.json, as it is in the file, and says when it went live", async () => {
    const topic = sampleTopic();
    await world.repo.addTopic(topic);
    const text = await publishTopic(deps(), "java-patterns");
    expect(text).toBe(
      `Published the topic java-patterns version 1: it went live at ${stored()?.publishedAt ?? ""}. It lists 2 items in 2 phases.`,
    );
    expect(JSON.parse(sent()[0]?.body ?? "")).toEqual({ topic });
    expect(stored()?.topic).toEqual(topic);
  });

  it("says to raise the version when the stored one is not lower, and nothing changes", async () => {
    await world.repo.addTopic(sampleTopic({ version: 2 }));
    world.fake.store.topics.set("java-patterns", {
      topic: sampleTopic({ version: 2 }),
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
    const error = await failureOf(publishTopic(deps(), "java-patterns"));
    expect(error.kind).toBe("conflict");
    expect(error.message).toBe(
      "version 2 of java-patterns is not above 2, the version that is stored. Raise version in content/topics/java-patterns.json, then publish it again. Nothing was changed.",
    );
    expect(stored()?.publishedAt).toBe(minutesPast9(0));
  });

  it("lists each item that the API refuses, and nothing changes", async () => {
    await world.repo.addTopic(
      sampleTopic({ phases: [{ title: "One", items: ["ghost-1"] }] }),
    );
    const error = await failureOf(publishTopic(deps(), "java-patterns"));
    expect(error.kind).toBe("rejected");
    expect(error.message).toBe(
      'the API refused the topic. Nothing was changed.\n- phases.0.items.0: no published item "ghost-1"',
    );
    expect(stored()).toBeUndefined();
  });
});

describe("publishTopic refuses before it sends anything", () => {
  it.each([
    ["an id that is not a slug", "Java Patterns", "rejected"],
    ["an id that climbs out of the folder", "../java-patterns", "rejected"],
    ["an id that names no file", "no-such-topic", "not-found"],
  ])("%s", async (_name, id, kind) => {
    await world.repo.addTopic(sampleTopic());
    const error = await failureOf(publishTopic(deps(), id));
    expect(error.kind).toBe(kind);
    expect(error.message.split("Nothing was sent.")).toHaveLength(2);
    expect(world.fake.requests).toEqual([]);
  });

  it("when there is no content/topics folder", async () => {
    const error = await failureOf(publishTopic(deps(), "java-patterns"));
    expect(error.kind).toBe("not-found");
    expect(error.message).toBe(
      "there is no folder content/topics. Nothing was sent.",
    );
    expect(world.fake.requests).toEqual([]);
  });

  it.each([
    ["is not JSON", "{oops", "is not JSON"],
    [
      "is not a valid topic",
      JSON.stringify({ ...sampleTopic(), version: 0 }),
      "- version:",
    ],
    [
      "holds another topic",
      JSON.stringify(sampleTopic({ id: "other" })),
      'holds the topic "other"',
    ],
  ])("when the file %s", async (_name, text, says) => {
    await world.repo.addTopic(text, "java-patterns");
    const error = await failureOf(publishTopic(deps(), "java-patterns"));
    expect(error.kind).toBe("local-file");
    expect(error.message).toContain("content/topics/java-patterns.json");
    expect(error.message).toContain(says);
    expect(world.fake.requests).toEqual([]);
  });

  it("when the file is over the cap", async () => {
    await world.repo.addTopic(" ".repeat(TOPIC_MAX_BYTES + 1), "java-patterns");
    const error = await failureOf(publishTopic(deps(), "java-patterns"));
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain("128 KiB");
    expect(world.fake.requests).toEqual([]);
  });

  it("when the file is a link, even to a good topic", async () => {
    const elsewhere = await mkdtemp(join(tmpdir(), "study-elsewhere-"));
    try {
      const target = join(elsewhere, "java-patterns.json");
      await writeFile(target, JSON.stringify(sampleTopic()));
      await mkdir(join(world.repo.paths.contentDir, "topics"));
      await symlink(
        target,
        join(world.repo.paths.contentDir, "topics", "java-patterns.json"),
      );
      const error = await failureOf(publishTopic(deps(), "java-patterns"));
      expect(error.kind).toBe("rejected");
      expect(error.message).toContain("is a link");
      expect(world.fake.requests).toEqual([]);
    } finally {
      await rm(elsewhere, { recursive: true, force: true });
    }
  });

  it("when content/topics is a link that leads out of content/, and the path outside is not repeated", async () => {
    const elsewhere = await mkdtemp(join(tmpdir(), "study-elsewhere-"));
    try {
      await writeFile(
        join(elsewhere, "java-patterns.json"),
        JSON.stringify(sampleTopic()),
      );
      await symlink(elsewhere, join(world.repo.paths.contentDir, "topics"));
      const error = await failureOf(publishTopic(deps(), "java-patterns"));
      expect(error.kind).toBe("rejected");
      expect(error.message).toBe(
        "content/topics must be a folder directly inside content/, not a link that leads out of it. Nothing was sent.",
      );
      expect(error.message).not.toContain(elsewhere);
      expect(world.fake.requests).toEqual([]);
    } finally {
      await rm(elsewhere, { recursive: true, force: true });
    }
  });
});

describe("publishTopic when the site fails", () => {
  const faults: [string, Reaction, string, string][] = [
    [
      "the site answers 503",
      { status: 503, body: { error: "down" } },
      "unavailable",
      "It is not known whether the topic went live",
    ],
    [
      "the connection is cut",
      "reset",
      "unavailable",
      "It is not known whether the topic went live",
    ],
    [
      "the token is refused",
      { status: 401, body: { error: "no" } },
      "bad-token",
      "Nothing was changed.",
    ],
    [
      "the site shows the login page",
      "html",
      "not-signed-in",
      "Nothing was changed.",
    ],
  ];

  it.each(faults)("%s", async (_name, reaction, kind, says) => {
    await world.repo.addTopic(sampleTopic());
    world.fake.fail("/api/owner/topics/publish", reaction);
    const error = await failureOf(publishTopic(deps(), "java-patterns"));
    expect(error.kind).toBe(kind);
    expect(error.message).toContain(says);
    expect(stored()).toBeUndefined();
  });
});
