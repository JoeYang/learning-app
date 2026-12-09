import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { answerEvent, idN, minutesPast9 } from "./testing/events";
import { deckManifest, quizManifest } from "./testing/items";
import { call, useServer } from "./testing/mcp";
import { sampleTopic } from "./testing/topics";
import { useWorld } from "./testing/world";

const world = useWorld();
const connect = useServer(world);

describe("the tools", () => {
  it("are nine, each with a title, a description and an input schema", async () => {
    const { tools } = await (await connect()).listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "get_feed",
      "list_items",
      "list_topics",
      "publish_item",
      "publish_topic",
      "retire_item",
      "retire_topic",
      "set_feed",
      "sync_results",
    ]);
    for (const tool of tools) {
      expect(tool.title).toBeTruthy();
      expect(tool.description?.length).toBeGreaterThan(40);
      expect(tool.inputSchema.type).toBe("object");
    }
  });

  it("say which of them only read, and which may destroy", async () => {
    const { tools } = await (await connect()).listTools();
    const hints = Object.fromEntries(
      tools.map((tool) => [
        tool.name,
        [tool.annotations?.readOnlyHint, tool.annotations?.destructiveHint],
      ]),
    );
    expect(hints).toEqual({
      sync_results: [false, false],
      get_feed: [true, false],
      list_items: [true, false],
      set_feed: [false, true],
      publish_item: [false, false],
      retire_item: [false, true],
      list_topics: [true, false],
      publish_topic: [false, false],
      retire_topic: [false, true],
    });
  });

  it("take the inputs of packages/schema", async () => {
    const { tools } = await (await connect()).listTools();
    const input = (name: string) =>
      tools.find((tool) => tool.name === name)?.inputSchema;
    expect(Object.keys(input("set_feed")?.properties ?? {})).toEqual([
      "version",
      "entries",
    ]);
    expect(input("set_feed")?.required).toEqual(["version", "entries"]);
    expect(Object.keys(input("list_items")?.properties ?? {})).toEqual([
      "track",
    ]);
    expect(input("publish_item")?.required).toEqual(["folder"]);
    expect(input("retire_item")?.required).toEqual(["id"]);
    expect(input("retire_topic")?.required).toEqual(["id"]);
    expect(input("list_topics")?.required).toBeUndefined();
    expect(input("publish_topic")?.required).toEqual(["id"]);
    expect(input("sync_results")?.required).toBeUndefined();
  });
});

describe("each tool works against the fake site", () => {
  it("sync_results writes the events and says so", async () => {
    world.fake.store.events.push(
      answerEvent({ id: idN(1), received: minutesPast9(1) }),
    );
    const client = await connect();
    const first = await call(client, "sync_results");
    expect(first.isError).toBe(false);
    expect(first.text).toContain("1 new event → results/events.jsonl");
    const second = await call(client, "sync_results");
    expect(second.text).toContain("0 new events");
    const text = await readFile(world.repo.paths.resultsFile, "utf8");
    expect(text.split("\n").filter(Boolean)).toHaveLength(1);
  });

  it("get_feed and set_feed read and replace the feed", async () => {
    const { fake, repo } = world;
    const manifest = quizManifest();
    await repo.addItem(manifest);
    fake.store.items.set(manifest.id, {
      manifest,
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
    const client = await connect();
    expect((await call(client, "get_feed")).text).toContain("version 0");
    const entries = [
      { item: "java-observer-1", rank: 1, why: "Start here.", warmup: [] },
    ];
    const set = await call(client, "set_feed", { version: 0, entries });
    expect(set.isError).toBe(false);
    expect(set.text).toContain("version 1");
    expect((await call(client, "get_feed")).text).toContain(
      "1. java-observer-1: Start here.",
    );
  });

  it("list_items lists what is published, and a track keeps some", async () => {
    const { fake } = world;
    for (const manifest of [
      quizManifest(),
      quizManifest({ id: "rust-1", track: "Rust" }),
    ]) {
      fake.store.items.set(manifest.id, {
        manifest,
        publishedAt: minutesPast9(0),
        retiredAt: null,
      });
    }
    const client = await connect();
    expect((await call(client, "list_items")).text).toContain("2 items:");
    const rust = await call(client, "list_items", { track: "Rust" });
    expect(rust.text).toContain('1 item in the track "Rust":');
  });

  it("publish_item publishes a quiz, and a deck with its file", async () => {
    const { fake, repo } = world;
    await repo.addItem(quizManifest());
    await repo.addItem(deckManifest(), { "deck.html": "<p>deck</p>" });
    const client = await connect();
    const quiz = await call(client, "publish_item", {
      folder: "content/java-observer-1",
    });
    expect(quiz.text).toContain("Published java-observer-1 version 1");
    const deck = await call(client, "publish_item", {
      folder: "content/java-observer-deck",
    });
    expect(deck.text).toContain("Uploaded deck.html");
    expect(fake.store.items.size).toBe(2);
  });

  it("publish_item answers the FAIL lines, as an error, and sends nothing, when the check fails", async () => {
    await world.repo.addItem(quizManifest());
    const client = await connect({
      checkItem: () =>
        Promise.resolve({
          ok: false,
          problems: [{ check: "manifest", message: "the title is blank" }],
        }),
    });
    const result = await call(client, "publish_item", {
      folder: "content/java-observer-1",
    });
    expect(result.isError).toBe(true);
    expect(result.text).toContain("FAIL manifest: the title is blank");
    expect(world.fake.requests).toEqual([]);
  });

  it("retire_item retires an item", async () => {
    const manifest = quizManifest();
    world.fake.store.items.set(manifest.id, {
      manifest,
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
    const result = await call(await connect(), "retire_item", {
      id: "java-observer-1",
    });
    expect(result.isError).toBe(false);
    expect(result.text).toContain("Retired java-observer-1");
  });

  it("list_topics lists the live topics, and retire_topic retires one", async () => {
    const topic = sampleTopic();
    world.fake.store.topics.set(topic.id, {
      topic,
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
    const client = await connect();
    const listed = await call(client, "list_topics");
    expect(listed.isError).toBe(false);
    expect(listed.text).toContain("java-patterns v1, phone");
    const retired = await call(client, "retire_topic", { id: topic.id });
    expect(retired.text).toContain("Retired the topic java-patterns");
    expect((await call(client, "list_topics")).text).toBe(
      "No topics are published yet.",
    );
  });

  it("publish_topic publishes content/topics/<id>.json", async () => {
    for (const manifest of [quizManifest(), deckManifest()]) {
      world.fake.store.items.set(manifest.id, {
        manifest,
        publishedAt: minutesPast9(0),
        retiredAt: null,
      });
    }
    await world.repo.addTopic(sampleTopic());
    const result = await call(await connect(), "publish_topic", {
      id: "java-patterns",
    });
    expect(result.isError).toBe(false);
    expect(result.text).toContain(
      "Published the topic java-patterns version 1",
    );
    expect(world.fake.store.topics.get("java-patterns")?.retiredAt).toBeNull();
  });

  it("publish_topic refuses an id that is not a slug, and reads and sends nothing", async () => {
    const result = await call(await connect(), "publish_topic", {
      id: "../../etc/passwd",
    });
    expect(result.isError).toBe(true);
    expect(world.fake.requests).toEqual([]);
  });

  it("retire_topic refuses an id that is not a slug, and sends nothing", async () => {
    const result = await call(await connect(), "retire_topic", { id: "../x" });
    expect(result.isError).toBe(true);
    expect(world.fake.requests).toEqual([]);
  });
});
