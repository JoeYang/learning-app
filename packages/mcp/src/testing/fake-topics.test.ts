import { createHash } from "node:crypto";
import {
  OWNER_TOKEN_HEADER,
  publishTopicAnswerSchema,
  topicsIndexSchema,
  type Topic,
} from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeApi } from "./fake-api";
import { quizManifest } from "./items";
import { sampleTopic } from "./topics";

let fake: FakeApi;
beforeEach(async () => {
  fake = await FakeApi.start();
  for (const id of ["a-1", "b-1"]) {
    fake.store.items.set(id, {
      manifest: quizManifest({ id }),
      publishedAt: "2026-12-04T09:00:00.000Z",
      retiredAt: null,
    });
  }
});
afterEach(async () => {
  await fake.stop();
});

const headers = () => ({
  cookie: Object.entries(fake.cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; "),
  [OWNER_TOKEN_HEADER]: fake.token,
});

async function call(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<{ status: number; body: unknown }> {
  const text = body === undefined ? undefined : JSON.stringify(body);
  const response = await fetch(`${fake.url}${path}`, {
    method,
    headers: {
      ...headers(),
      ...(text === undefined
        ? {}
        : {
            "content-type": "application/json",
            "x-amz-content-sha256": createHash("sha256")
              .update(text)
              .digest("hex"),
          }),
    },
    ...(text === undefined ? {} : { body: text }),
  });
  return { status: response.status, body: await response.json() };
}

const publish = (topic: Topic) =>
  call("POST", "/api/owner/topics/publish", { topic });

describe("the fake's topic routes", () => {
  it("publishes a topic, lists it, and retires it, as the API does", async () => {
    const topic = sampleTopic({ phases: [{ title: "One", items: ["a-1"] }] });
    const published = await publish(topic);
    expect(publishTopicAnswerSchema.parse(published.body).version).toBe(1);
    const list = await call("GET", "/api/owner/topics");
    expect(topicsIndexSchema.parse(list.body).topics[0]?.topic).toEqual(topic);
    expect(
      (await call("POST", "/api/owner/topics/retire", { id: topic.id })).body,
    ).toEqual({ id: topic.id, retired: true });
    expect((await call("GET", "/api/owner/topics")).body).toEqual({
      topics: [],
    });
  });

  it("refuses the same version with a 409, a ghost item with a 400, and a topic that is not there with a 404", async () => {
    const topic = sampleTopic({ phases: [{ title: "One", items: ["a-1"] }] });
    await publish(topic);
    expect(await publish(topic)).toMatchObject({
      status: 409,
      body: { version: 1 },
    });
    const ghost = sampleTopic({
      id: "other",
      phases: [{ title: "One", items: ["ghost-1", "a-1"] }],
    });
    expect(await publish(ghost)).toMatchObject({
      status: 400,
      body: {
        problems: [
          'phases.0.items.0: no published item "ghost-1"',
          'phases.0.items.1: the item "a-1" is in the live topic "java-patterns"',
        ],
      },
    });
    expect(
      (await call("POST", "/api/owner/topics/retire", { id: "nope" })).status,
    ).toBe(404);
  });

  it("refuses to retire an item that a live topic lists, and names the topic", async () => {
    await publish(sampleTopic({ phases: [{ title: "One", items: ["a-1"] }] }));
    expect(
      await call("POST", "/api/owner/retire", { id: "a-1" }),
    ).toMatchObject({ status: 409, body: { topics: ["java-patterns"] } });
    expect(fake.store.items.get("a-1")?.retiredAt).toBeNull();
    expect(
      (await call("POST", "/api/owner/retire", { id: "b-1" })).status,
    ).toBe(200);
  });
});

describe("the fake's topic routes, with calls at the same moment", () => {
  /** The live topics that list an item. */
  const holders = (item: string) =>
    [...fake.store.topics.values()].filter(
      ({ topic, retiredAt }) =>
        retiredAt === null &&
        topic.phases.some((phase) => phase.items.includes(item)),
    );

  it("publishes one of two topics that list the same item at once", async () => {
    const answers = await Promise.all([
      publish(
        sampleTopic({ id: "one", phases: [{ title: "A", items: ["a-1"] }] }),
      ),
      publish(
        sampleTopic({ id: "two", phases: [{ title: "A", items: ["a-1"] }] }),
      ),
    ]);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 400]);
    expect(holders("a-1")).toHaveLength(1);
  });

  it("lets one of a topic publish and a retire of its item at once win", async () => {
    const answers = await Promise.all([
      publish(sampleTopic({ phases: [{ title: "A", items: ["a-1"] }] })),
      call("POST", "/api/owner/retire", { id: "a-1" }),
    ]);
    expect(answers.filter((a) => a.status === 200)).toHaveLength(1);
    const retired = fake.store.items.get("a-1")?.retiredAt !== null;
    expect(retired && holders("a-1").length > 0).toBe(false);
  });
});
