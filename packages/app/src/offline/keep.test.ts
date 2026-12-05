import { describe, expect, it } from "vitest";
import type { Card } from "../feed/card";
import {
  deckManifest,
  listenManifest,
  quizManifest,
} from "../testing/fixtures";
import { itemsToKeep, KEEP_TOP } from "./keep";

const card = (manifest: Card["manifest"], position: number): Card => ({
  manifest,
  position,
  why: null,
  source: "app",
  warmups: [],
  warmupCount: 0,
  checkCount: 0,
  minutes: 10,
});

const manifests = ["a", "b", "c", "d", "e"].map((id) =>
  quizManifest({ id, title: `Quiz ${id}` }),
);
const cards = manifests.map((m, i) => card(m, i + 1));
const ids = (list: readonly { id: string }[]) => list.map((m) => m.id);

describe("itemsToKeep with auto-save on", () => {
  it("keeps the first 3 cards, in order", () => {
    const kept = itemsToKeep({
      cards,
      picks: [],
      autoSave: true,
      current: null,
    });
    expect(KEEP_TOP).toBe(3);
    expect(ids(kept)).toEqual(["a", "b", "c"]);
  });

  it("keeps all there are when there are fewer than 3", () => {
    const kept = itemsToKeep({
      cards: cards.slice(0, 2),
      picks: [],
      autoSave: true,
      current: null,
    });
    expect(ids(kept)).toEqual(["a", "b"]);
  });

  it("keeps nothing when there are no cards and no session", () => {
    expect(
      itemsToKeep({ cards: [], picks: [], autoSave: true, current: null }),
    ).toEqual([]);
  });

  it("ignores the picks", () => {
    const kept = itemsToKeep({
      cards,
      picks: ["e"],
      autoSave: true,
      current: null,
    });
    expect(ids(kept)).toEqual(["a", "b", "c"]);
  });
});

describe("itemsToKeep with auto-save off", () => {
  it("keeps the picks that are still cards, in the order of the cards", () => {
    const kept = itemsToKeep({
      cards,
      picks: ["d", "b", "gone"],
      autoSave: false,
      current: null,
    });
    expect(ids(kept)).toEqual(["b", "d"]);
  });

  it("keeps nothing when nothing was picked", () => {
    expect(
      itemsToKeep({ cards, picks: [], autoSave: false, current: null }),
    ).toEqual([]);
  });
});

describe("the item of the session in progress", () => {
  it("is always kept, after the cards", () => {
    const current = deckManifest({ id: "running" });
    for (const autoSave of [true, false]) {
      const kept = itemsToKeep({ cards, picks: [], autoSave, current });
      expect(ids(kept).at(-1)).toBe("running");
    }
  });

  it("is kept once when it is also a card", () => {
    const kept = itemsToKeep({
      cards,
      picks: [],
      autoSave: true,
      current: manifests[1] ?? null,
    });
    expect(ids(kept)).toEqual(["a", "b", "c"]);
  });

  it("is kept at its own version when the card has a newer one", () => {
    const old = listenManifest({ id: "a", version: 1 });
    const newer = listenManifest({ id: "a", version: 2 });
    const kept = itemsToKeep({
      cards: [card(newer, 1)],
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
