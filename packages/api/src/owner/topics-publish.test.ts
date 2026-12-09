import { publishTopicAnswerSchema } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import {
  breakTable,
  now,
  ownerRequest,
  ownerWorld,
} from "../testing/owner-world";
import { sampleManifest, sampleQuiz, sampleTopic } from "../testing/sample";
import { PUBLISH_TOPIC_PATH, postPublishTopic } from "./topics";

type World = ReturnType<typeof ownerWorld>;

const published = "2026-12-04T08:00:00.000Z";

/** The two items that the sample topic lists, both live. */
async function seeded(): Promise<World> {
  const w = ownerWorld();
  await w.store.putLiveItem(sampleManifest(), published);
  await w.store.putLiveItem(sampleQuiz(), published);
  return w;
}

const publish = (w: World, body: Record<string, unknown> | undefined) =>
  postPublishTopic(
    ownerRequest(
      "POST",
      PUBLISH_TOPIC_PATH,
      body === undefined ? {} : { body },
    ),
    w.deps,
  );

/** Every TOPIC row of the table, to show that a refusal wrote nothing. */
const topicRows = (w: World) =>
  structuredClone([...w.fake.rows].filter(([key]) => key.startsWith("TOPIC|")));

describe("POST /api/owner/topics/publish", () => {
  it("makes a new topic live at the time of the request: it is in the app's list", async () => {
    const w = await seeded();
    const topic = sampleTopic({ version: 1 });
    const answer = await publish(w, { topic });
    expect(answer.status).toBe(200);
    expect(publishTopicAnswerSchema.parse(answer.body)).toEqual({
      id: topic.id,
      version: 1,
      publishedAt: now.toISOString(),
    });
    expect(await w.study.listTopics()).toEqual([
      { topic, publishedAt: now.toISOString() },
    ]);
  });

  it("replaces the live version with a higher one", async () => {
    const w = await seeded();
    await publish(w, { topic: sampleTopic({ version: 1 }) });
    const v4 = sampleTopic({ version: 4, title: "Patterns, again" });
    expect((await publish(w, { topic: v4 })).status).toBe(200);
    expect((await w.study.listTopics()).map((t) => t.topic)).toEqual([v4]);
  });

  it.each([
    ["the same version", 3],
    ["a lower version", 2],
  ])(
    "refuses %s with a 409 that says the stored version, and changes nothing",
    async (_name, version) => {
      const w = await seeded();
      await publish(w, { topic: sampleTopic({ version: 3 }) });
      const before = topicRows(w);
      const answer = await publish(w, { topic: sampleTopic({ version }) });
      expect(answer.status).toBe(409);
      expect(answer.body).toEqual({
        error: `version ${String(version)} of java-patterns is not above 3, the version that is stored; publish a higher version`,
        version: 3,
      });
      expect(topicRows(w)).toEqual(before);
    },
  );

  it("brings a retired topic back at a higher version, and refuses its own version", async () => {
    const w = await seeded();
    await publish(w, { topic: sampleTopic({ version: 2 }) });
    await w.store.retireTopic("java-patterns", published);
    expect(
      (await publish(w, { topic: sampleTopic({ version: 2 }) })).status,
    ).toBe(409);
    expect(await w.study.listTopics()).toEqual([]);
    expect(
      (await publish(w, { topic: sampleTopic({ version: 3 }) })).status,
    ).toBe(200);
    expect((await w.study.listTopics()).map((t) => t.topic.version)).toEqual([
      3,
    ]);
  });

  it.each([
    ["no body", undefined, "topic"],
    ["no topic", {}, "topic"],
    ["a topic that is not an object", { topic: "java-patterns" }, "topic"],
    [
      "a version of 0",
      { topic: { ...sampleTopic(), version: 0 } },
      "topic.version",
    ],
    [
      "an item twice",
      {
        topic: {
          ...sampleTopic(),
          phases: [{ title: "Twice", items: ["a-1", "a-1"] }],
        },
      },
      "topic.phases.0.items.1",
    ],
    ["an unknown key", { topic: sampleTopic(), force: true }, "force"],
  ])(
    "refuses %s with a 400 that says where, and reads and writes nothing",
    async (_name, body, where) => {
      const w = await seeded();
      w.fake.sent.length = 0;
      const answer = await publish(w, body);
      expect(answer.status).toBe(400);
      const { error } = answer.body as { error: string };
      expect(error).toContain('send {"topic": {...}}');
      expect(error).toContain(where);
      expect(w.fake.sent).toEqual([]);
    },
  );

  it("is a 503 when the table is down, says nothing of the fault, and writes nothing", async () => {
    const w = await seeded();
    breakTable(w.fake);
    const answer = await publish(w, { topic: sampleTopic() });
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(w.log).toHaveBeenCalledWith(
      "the study store failed",
      expect.anything(),
    );
    w.fake.failWith = undefined;
    expect(topicRows(w)).toEqual([]);
  });
});
