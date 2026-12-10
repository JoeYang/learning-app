import { describe, expect, it } from "vitest";
import {
  deckManifest,
  listenManifest,
  quizManifest,
} from "../testing/fixtures";
import { itemsToKeep, KEEP_TOP } from "./keep";

const manifests = ["a", "b", "c", "d", "e"].map((id) =>
  quizManifest({ id, title: `Quiz ${id}` }),
);

const ids = (list: readonly { id: string }[]) => list.map((m) => m.id);

describe("itemsToKeep with auto-save on", () => {
  it("keeps the first 3 items of the index, in order", () => {
    const kept = itemsToKeep({
      items: manifests,
      picks: [],
      autoSave: true,
      current: null,
    });
    expect(KEEP_TOP).toBe(3);
    expect(ids(kept)).toEqual(["a", "b", "c"]);
  });

  it("keeps all there are when there are fewer than 3", () => {
    const kept = itemsToKeep({
      items: manifests.slice(0, 2),
      picks: [],
      autoSave: true,
      current: null,
    });
    expect(ids(kept)).toEqual(["a", "b"]);
  });

  it("keeps nothing when the index is empty and there is no session", () => {
    expect(
      itemsToKeep({ items: [], picks: [], autoSave: true, current: null }),
    ).toEqual([]);
  });

  it("ignores the picks", () => {
    const kept = itemsToKeep({
      items: manifests,
      picks: ["e"],
      autoSave: true,
      current: null,
    });
    expect(ids(kept)).toEqual(["a", "b", "c"]);
  });
});

describe("itemsToKeep with auto-save off", () => {
  it("keeps the picks that are still in the index, in the order of the index", () => {
    const kept = itemsToKeep({
      items: manifests,
      picks: ["d", "b", "gone"],
      autoSave: false,
      current: null,
    });
    expect(ids(kept)).toEqual(["b", "d"]);
  });

  it("keeps nothing when nothing was picked", () => {
    expect(
      itemsToKeep({
        items: manifests,
        picks: [],
        autoSave: false,
        current: null,
      }),
    ).toEqual([]);
  });
});

describe("the item of the session in progress", () => {
  it("is always kept, after the others", () => {
    const current = deckManifest({ id: "running" });
    for (const autoSave of [true, false]) {
      const kept = itemsToKeep({
        items: manifests,
        picks: [],
        autoSave,
        current,
      });
      expect(ids(kept).at(-1)).toBe("running");
    }
  });

  it("is kept once when it is also among the first 3", () => {
    const kept = itemsToKeep({
      items: manifests,
      picks: [],
      autoSave: true,
      current: manifests[1] ?? null,
    });
    expect(ids(kept)).toEqual(["a", "b", "c"]);
  });

  it("is kept at its own version when the index has a newer one", () => {
    const old = listenManifest({ id: "a", version: 1 });
    const newer = listenManifest({ id: "a", version: 2 });
    const kept = itemsToKeep({
      items: [newer],
      picks: [],
      autoSave: true,
      current: old,
    });
    expect(kept.map((m) => `${m.id}/${String(m.version)}`)).toEqual([
      "a/2",
      "a/1",
    ]);
  });
});
