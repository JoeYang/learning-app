import { describe, expect, it } from "vitest";
import * as keep from "./keep";
import {
  deckManifest,
  listenManifest,
  quizManifest,
} from "../testing/fixtures";
import { itemsToKeep } from "./keep";

const manifests = ["a", "b", "c", "d", "e"].map((id) =>
  quizManifest({ id, title: `Quiz ${id}` }),
);

const ids = (list: readonly { id: string }[]) => list.map((m) => m.id);

describe("itemsToKeep", () => {
  it("keeps the downloads that are in the index, in the order of the index", () => {
    const kept = itemsToKeep({
      items: manifests,
      picks: ["d", "b", "gone"],
      current: null,
    });
    expect(ids(kept)).toEqual(["b", "d"]);
  });

  it("keeps nothing when nothing was downloaded and there is no session", () => {
    expect(itemsToKeep({ items: manifests, picks: [], current: null })).toEqual(
      [],
    );
    expect(itemsToKeep({ items: [], picks: ["a"], current: null })).toEqual([]);
  });

  it("does not keep the first items of the index by itself", () => {
    expect(Object.keys(keep)).toEqual(["itemsToKeep"]);
    const kept = itemsToKeep({ items: manifests, picks: [], current: null });
    expect(kept).toEqual([]);
  });

  it("keeps each download once", () => {
    const kept = itemsToKeep({
      items: manifests,
      picks: ["a", "a", "b"],
      current: null,
    });
    expect(ids(kept)).toEqual(["a", "b"]);
  });
});

describe("the item of the session in progress", () => {
  it("is always kept, after the others", () => {
    const current = deckManifest({ id: "running" });
    const kept = itemsToKeep({ items: manifests, picks: ["a"], current });
    expect(ids(kept)).toEqual(["a", "running"]);
  });

  it("is kept with no download at all", () => {
    const current = deckManifest({ id: "running" });
    expect(ids(itemsToKeep({ items: manifests, picks: [], current }))).toEqual([
      "running",
    ]);
  });

  it("is kept once when it is also a download", () => {
    const kept = itemsToKeep({
      items: manifests,
      picks: ["b"],
      current: manifests[1] ?? null,
    });
    expect(ids(kept)).toEqual(["b"]);
  });

  it("is kept at its own version when the index has a newer one", () => {
    const old = listenManifest({ id: "a", version: 1 });
    const newer = listenManifest({ id: "a", version: 2 });
    const kept = itemsToKeep({
      items: [newer],
      picks: ["a"],
      current: old,
    });
    expect(kept.map((m) => `${m.id}/${String(m.version)}`)).toEqual([
      "a/2",
      "a/1",
    ]);
  });
});
