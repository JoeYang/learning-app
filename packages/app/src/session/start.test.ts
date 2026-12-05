import type { Feed, ItemsIndex } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { ContentError, type ContentSource } from "../content/source";
import { createHandoff, type Services } from "../services";
import { MemoryStore } from "../store/memory-store";
import { StoreError, type SessionStore } from "../store/types";
import { deckManifest, quizManifest } from "../testing/fixtures";
import { startSession } from "./start";

const feed: Feed = {
  version: 1,
  lastFetchedAt: null,
  entries: [
    {
      item: "observer-1",
      rank: 1,
      why: "Because.",
      warmup: [{ item: "strategy-quiz", q: "s-1" }],
    },
  ],
};
const index: ItemsIndex = {
  items: [
    { manifest: deckManifest(), publishedAt: "2026-12-04T09:00:00.000Z" },
    { manifest: quizManifest(), publishedAt: "2026-12-04T09:00:00.000Z" },
  ],
};

function services(
  over: Partial<ContentSource> = {},
  store: SessionStore = new MemoryStore(),
): Services {
  return {
    source: {
      feed: () => Promise.resolve(feed),
      items: () => Promise.resolve(index),
      entry: () => Promise.reject(new Error("not used")),
      ...over,
    },
    store: Promise.resolve(store),
    now: () => new Date("2026-12-05T09:00:00.000Z"),
    newId: () => "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    handoff: createHandoff(),
  };
}

describe("startSession", () => {
  it("builds the session from the feed entry and the index, and saves it as the current one", async () => {
    const s = services();
    const result = await startSession(s, "observer-1");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.step).toBe("warmup");
    expect(result.state.warmup.map((w) => w.question.id)).toEqual(["s-1"]);
    expect((await (await s.store).loadCurrent()).state).toEqual(result.state);
    expect(s.handoff.take()).toBeNull();
  });

  it("fails with not-found for an item that is not published, and saves nothing", async () => {
    const s = services();
    const result = await startSession(s, "nope");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBeInstanceOf(ContentError);
    expect(result.error.kind).toBe("not-found");
    expect(result.error.message).toContain("nope");
    expect((await (await s.store).loadCurrent()).state).toBeNull();
  });

  it.each(["offline", "timeout", "signed-out", "status", "invalid"] as const)(
    "passes on a %s failure of the feed",
    async (kind) => {
      const s = services({
        feed: () => Promise.reject(new ContentError(kind, "no feed")),
      });
      const result = await startSession(s, "observer-1");
      expect(result).toMatchObject({ ok: false, error: { kind } });
    },
  );

  it("passes on a failure of the items index", async () => {
    const s = services({
      items: () => Promise.reject(new ContentError("signed-out", "gate")),
    });
    expect(await startSession(s, "observer-1")).toMatchObject({
      ok: false,
      error: { kind: "signed-out" },
    });
  });

  it("makes an error that is not a ContentError one that a screen can show", async () => {
    const s = services({ feed: () => Promise.reject(new Error("odd")) });
    const result = await startSession(s, "observer-1");
    expect(result).toMatchObject({ ok: false, error: { kind: "status" } });
  });

  it("hands the session on in memory when it cannot be saved, and still starts it", async () => {
    const failing: SessionStore = {
      persistent: true,
      loadCurrent: () => Promise.resolve({ state: null, dropped: null }),
      save: () => Promise.reject(new StoreError("quota", "no room")),
      clearCurrent: () => Promise.resolve(),
      listFinished: () => Promise.resolve([]),
    };
    const s = services({}, failing);
    const result = await startSession(s, "observer-1");
    expect(result.ok).toBe(true);
    expect(s.handoff.take()).toEqual(result.ok ? result.state : null);
    expect(s.handoff.take()).toBeNull();
  });
});
