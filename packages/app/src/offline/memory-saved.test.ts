import { describe, expect, it } from "vitest";
import { quizManifest } from "../testing/fixtures";
import {
  blobOf,
  feedOf,
  indexOf,
  progressOf,
  textOf,
  topicsOf,
} from "../testing/offline";
import { createMemorySaved } from "./memory-saved";

describe("createMemorySaved", () => {
  it("keeps the copies, the files and the sync state while the page is open", async () => {
    const store = createMemorySaved();
    expect(await store.getFeed()).toBeNull();
    expect(await store.getIndex()).toBeNull();
    const feed = feedOf(1, ["a"]);
    const index = indexOf([quizManifest()]);
    await store.putFeed(feed);
    await store.putIndex(index);
    expect(await store.getFeed()).toEqual(feed);
    expect(await store.getIndex()).toEqual(index);
    expect(await store.getTopics()).toBeNull();
    expect(await store.getProgress()).toBeNull();
    const topics = topicsOf([["t", ["a"]]]);
    await store.putTopics(topics);
    await store.putProgress(progressOf(["a"]));
    expect(await store.getTopics()).toEqual(topics);
    expect(await store.getProgress()).toEqual(progressOf(["a"]));
    await store.putEntry("a", 1, blobOf("one"));
    await store.putEntry("a", 2, blobOf("two"));
    expect(await textOf(await store.getEntry("a", 2))).toBe("two");
    expect(await store.listEntries()).toEqual([
      { id: "a", version: 1 },
      { id: "a", version: 2 },
    ]);
    await store.deleteEntry("a", 1);
    expect(await store.getEntry("a", 1)).toBeNull();
    await store.setSync({ lastSyncedAt: "2026-12-05T08:12:00.000Z" });
    await store.setSync({ signedOut: true });
    expect(await store.getSync()).toEqual({
      lastSyncedAt: "2026-12-05T08:12:00.000Z",
      signedOut: true,
    });
  });
});
