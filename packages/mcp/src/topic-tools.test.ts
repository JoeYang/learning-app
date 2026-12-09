import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listTopics, retireTopic } from "./topic-tools";
import { FakeApi } from "./testing/fake-api";
import { clientFor, failureOf } from "./testing/harness";
import { sampleTopic } from "./testing/topics";

let fake: FakeApi;
beforeEach(async () => {
  fake = await FakeApi.start();
});
afterEach(async () => {
  await fake.close();
});

const client = () => clientFor(fake);

function store(
  topic: ReturnType<typeof sampleTopic>,
  publishedAt = "2026-12-04T09:00:00.000Z",
  retiredAt: string | null = null,
): void {
  fake.store.topics.set(topic.id, { topic, publishedAt, retiredAt });
}

describe("listTopics", () => {
  it("says that there is no topic before one is published", async () => {
    expect(await listTopics(client())).toBe("No topics are published yet.");
  });

  it("lists each live topic with its version, screen, title and phases, and no retired one", async () => {
    store(sampleTopic({ version: 2 }));
    store(
      sampleTopic({
        id: "italian",
        title: "Italian at the table",
        screen: "desktop",
        phases: [{ title: "Ordering", items: ["it-1", "it-2"] }],
      }),
      "2026-12-05T09:00:00.000Z",
    );
    store(sampleTopic({ id: "old" }), undefined, "2026-12-06T09:00:00.000Z");
    expect((await listTopics(client())).split("\n")).toEqual([
      "2 live topics:",
      'java-patterns v2, phone, "Java design patterns", published 2026-12-04; 2 phases, 2 items',
      "  1. The quiz: java-observer-1",
      "  2. The slides: java-observer-deck",
      'italian v1, desktop, "Italian at the table", published 2026-12-05; 1 phase, 2 items',
      "  1. Ordering: it-1, it-2",
    ]);
    expect(fake.requestsTo("/api/owner/topics")).toHaveLength(1);
  });

  it("passes on a fault of the site", async () => {
    fake.fail("/api/owner/topics", { status: 503, body: { error: "down" } });
    expect((await failureOf(listTopics(client()))).kind).toBe("unavailable");
  });

  it("says that the site answered what the API does not document", async () => {
    fake.fail("/api/owner/topics", { status: 200, body: { topics: [{}] } });
    expect((await failureOf(listTopics(client()))).kind).toBe("unexpected");
  });
});

describe("retireTopic", () => {
  it("retires a topic and says that its items are kept and free", async () => {
    store(sampleTopic());
    const text = await retireTopic(client(), "java-patterns");
    expect(text).toContain("Retired the topic java-patterns");
    expect(text).toContain("items are kept");
    expect(fake.store.topics.get("java-patterns")?.retiredAt).not.toBeNull();
  });

  it("says no topic <id> on a 404", async () => {
    const error = await failureOf(retireTopic(client(), "no-such-topic"));
    expect(error.kind).toBe("not-found");
    expect(error.message).toBe("no topic no-such-topic");
  });

  it.each(["", "Bad Id", "../java-patterns", "a".repeat(65)])(
    "refuses the id %j before it calls the API",
    async (id) => {
      const error = await failureOf(retireTopic(client(), id));
      expect(error.kind).toBe("rejected");
      expect(error.message).toContain("nothing was sent");
      expect(fake.requests).toEqual([]);
    },
  );

  it("passes on a fault of the site, and does not retire", async () => {
    store(sampleTopic());
    fake.fail("/api/owner/topics/retire", "reset");
    const error = await failureOf(retireTopic(client(), "java-patterns"));
    expect(error.kind).toBe("unavailable");
    expect(fake.store.topics.get("java-patterns")?.retiredAt).toBeNull();
  });
});
