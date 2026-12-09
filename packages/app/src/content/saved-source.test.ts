import type {
  Feed,
  ItemsIndex,
  ProgressIndex,
  TopicsIndex,
} from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { deckManifest, quizManifest } from "../testing/fixtures";
import {
  blobOf,
  feedOf,
  indexOf,
  memorySaved,
  progressOf,
  textOf,
  topicsOf,
} from "../testing/offline";
import { ContentError, type ContentSource, type EntryManifest } from "./source";
import { withSaved } from "./saved-source";

const NOW = new Date("2026-12-05T08:12:00.000Z");
const feed = feedOf(2, ["observer-1"]);
const index = indexOf([deckManifest(), quizManifest()]);
const deck = deckManifest() as EntryManifest;
const topics: TopicsIndex = { topics: [] };
const progress: ProgressIndex = { progress: [] };

/** A source whose answers a test sets. A function is called each time; a value is the answer. */
function fakeSource(
  over: Partial<{
    feed: () => Promise<Feed>;
    items: () => Promise<ItemsIndex>;
    topics: () => Promise<TopicsIndex>;
    progress: () => Promise<ProgressIndex>;
    entry: () => Promise<Blob>;
  }> = {},
) {
  const calls = { feed: 0, items: 0, topics: 0, progress: 0, entry: 0 };
  const source: ContentSource = {
    feed: () => {
      calls.feed += 1;
      return (over.feed ?? (() => Promise.resolve(feed)))();
    },
    items: () => {
      calls.items += 1;
      return (over.items ?? (() => Promise.resolve(index)))();
    },
    topics: () => {
      calls.topics += 1;
      return (over.topics ?? (() => Promise.resolve(topics)))();
    },
    progress: () => {
      calls.progress += 1;
      return (over.progress ?? (() => Promise.resolve(progress)))();
    },
    entry: () => {
      calls.entry += 1;
      return (over.entry ?? (() => Promise.resolve(blobOf("net"))))();
    },
  };
  return { source, calls };
}

const fail = (kind: ConstructorParameters<typeof ContentError>[0]) => () =>
  Promise.reject(new ContentError(kind, `failed: ${kind}`));

describe("the topics and the progress", () => {
  it("come from the network, and the answer is kept as the copy with the time of the sync", async () => {
    const store = memorySaved();
    const { source, calls } = fakeSource();
    const saved = withSaved(source, store, () => NOW);
    expect(await saved.topics()).toEqual(topics);
    expect(await saved.progress()).toEqual(progress);
    expect(calls).toMatchObject({ topics: 1, progress: 1 });
    expect(store.state.topics).toEqual(topics);
    expect(store.state.progress).toEqual(progress);
    expect(store.state.sync.lastSyncedAt).toBe(NOW.toISOString());
  });

  it.each(["offline", "timeout", "signed-out"] as const)(
    "come from the copy after a failure of kind %s",
    async (kind) => {
      const store = memorySaved();
      store.state.topics = topicsOf([["old", ["a"]]]);
      store.state.progress = progressOf(["a"]);
      const { source } = fakeSource({
        topics: fail(kind),
        progress: fail(kind),
      });
      const saved = withSaved(source, store, () => NOW);
      expect(await saved.topics()).toEqual(store.state.topics);
      expect(await saved.progress()).toEqual(store.state.progress);
      expect(store.state.sync.lastSyncedAt).toBeNull();
      expect(store.state.sync.signedOut).toBe(kind === "signed-out");
    },
  );

  it("throw the first error when there is no copy", async () => {
    const first = new ContentError("offline", "no connection");
    const { source } = fakeSource({ topics: () => Promise.reject(first) });
    const saved = withSaved(source, memorySaved(), () => NOW);
    await expect(saved.topics()).rejects.toBe(first);
    await expect(saved.progress()).resolves.toEqual(progress);
  });

  it.each(["status", "invalid", "not-found"] as const)(
    "do not use the copy for a failure of kind %s: a fault of the server is not hidden",
    async (kind) => {
      const store = memorySaved();
      store.state.topics = topicsOf([["old", ["a"]]]);
      store.state.progress = progressOf(["a"]);
      const { source } = fakeSource({
        topics: fail(kind),
        progress: fail(kind),
      });
      const saved = withSaved(source, store, () => NOW);
      await expect(saved.topics()).rejects.toMatchObject({ kind });
      await expect(saved.progress()).rejects.toMatchObject({ kind });
    },
  );

  it("still answer when the store cannot keep the copy, and throw the network's error when it cannot read it", async () => {
    const store = memorySaved();
    for (const method of [
      "putTopics",
      "putProgress",
      "getTopics",
      "getProgress",
    ]) {
      store.broken.add(method);
    }
    const { source } = fakeSource();
    const saved = withSaved(source, store, () => NOW);
    expect(await saved.topics()).toEqual(topics);
    expect(await saved.progress()).toEqual(progress);
    const down = withSaved(
      fakeSource({ topics: fail("offline"), progress: fail("timeout") }).source,
      store,
      () => NOW,
    );
    await expect(down.topics()).rejects.toMatchObject({ kind: "offline" });
    await expect(down.progress()).rejects.toMatchObject({ kind: "timeout" });
  });

  it("share one request for the topics between two calls at once, but send each call's own for the progress", async () => {
    const { source, calls } = fakeSource();
    const saved = withSaved(source, memorySaved(), () => NOW);
    await Promise.all([
      saved.topics(),
      saved.topics(),
      saved.progress(),
      saved.answers.progress(),
    ]);
    // A load reads the outbox and then asks for the progress: joining a request sent before its
    // own outbox read could miss a done that was settled in between.
    expect(calls).toMatchObject({ topics: 1, progress: 2 });
  });
});

describe("the answers of the catalog", () => {
  const routes = ["items", "topics", "progress"] as const;
  const kept = () => {
    const store = memorySaved();
    store.state.index = indexOf([quizManifest()]);
    store.state.topics = topicsOf([["old", ["a"]]]);
    store.state.progress = progressOf(["a"]);
    return store;
  };

  it.each(routes)(
    "say for %s whether the answer was the copy",
    async (route) => {
      const store = kept();
      const fresh = withSaved(fakeSource().source, store, () => NOW);
      expect(await fresh.answers[route]()).toMatchObject({ fromCopy: false });
      const down = withSaved(
        fakeSource({ [route]: fail("offline") }).source,
        store,
        () => NOW,
      );
      const copy = await down.answers[route]();
      expect(copy.fromCopy).toBe(true);
      expect(copy.value).toEqual(
        route === "items"
          ? store.state.index
          : route === "topics"
            ? store.state.topics
            : store.state.progress,
      );
    },
  );

  it("keep each call's own mark: a fresh answer after it does not make the copy fresh", async () => {
    let down = true;
    const { source } = fakeSource({
      items: () => (down ? fail("timeout")() : Promise.resolve(index)),
    });
    const saved = withSaved(source, kept(), () => NOW);
    const first = await saved.answers.items();
    down = false;
    const second = await saved.answers.items();
    expect(first.fromCopy).toBe(true);
    expect(second.fromCopy).toBe(false);
    expect(saved.servedFromCopy()).toBe(false);
  });

  it("share one request between the answer and the plain call made at once", async () => {
    const { source, calls } = fakeSource();
    const saved = withSaved(source, kept(), () => NOW);
    const [answer, value] = await Promise.all([
      saved.answers.topics(),
      saved.topics(),
    ]);
    expect(answer.value).toBe(value);
    expect(calls.topics).toBe(1);
  });

  it("do not move servedFromCopy with the topics or the progress", async () => {
    const saved = withSaved(
      fakeSource({ topics: fail("offline"), progress: fail("offline") }).source,
      kept(),
      () => NOW,
    );
    await saved.answers.topics();
    await saved.answers.progress();
    expect(saved.servedFromCopy()).toBe(false);
  });
});

describe("the feed and the items", () => {
  it("come from the network, and the answer is kept as the copy with the time of the sync", async () => {
    const store = memorySaved();
    const { source } = fakeSource();
    const saved = withSaved(source, store, () => NOW);
    expect(await saved.feed()).toEqual(feed);
    expect(await saved.items()).toEqual(index);
    expect(store.state.feed).toEqual(feed);
    expect(store.state.index).toEqual(index);
    expect(store.state.sync).toEqual({
      lastSyncedAt: NOW.toISOString(),
      signedOut: false,
    });
  });

  it.each(["offline", "timeout"] as const)(
    "come from the copy after a failure of kind %s",
    async (kind) => {
      const store = memorySaved();
      store.state.feed = feedOf(1, ["old"]);
      store.state.index = indexOf([quizManifest()]);
      const { source } = fakeSource({ feed: fail(kind), items: fail(kind) });
      const saved = withSaved(source, store, () => NOW);
      expect(await saved.feed()).toEqual(store.state.feed);
      expect(await saved.items()).toEqual(store.state.index);
      expect(store.state.sync.lastSyncedAt).toBeNull();
      expect(store.state.sync.signedOut).toBe(false);
    },
  );

  it("come from the copy when signed out, and set the flag", async () => {
    const store = memorySaved();
    store.state.feed = feedOf(1, ["old"]);
    const { source } = fakeSource({ feed: fail("signed-out") });
    const saved = withSaved(source, store, () => NOW);
    expect(await saved.feed()).toEqual(store.state.feed);
    expect(store.state.sync.signedOut).toBe(true);
  });

  it("throw the first error when there is no copy", async () => {
    const store = memorySaved();
    const first = new ContentError("offline", "no connection");
    const { source } = fakeSource({ feed: () => Promise.reject(first) });
    const saved = withSaved(source, store, () => NOW);
    await expect(saved.feed()).rejects.toBe(first);
    await expect(saved.items()).resolves.toEqual(index);
  });

  it("throw a signed-out error when there is no copy, and still set the flag", async () => {
    const store = memorySaved();
    const { source } = fakeSource({ items: fail("signed-out") });
    const saved = withSaved(source, store, () => NOW);
    await expect(saved.items()).rejects.toMatchObject({ kind: "signed-out" });
    expect(store.state.sync.signedOut).toBe(true);
  });

  it.each(["status", "invalid", "not-found", "too-big"] as const)(
    "do not use the copy for a failure of kind %s",
    async (kind) => {
      const store = memorySaved();
      store.state.feed = feedOf(1, ["old"]);
      const { source } = fakeSource({ feed: fail(kind) });
      await expect(
        withSaved(source, store, () => NOW).feed(),
      ).rejects.toMatchObject({ kind });
    },
  );

  it("clear the signed-out flag after a success", async () => {
    const store = memorySaved();
    store.state.sync = { lastSyncedAt: null, signedOut: true };
    const { source } = fakeSource();
    await withSaved(source, store, () => NOW).feed();
    expect(store.state.sync.signedOut).toBe(false);
  });

  it("still answer when the store cannot keep the copy or the time", async () => {
    const store = memorySaved();
    store.broken.add("putFeed");
    store.broken.add("setSync");
    const { source } = fakeSource();
    expect(await withSaved(source, store, () => NOW).feed()).toEqual(feed);
  });

  it("throw the network's error when the copy cannot be read", async () => {
    const store = memorySaved();
    store.broken.add("getFeed");
    const { source } = fakeSource({ feed: fail("offline") });
    await expect(
      withSaved(source, store, () => NOW).feed(),
    ).rejects.toMatchObject({ kind: "offline" });
  });

  it("say whether the last answers were the copy", async () => {
    const store = memorySaved();
    let down = false;
    const { source } = fakeSource({
      feed: () => (down ? fail("offline")() : Promise.resolve(feed)),
      items: () => (down ? fail("offline")() : Promise.resolve(index)),
    });
    const saved = withSaved(source, store, () => NOW);
    expect(saved.servedFromCopy()).toBe(false);
    await saved.feed();
    await saved.items();
    expect(saved.servedFromCopy()).toBe(false);
    down = true;
    await saved.feed();
    expect(saved.servedFromCopy()).toBe(true);
    down = false;
    await saved.feed();
    await saved.items();
    expect(saved.servedFromCopy()).toBe(false);
  });

  it("share one request between two identical calls at once", async () => {
    const store = memorySaved();
    const { source, calls } = fakeSource();
    const saved = withSaved(source, store, () => NOW);
    const [a, b] = await Promise.all([saved.feed(), saved.feed()]);
    expect(a).toBe(b);
    expect(calls.feed).toBe(1);
    await saved.feed();
    expect(calls.feed).toBe(2);
  });
});

describe("an entry", () => {
  it("is the saved file of that id and version when there is one, with no request", async () => {
    const store = memorySaved();
    await store.putEntry(deck.id, deck.version, blobOf("saved"));
    const { source, calls } = fakeSource();
    const blob = await withSaved(source, store, () => NOW).entry(deck);
    expect(await textOf(blob)).toBe("saved");
    expect(calls.entry).toBe(0);
  });

  it("comes from the network when only another version is saved", async () => {
    const store = memorySaved();
    await store.putEntry(deck.id, deck.version + 1, blobOf("newer"));
    const { source, calls } = fakeSource();
    const blob = await withSaved(source, store, () => NOW).entry(deck);
    expect(await textOf(blob)).toBe("net");
    expect(calls.entry).toBe(1);
  });

  it("comes from the network when nothing is saved, and its error is thrown", async () => {
    const store = memorySaved();
    const { source } = fakeSource({ entry: fail("offline") });
    await expect(
      withSaved(source, store, () => NOW).entry(deck),
    ).rejects.toMatchObject({ kind: "offline" });
  });

  it("comes from the network when the store cannot be read", async () => {
    const store = memorySaved();
    store.broken.add("getEntry");
    const { source } = fakeSource();
    const blob = await withSaved(source, store, () => NOW).entry(deck);
    expect(await textOf(blob)).toBe("net");
  });

  it("shares one request between two identical calls at once", async () => {
    const store = memorySaved();
    const entry = vi.fn(() => Promise.resolve(blobOf("net")));
    const { source, calls } = fakeSource({ entry });
    const saved = withSaved(source, store, () => NOW);
    await Promise.all([saved.entry(deck), saved.entry(deck)]);
    expect(calls.entry).toBe(1);
  });
});
