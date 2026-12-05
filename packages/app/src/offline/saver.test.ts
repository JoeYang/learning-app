import type { Manifest } from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { ContentError, type EntryManifest } from "../content/source";
import {
  deckManifest,
  listenManifest,
  quizManifest,
} from "../testing/fixtures";
import { blobOf, memorySaved, textOf } from "../testing/offline";
import { saveRound } from "./saver";
import type { SaveStatus } from "./types";

const deck = (id: string, version = 1) =>
  deckManifest({ id, version, title: `Deck ${id}` });

/** A source that makes the file of an item out of its id and version, and counts its calls. */
function source(fail: (m: EntryManifest) => Error | null = () => null) {
  const asked: string[] = [];
  return {
    asked,
    entry: vi.fn((manifest: EntryManifest) => {
      asked.push(`${manifest.id}/${String(manifest.version)}`);
      const error = fail(manifest);
      return error === null
        ? Promise.resolve(blobOf(`${manifest.id} v${String(manifest.version)}`))
        : Promise.reject(error);
    }),
  };
}

const saved: SaveStatus = { state: "saved" };
const files = async (store: ReturnType<typeof memorySaved>) =>
  Object.fromEntries(
    await Promise.all(
      [...store.entries].map(async ([k, v]) => [k, await textOf(v)] as const),
    ),
  );

describe("saveRound", () => {
  it("downloads the kept items that are not saved, one at a time", async () => {
    const store = memorySaved();
    const src = source();
    let running = 0;
    let most = 0;
    src.entry.mockImplementation(async (m: EntryManifest) => {
      running += 1;
      most = Math.max(most, running);
      await Promise.resolve();
      running -= 1;
      return blobOf(m.id);
    });
    const result = await saveRound({
      source: src,
      store,
      keep: [deck("a"), deck("b"), deck("c")],
    });
    expect(most).toBe(1);
    expect([...result]).toEqual([
      ["a", saved],
      ["b", saved],
      ["c", saved],
    ]);
    expect([...store.entries.keys()]).toEqual(["a/1", "b/1", "c/1"]);
  });

  it("does not download what is saved already", async () => {
    const store = memorySaved();
    await store.putEntry("a", 1, blobOf("old copy"));
    const src = source();
    const result = await saveRound({
      source: src,
      store,
      keep: [deck("a"), deck("b")],
    });
    expect(src.asked).toEqual(["b/1"]);
    expect(result.get("a")).toEqual(saved);
    expect(await files(store)).toEqual({ "a/1": "old copy", "b/1": "b v1" });
  });

  it("saves a quiz without a download: the saved index is enough", async () => {
    const store = memorySaved();
    const src = source();
    const result = await saveRound({
      source: src,
      store,
      keep: [quizManifest({ id: "q" })],
    });
    expect(result.get("q")).toEqual(saved);
    expect(src.asked).toEqual([]);
    expect(store.entries.size).toBe(0);
  });

  it("says storage-full for an item that does not fit, and goes on with the next", async () => {
    const store = memorySaved({ full: (id) => id === "b" });
    const src = source();
    const heard: [string, SaveStatus][] = [];
    const result = await saveRound({
      source: src,
      store,
      keep: [deck("a"), deck("b"), deck("c")],
      onStatus: (id, status) => heard.push([id, status]),
    });
    expect(result.get("a")).toEqual(saved);
    expect(result.get("b")).toEqual({
      state: "not-saved",
      reason: "storage-full",
    });
    expect(result.get("c")).toEqual(saved);
    expect([...store.entries.keys()]).toEqual(["a/1", "c/1"]);
    expect(heard.filter(([id]) => id === "b").map(([, s]) => s.state)).toEqual([
      "saving",
      "not-saved",
    ]);
  });

  it("says error for a download that fails, or a store that fails", async () => {
    const store = memorySaved();
    store.broken.add("putEntry");
    const result = await saveRound({
      source: source((m) =>
        m.id === "a" ? new ContentError("offline", "no connection") : null,
      ),
      store,
      keep: [deck("a"), deck("b")],
    });
    expect(result.get("a")).toEqual({ state: "not-saved", reason: "error" });
    expect(result.get("b")).toEqual({ state: "not-saved", reason: "error" });
  });

  it("replaces the old version of an item with the new one", async () => {
    const store = memorySaved();
    await store.putEntry("a", 1, blobOf("a v1"));
    const src = source();
    await saveRound({ source: src, store, keep: [deck("a", 2)] });
    expect(await files(store)).toEqual({ "a/2": "a v2" });
  });

  it("keeps the old version when the new one cannot be saved", async () => {
    const store = memorySaved({ full: () => true });
    await store.putEntry("a", 1, blobOf("a v1")).catch(() => undefined);
    store.entries.set("a/1", blobOf("a v1"));
    const result = await saveRound({
      source: source(),
      store,
      keep: [deck("a", 2)],
    });
    expect(result.get("a")).toEqual({
      state: "not-saved",
      reason: "storage-full",
    });
    expect(await files(store)).toEqual({ "a/1": "a v1" });
  });

  it("deletes the saved items that are not kept", async () => {
    const store = memorySaved();
    await store.putEntry("old", 1, blobOf("old"));
    await store.putEntry("a", 1, blobOf("a"));
    await saveRound({ source: source(), store, keep: [deck("a")] });
    expect([...store.entries.keys()]).toEqual(["a/1"]);
  });

  it("never deletes the item of the session in progress, at its own version", async () => {
    const store = memorySaved();
    const running = listenManifest({ id: "running", version: 1 });
    await store.putEntry("running", 1, blobOf("running v1"));
    await saveRound({
      source: source(),
      store,
      // The card has a newer version; the session began with the old one.
      keep: [listenManifest({ id: "running", version: 2 }), running],
    });
    expect(await files(store)).toEqual({
      "running/1": "running v1",
      "running/2": "running v2",
    });
  });

  it("deletes nothing and keeps nothing when the saved list cannot be read", async () => {
    const store = memorySaved();
    store.broken.add("listEntries");
    const src = source();
    const result = await saveRound({
      source: src,
      store,
      keep: [deck("a")],
    });
    expect(result.get("a")).toEqual({ state: "not-saved", reason: "error" });
    expect(src.asked).toEqual([]);
  });

  it("does not stop when a delete fails", async () => {
    const store = memorySaved();
    await store.putEntry("old", 1, blobOf("old"));
    store.broken.add("deleteEntry");
    const result = await saveRound({
      source: source(),
      store,
      keep: [deck("a")],
    });
    expect(result.get("a")).toEqual(saved);
  });

  it("takes the first manifest of an id for its status", async () => {
    const store = memorySaved({ full: () => false });
    const keep: Manifest[] = [deck("a", 2), deck("a", 1)];
    const result = await saveRound({ source: source(), store, keep });
    expect([...result.keys()]).toEqual(["a"]);
  });
});
