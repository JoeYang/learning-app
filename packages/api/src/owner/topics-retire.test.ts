import { retireAnswerSchema } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import {
  breakTable,
  now,
  ownerRequest,
  ownerWorld,
  putTopic,
} from "../testing/owner-world";
import { sampleManifest, sampleQuiz, sampleTopic } from "../testing/sample";
import {
  PUBLISH_TOPIC_PATH,
  RETIRE_TOPIC_PATH,
  postPublishTopic,
  postRetireTopic,
} from "./topics";

type World = ReturnType<typeof ownerWorld>;

const published = "2026-12-04T08:00:00.000Z";

/** The sample topic live, with the two items it lists. */
async function seeded(): Promise<World> {
  const w = ownerWorld();
  await w.store.putLiveItem(sampleManifest(), published);
  await w.store.putLiveItem(sampleQuiz(), published);
  await putTopic(w.store, sampleTopic(), published);
  return w;
}

const retire = (w: World, body: Record<string, unknown> | undefined) =>
  postRetireTopic(
    ownerRequest("POST", RETIRE_TOPIC_PATH, body === undefined ? {} : { body }),
    w.deps,
  );

describe("POST /api/owner/topics/retire", () => {
  it("retires the topic: it leaves the app's list, and is kept with the time of the request", async () => {
    const w = await seeded();
    const answer = await retire(w, { id: "java-patterns" });
    expect(answer.status).toBe(200);
    expect(retireAnswerSchema.parse(answer.body)).toEqual({
      id: "java-patterns",
      retired: true,
    });
    expect(await w.study.listTopics()).toEqual([]);
    expect((await w.store.readTopic("java-patterns"))?.retiredAt).toBe(
      now.toISOString(),
    );
  });

  it("leaves the items live, and frees them for another topic", async () => {
    const w = await seeded();
    const items = await w.study.listItems();
    await retire(w, { id: "java-patterns" });
    expect(await w.study.listItems()).toEqual(items);
    const other = sampleTopic({ id: "another" });
    const answer = await postPublishTopic(
      ownerRequest("POST", PUBLISH_TOPIC_PATH, { body: { topic: other } }),
      w.deps,
    );
    expect(answer.status).toBe(200);
  });

  it("answers the same for a topic that is already retired, and keeps its first time", async () => {
    const w = await seeded();
    await w.store.retireTopic("java-patterns", published);
    const answer = await retire(w, { id: "java-patterns" });
    expect(answer).toEqual({
      status: 200,
      body: { id: "java-patterns", retired: true },
    });
    expect((await w.store.readTopic("java-patterns"))?.retiredAt).toBe(
      published,
    );
  });

  it("is a 404 for a topic that is not there, even when an item has that id, and writes nothing", async () => {
    const w = await seeded();
    for (const id of ["ghost-1", "java-observer-1"]) {
      const answer = await retire(w, { id });
      expect(answer).toEqual({
        status: 404,
        body: { error: `there is no topic ${id}` },
      });
      expect(w.fake.rows.has(`TOPIC|${id}`)).toBe(false);
    }
    expect((await w.store.readItem("java-observer-1"))?.retiredAt).toBeNull();
  });

  it.each([
    ["no body", undefined],
    ["no id", {}],
    ["an id that is not a slug", { id: "../java-patterns" }],
    ["an unknown key", { id: "java-patterns", hard: true }],
  ])(
    "refuses %s with a 400, and reads and writes nothing",
    async (_name, body) => {
      const w = await seeded();
      w.fake.sent.length = 0;
      const answer = await retire(w, body);
      expect(answer.status).toBe(400);
      expect(JSON.stringify(answer.body)).toContain('send {\\"id\\": <topic>}');
      expect(w.fake.sent).toEqual([]);
    },
  );

  it("tries again when the topics revision refused the write, and is a 409 after the third time", async () => {
    const w = await seeded();
    w.fake.sent.length = 0;
    w.fake.cancelTransactions = [
      { Code: "None" },
      { Code: "ConditionalCheckFailed" },
    ];
    const answer = await retire(w, { id: "java-patterns" });
    expect(answer.status).toBe(409);
    expect(
      w.fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toHaveLength(3);
  });

  it("is a 503 after one try, and the topic stays live, when the table throttles the transaction", async () => {
    const w = await seeded();
    w.fake.sent.length = 0;
    w.fake.cancelTransactions = [{ Code: "ThrottlingError" }, { Code: "None" }];
    const answer = await retire(w, { id: "java-patterns" });
    expect(answer.status).toBe(503);
    expect(
      w.fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toHaveLength(1);
    w.fake.cancelTransactions = undefined;
    expect((await w.study.listTopics()).map((t) => t.topic.id)).toEqual([
      "java-patterns",
    ]);
  });

  it("is a 409 that says to try again when the topics keep changing under it, and the topic stays live", async () => {
    const w = await seeded();
    w.store.retireTopic = () => Promise.resolve("conflict" as const);
    const answer = await retire(w, { id: "java-patterns" });
    expect(answer).toEqual({
      status: 409,
      body: {
        error:
          "the topics kept changing while java-patterns was being retired, and nothing was changed; try again",
      },
    });
    expect((await w.study.listTopics()).map((t) => t.topic.id)).toEqual([
      "java-patterns",
    ]);
  });

  it.each([
    ["at the read", 0],
    ["at the write", 2],
  ])(
    "is a 503 when the table fails %s, and the topic stays live",
    async (_name, failAfter) => {
      const w = await seeded();
      if (failAfter === 0) {
        breakTable(w.fake);
      } else {
        w.fake.failAfter = failAfter;
      }
      const answer = await retire(w, { id: "java-patterns" });
      expect(answer.status).toBe(503);
      w.fake.failWith = undefined;
      w.fake.failAfter = undefined;
      expect((await w.study.listTopics()).map((t) => t.topic.id)).toEqual([
        "java-patterns",
      ]);
    },
  );
});
