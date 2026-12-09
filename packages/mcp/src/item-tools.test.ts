import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listItems, retireItem } from "./item-tools";
import {
  answerEvent,
  doneEvent,
  ratingEvent,
  resetEvent,
} from "./testing/events";
import { FakeApi } from "./testing/fake-api";
import { clientFor, failureOf } from "./testing/harness";
import { deckManifest, quizManifest } from "./testing/items";
import { sampleTopic } from "./testing/topics";

let fake: FakeApi;
beforeEach(async () => {
  fake = await FakeApi.start();
});
afterEach(async () => {
  await fake.close();
});

const client = () => clientFor(fake);

function publish(
  manifest: ReturnType<typeof quizManifest>,
  retiredAt: string | null = null,
): void {
  fake.store.items.set(manifest.id, {
    manifest,
    publishedAt: "2026-12-01T10:00:00.000Z",
    retiredAt,
  });
}

describe("listItems", () => {
  it("says that there is no item before one is published", async () => {
    expect(await listItems(client(), {})).toBe("No items are published yet.");
  });

  it("lists each item with its kind, track, version, state, times and scores", async () => {
    publish(quizManifest({ version: 2 }));
    publish(deckManifest(), "2026-12-03T08:00:00.000Z");
    fake.store.events.push(
      answerEvent({
        received: "2026-12-02T09:00:00.000Z",
        correct: true,
        firstTry: true,
      }),
      answerEvent({
        received: "2026-12-02T09:01:00.000Z",
        correct: false,
        firstTry: false,
      }),
      doneEvent({ received: "2026-12-02T09:05:00.000Z" }),
      ratingEvent({ received: "2026-12-02T09:06:00.000Z", rating: "too-easy" }),
    );
    const lines = (await listItems(client(), {})).split("\n");
    expect(lines[0]).toBe("2 items:");
    expect(lines[1]).toBe(
      "java-observer-1 v2 quiz, track Java design patterns, live; published 2026-12-01; studied 2026-12-02 to 2026-12-02; answers 2, correct 1, first-try 1, sessions 1, done 1, last rating too-easy",
    );
    expect(lines[2]).toBe(
      "java-observer-deck v1 deck, track Java design patterns, retired 2026-12-03; published 2026-12-01; never studied; answers 0, correct 0, first-try 0, sessions 0, done 0, last rating none",
    );
  });

  it("says when an item was reset and how often, and that its scores are since then", async () => {
    publish(quizManifest());
    fake.store.events.push(
      answerEvent({ received: "2026-12-02T09:00:00.000Z" }),
      resetEvent({ received: "2026-12-03T09:00:00.000Z" }),
      resetEvent({ received: "2026-12-05T09:00:00.000Z" }),
      answerEvent({ received: "2026-12-06T09:00:00.000Z", correct: false }),
    );
    const lines = (await listItems(client(), {})).split("\n");
    expect(lines[1]).toBe(
      "java-observer-1 v1 quiz, track Java design patterns, live; published 2026-12-01; studied 2026-12-02 to 2026-12-06; reset 2 times, last 2026-12-05, scores since then; answers 1, correct 0, first-try 0, sessions 1, done 0, last rating none",
    );
  });

  it("says reset 1 time, not 1 times", async () => {
    publish(quizManifest());
    fake.store.events.push(
      resetEvent({ received: "2026-12-03T09:00:00.000Z" }),
    );
    const lines = (await listItems(client(), {})).split("\n");
    expect(lines[1]).toContain(
      "never studied; reset 1 time, last 2026-12-03, scores since then;",
    );
  });

  it("passes the track, and says which track an empty list is for", async () => {
    publish(quizManifest());
    const text = await listItems(client(), { track: "Rust" });
    expect(text).toBe('No items are published in the track "Rust".');
    expect(fake.requestsTo("/api/owner/items")[0]?.query).toEqual({
      track: "Rust",
    });
  });

  it("keeps only the items of the track, and names it", async () => {
    publish(quizManifest());
    publish(quizManifest({ id: "rust-1", track: "Rust" }));
    const text = await listItems(client(), { track: "Rust" });
    expect(text.split("\n")[0]).toBe('1 item in the track "Rust":');
    expect(text).toContain("rust-1 v1 quiz");
    expect(text).not.toContain("java-observer-1");
  });

  it("sends no track when there is none, and treats a blank track as none", async () => {
    await listItems(client(), {});
    await listItems(client(), { track: "  " });
    expect(
      fake.requestsTo("/api/owner/items").map((request) => request.query),
    ).toEqual([{}, {}]);
  });

  it("refuses a track that is too long before it calls the API", async () => {
    const error = await failureOf(
      listItems(client(), { track: "x".repeat(61) }),
    );
    expect(error.kind).toBe("rejected");
    expect(fake.requests).toEqual([]);
  });

  it("passes on a fault of the site", async () => {
    fake.fail("/api/owner/items", { status: 503, body: { error: "down" } });
    expect((await failureOf(listItems(client(), {}))).kind).toBe("unavailable");
  });
});

describe("retireItem", () => {
  it("retires an item and says that its results are kept", async () => {
    publish(quizManifest());
    const text = await retireItem(client(), "java-observer-1");
    expect(text).toContain("Retired java-observer-1");
    expect(text).toContain("results are kept");
    expect(fake.store.items.get("java-observer-1")?.retiredAt).not.toBeNull();
  });

  it("says that the item is out of the feed when the feed named it", async () => {
    publish(quizManifest());
    fake.store.feed = {
      version: 1,
      entries: [{ item: "java-observer-1", rank: 1, why: "x", warmup: [] }],
    };
    expect(await retireItem(client(), "java-observer-1")).toContain("feed");
    expect(fake.store.feed.entries).toEqual([]);
  });

  it("says no item <id> on a 404", async () => {
    const error = await failureOf(retireItem(client(), "no-such-item"));
    expect(error.kind).toBe("not-found");
    expect(error.message).toBe("no item no-such-item");
  });

  it.each(["", "Bad Id", "a".repeat(65), "a--b"])(
    "refuses the id %j before it calls the API",
    async (id) => {
      const error = await failureOf(retireItem(client(), id));
      expect(error.kind).toBe("rejected");
      expect(error.message).toContain("id");
      expect(fake.requests).toEqual([]);
    },
  );

  it("says to ask again, and that nothing changed, on a 409", async () => {
    publish(quizManifest());
    fake.fail("/api/owner/retire", {
      status: 409,
      body: { error: "the feed changed under the write" },
    });
    const error = await failureOf(retireItem(client(), "java-observer-1"));
    expect(error.kind).toBe("conflict");
    expect(error.message).toContain("Ask again");
    expect(error.message).toContain("nothing was changed");
  });

  it("names the live topic that lists the item on a 409, says what to do, and does not retire", async () => {
    publish(quizManifest());
    fake.store.topics.set("java-patterns", {
      topic: sampleTopic(),
      publishedAt: "2026-12-01T10:00:00.000Z",
      retiredAt: null,
    });
    const error = await failureOf(retireItem(client(), "java-observer-1"));
    expect(error.kind).toBe("conflict");
    expect(error.message).toBe(
      "java-observer-1 is in the live topic java-patterns. Publish a version of the topic without it (publish_topic), or retire the topic (retire_topic), then retire the item. Nothing was changed.",
    );
    expect(fake.store.items.get("java-observer-1")?.retiredAt).toBeNull();
  });

  it("does not repeat a topic id that is not a slug", async () => {
    publish(quizManifest());
    fake.fail("/api/owner/retire", {
      status: 409,
      body: { error: "held", topics: ["<b>not a slug</b>"] },
    });
    const error = await failureOf(retireItem(client(), "java-observer-1"));
    expect(error.kind).toBe("conflict");
    expect(error.message).not.toContain("not a slug");
  });

  it("passes on a fault of the site, and does not retire", async () => {
    publish(quizManifest());
    fake.fail("/api/owner/retire", "reset");
    const error = await failureOf(retireItem(client(), "java-observer-1"));
    expect(error.kind).toBe("unavailable");
    expect(fake.store.items.get("java-observer-1")?.retiredAt).toBeNull();
  });
});
