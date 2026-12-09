import { topicsIndexSchema, type TopicsIndex } from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { FakeDynamo } from "./testing/fake-dynamo";
import { sampleManifest, sampleTopic } from "./testing/sample";
import { getTopics } from "./topics";

const table = "study-site";

function setup() {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  const store = new DynamoStore(fake, table, log);
  return { fake, log, get: () => getTopics({ store, log }) };
}

/** A topic as the owner API writes it on publish. */
function setTopic(
  fake: FakeDynamo,
  id: string,
  publishedAt = "2026-12-04T08:00:00.000Z",
  retired?: boolean,
): void {
  fake.rows.set(`TOPIC|${id}`, {
    pk: { S: "TOPIC" },
    sk: { S: id },
    topic: { S: JSON.stringify(sampleTopic({ id })) },
    publishedAt: { S: publishedAt },
    version: { N: "1" },
    ...(retired === undefined ? {} : { retired: { BOOL: retired } }),
  });
}

const idsOf = (body: Record<string, unknown>) =>
  (body as TopicsIndex).topics.map((entry) => entry.topic.id);

describe("GET /api/topics", () => {
  it("answers an empty list when no topic has been published", async () => {
    const { get } = setup();
    const answer = await get();
    expect([answer.status, answer.body]).toEqual([200, { topics: [] }]);
  });

  it("answers each topic whole, with the time it was published, in the shape the schema defines", async () => {
    const { fake, get } = setup();
    setTopic(fake, "t-1", "2026-12-05T08:00:00.000Z");
    const answer = await get();
    expect(answer.body).toEqual({
      topics: [
        {
          topic: sampleTopic({ id: "t-1" }),
          publishedAt: "2026-12-05T08:00:00.000Z",
        },
      ],
    });
    expect(topicsIndexSchema.safeParse(answer.body).success).toBe(true);
  });

  it("lists by the moment each was published, and then by id", async () => {
    const { fake, get } = setup();
    setTopic(fake, "c-1", "2026-12-04T08:00:00.000Z");
    setTopic(fake, "a-1", "2026-12-06T08:00:00.000Z");
    setTopic(fake, "b-2", "2026-12-05T08:00:00.000Z");
    setTopic(fake, "b-1", "2026-12-05T08:00:00Z");
    expect(idsOf((await get()).body)).toEqual(["c-1", "b-1", "b-2", "a-1"]);
  });

  it("leaves out a retired topic, and keeps one that is not", async () => {
    const { fake, get } = setup();
    setTopic(fake, "a-1", undefined, true);
    setTopic(fake, "b-1", undefined, false);
    setTopic(fake, "c-1");
    expect(idsOf((await get()).body)).toEqual(["b-1", "c-1"]);
  });

  it("lists every topic when they come in pages, and no item, feed or event", async () => {
    const { fake, get } = setup();
    fake.pageSize = 2;
    for (const id of ["a-1", "b-1", "c-1", "d-1", "e-1"]) {
      setTopic(fake, id);
    }
    fake.rows.set("ITEM|x-1", {
      pk: { S: "ITEM" },
      sk: { S: "x-1" },
      manifest: { S: JSON.stringify(sampleManifest({ id: "x-1" })) },
      publishedAt: { S: "2026-12-04T08:00:00.000Z" },
    });
    expect(idsOf((await get()).body)).toEqual([
      "a-1",
      "b-1",
      "c-1",
      "d-1",
      "e-1",
    ]);
    expect(fake.sent.filter((name) => name === "QueryCommand")).toHaveLength(3);
  });

  it.each([
    ["a topic that is not JSON", { topic: { S: "{oops" } }],
    ["a topic that fails the schema", { topic: { S: '{"id":"bad-1"}' } }],
    [
      "a topic of another id",
      { topic: { S: JSON.stringify(sampleTopic({ id: "other-1" })) } },
    ],
    ["a time that is not a time", { publishedAt: { S: "yesterday" } }],
  ])(
    "leaves out %s, logs its id, and still answers the rest",
    async (_name, over) => {
      const { fake, get, log } = setup();
      setTopic(fake, "good-1");
      fake.rows.set("TOPIC|bad-1", {
        pk: { S: "TOPIC" },
        sk: { S: "bad-1" },
        topic: { S: JSON.stringify(sampleTopic({ id: "bad-1" })) },
        publishedAt: { S: "2026-12-04T08:00:00.000Z" },
        ...over,
      });
      const answer = await get();
      expect(answer.status).toBe(200);
      expect(idsOf(answer.body)).toEqual(["good-1"]);
      expect(String(log.mock.calls[0]?.[0])).toContain("bad-1");
    },
  );
});

describe("GET /api/topics when the store fails", () => {
  it.each([
    ["at the first page", undefined],
    ["at a later page", 1],
  ])("is a 503 %s, and says nothing of the fault", async (_name, failAfter) => {
    const { fake, get, log } = setup();
    for (const id of ["a-1", "b-1", "c-1"]) {
      setTopic(fake, id);
    }
    fake.pageSize = 1;
    fake.failWith = new Error("connect ECONNREFUSED");
    fake.failAfter = failAfter;
    const answer = await get();
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(log).toHaveBeenCalledWith(
      "the study store failed",
      expect.anything(),
    );
  });
});
