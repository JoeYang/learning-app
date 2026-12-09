import { describe, expect, it } from "vitest";
import { ownerRequest, ownerWorld } from "../testing/owner-world";
import { sampleManifest, sampleQuiz, sampleTopic } from "../testing/sample";
import { PUBLISH_TOPIC_PATH, postPublishTopic } from "./topics";

type World = ReturnType<typeof ownerWorld>;

const published = "2026-12-04T08:00:00.000Z";

/** Live items a-1 to d-1, and the retired item old-1. */
async function seeded(): Promise<World> {
  const w = ownerWorld();
  for (const id of ["a-1", "b-1", "c-1", "d-1", "old-1"]) {
    await w.store.putLiveItem(sampleManifest({ id }), published);
  }
  await w.store.retireItem("old-1", published);
  return w;
}

/** A topic of the ids given, one phase for each list. */
const topicOf = (id: string, phases: string[][], version = 1) =>
  sampleTopic({
    id,
    version,
    phases: phases.map((items, n) => ({ title: `Phase ${String(n)}`, items })),
  });

const publish = (w: World, topic: unknown) =>
  postPublishTopic(
    ownerRequest("POST", PUBLISH_TOPIC_PATH, { body: { topic } }),
    w.deps,
  );

/** Every TOPIC row of the table, to show that a refusal wrote nothing. */
const topicRows = (w: World) =>
  structuredClone([...w.fake.rows].filter(([key]) => key.startsWith("TOPIC|")));

describe("POST /api/owner/topics/publish: the items a topic lists", () => {
  it("refuses an item that was never published, by its place, and writes nothing", async () => {
    const w = await seeded();
    const answer = await publish(
      w,
      topicOf("t-1", [["a-1"], ["b-1", "ghost-1"]]),
    );
    expect(answer).toEqual({
      status: 400,
      body: {
        error:
          'the topic has 1 problem; the first is phases.1.items.1: no published item "ghost-1"',
        problems: ['phases.1.items.1: no published item "ghost-1"'],
      },
    });
    expect(topicRows(w)).toEqual([]);
  });

  it("refuses a retired item", async () => {
    const w = await seeded();
    const answer = await publish(w, topicOf("t-1", [["a-1", "old-1"]]));
    expect(answer.status).toBe(400);
    expect(answer.body).toMatchObject({
      problems: ['phases.0.items.1: the item "old-1" is retired'],
    });
    expect(topicRows(w)).toEqual([]);
  });

  it("refuses an item that is already in another live topic, and names that topic", async () => {
    const w = await seeded();
    expect((await publish(w, topicOf("first", [["a-1", "b-1"]]))).status).toBe(
      200,
    );
    const before = topicRows(w);
    const answer = await publish(w, topicOf("second", [["c-1"], ["b-1"]]));
    expect(answer.status).toBe(400);
    expect(answer.body).toMatchObject({
      problems: [
        'phases.1.items.0: the item "b-1" is in the live topic "first"',
      ],
    });
    expect(topicRows(w)).toEqual(before);
  });

  it("takes an item of a retired topic: retiring a topic frees its items", async () => {
    const w = await seeded();
    await publish(w, topicOf("first", [["a-1"]]));
    await w.store.retireTopic("first", published);
    expect((await publish(w, topicOf("second", [["a-1"]]))).status).toBe(200);
  });

  it("does not count the topic's own items: a new version may keep them, move them and add more", async () => {
    const w = await seeded();
    await publish(w, topicOf("t-1", [["a-1", "b-1"]]));
    const answer = await publish(
      w,
      topicOf("t-1", [["b-1"], ["a-1", "c-1"]], 2),
    );
    expect(answer.status).toBe(200);
  });

  it("frees the items a new version leaves out", async () => {
    const w = await seeded();
    await publish(w, topicOf("t-1", [["a-1", "b-1"]]));
    await publish(w, topicOf("t-1", [["a-1"]], 2));
    expect((await publish(w, topicOf("t-2", [["b-1"]]))).status).toBe(200);
  });

  it("names every problem in the order of the topic, each kind once where it is", async () => {
    const w = await seeded();
    await publish(w, topicOf("first", [["d-1"]]));
    const answer = await publish(
      w,
      topicOf("t-1", [
        ["ghost-1", "a-1"],
        ["d-1", "old-1"],
      ]),
    );
    expect(answer.body).toMatchObject({
      problems: [
        'phases.0.items.0: no published item "ghost-1"',
        'phases.1.items.0: the item "d-1" is in the live topic "first"',
        'phases.1.items.1: the item "old-1" is retired',
      ],
    });
  });

  it("lists 20 problems and counts the rest", async () => {
    const w = await seeded();
    const ghosts = Array.from({ length: 25 }, (_, n) => `ghost-${String(n)}`);
    const answer = await publish(w, topicOf("t-1", [ghosts]));
    const body = answer.body as { error: string; problems: string[] };
    expect(body.error).toContain("the topic has 25 problems");
    expect(body.problems).toHaveLength(21);
    expect(body.problems.at(-1)).toBe("and 5 more");
  });

  it("checks the items before the version: a bad topic at an old version is a 400", async () => {
    const w = await seeded();
    await publish(w, topicOf("t-1", [["a-1"]], 3));
    const answer = await publish(w, topicOf("t-1", [["ghost-1"]], 2));
    expect(answer.status).toBe(400);
  });

  it("is a 503 and writes nothing when the table fails while the items or the topics are read", async () => {
    for (const failAfter of [0, 1]) {
      const w = await seeded();
      w.fake.failAfter = failAfter;
      const answer = await publish(w, topicOf("t-1", [["a-1"]]));
      expect(answer.status).toBe(503);
      w.fake.failAfter = undefined;
      expect(topicRows(w)).toEqual([]);
    }
  });

  it("takes the items of the sample topic once they are live", async () => {
    const w = ownerWorld();
    await w.store.putLiveItem(sampleManifest(), published);
    await w.store.putLiveItem(sampleQuiz(), published);
    expect((await publish(w, sampleTopic())).status).toBe(200);
  });
});
