import { describe, expect, it } from "vitest";
import { sessionState } from "../testing/fixtures";
import { doneN, eventN } from "../testing/idb";
import type { SessionState } from "../session/types";
import { MemoryStore } from "./memory-store";
import { openStore } from "./open-store";

const finished = (over: Partial<SessionState> = {}) =>
  sessionState({
    step: "done",
    finishedAt: "2026-12-05T09:13:00.000Z",
    ...over,
  });

describe("the memory store", () => {
  it("says that it does not keep the session", () => {
    expect(new MemoryStore().persistent).toBe(false);
  });

  it("round-trips the state, and keeps the events in the outbox once", async () => {
    const store = new MemoryStore();
    const state = sessionState({ rev: 4 });
    await store.save(state, [eventN(1), eventN(2)]);
    await store.save(sessionState({ rev: 5 }), [eventN(2), eventN(3)]);
    expect((await store.loadCurrent()).state?.rev).toBe(5);
    expect(store.outbox().map((e) => e.id)).toEqual([
      eventN(1).id,
      eventN(2).id,
      eventN(3).id,
    ]);
  });

  it("is nothing before a save, and after the current session is cleared", async () => {
    const store = new MemoryStore();
    expect(await store.loadCurrent()).toEqual({ state: null, dropped: null });
    await store.save(sessionState(), []);
    await store.clearCurrent();
    expect(await store.loadCurrent()).toEqual({ state: null, dropped: null });
  });

  it("keeps a finished session as history, and discards one that was not finished", async () => {
    const store = new MemoryStore();
    await store.save(
      sessionState({ id: "aaaaaaaa-4d5e-4f60-8a7b-9c0d1e2f3a4b" }),
      [],
    );
    await store.clearCurrent();
    const done = finished({ id: "bbbbbbbb-4d5e-4f60-8a7b-9c0d1e2f3a4b" });
    await store.save(done, []);
    await store.clearCurrent();
    expect(await store.listFinished()).toEqual([done]);
  });

  it("lists the finished sessions newest first", async () => {
    const store = new MemoryStore();
    const a = finished({
      id: "aaaaaaaa-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      finishedAt: "2026-12-05T09:10:00.000Z",
    });
    const b = finished({
      id: "bbbbbbbb-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      finishedAt: "2026-12-05T10:10:00.000Z",
    });
    await store.save(a, []);
    await store.save(b, []);
    expect((await store.listFinished()).map((s) => s.id)).toEqual([b.id, a.id]);
  });

  it("does not share its state with the state that was saved: a later change is not seen", async () => {
    const store = new MemoryStore();
    const state = sessionState({ rev: 1 });
    await store.save(state, []);
    (state as { rev: number }).rev = 99;
    expect((await store.loadCurrent()).state?.rev).toBe(1);
  });
});

describe("asOutbox", () => {
  it("reads the oldest events first, settles them, and keeps the refused ones apart", async () => {
    const store = new MemoryStore();
    await store.save(sessionState(), [eventN(3), eventN(1), eventN(2)]);
    const outbox = store.asOutbox();
    expect((await outbox.oldest(2)).map((e) => e.id)).toEqual([
      eventN(1).id,
      eventN(2).id,
    ]);
    expect(await outbox.count()).toBe(3);
    await outbox.settle(
      [eventN(1).id, "00000000-0000-4000-8000-0000000000ff"],
      [{ id: eventN(2).id, reason: "bad" }],
    );
    expect((await outbox.oldest(10)).map((e) => e.id)).toEqual([eventN(3).id]);
    expect(await outbox.refusedCount()).toBe(1);
    expect(store.outbox().map((e) => e.id)).toEqual([eventN(3).id]);
  });

  it("names each item that has a done waiting, once, and not one whose done was sent or refused", async () => {
    const store = new MemoryStore();
    await store.save(sessionState(), [
      doneN(1, "a"),
      eventN(2),
      doneN(3, "a"),
      doneN(4, "b"),
      doneN(5, "c"),
    ]);
    const outbox = store.asOutbox();
    expect([...(await outbox.waitingDone())].sort()).toEqual(["a", "b", "c"]);
    await outbox.settle(
      [doneN(4, "b").id],
      [{ id: doneN(5, "c").id, reason: "x" }],
    );
    expect(await outbox.waitingDone()).toEqual(["a"]);
  });
});

describe("peekCurrent", () => {
  it("gives the current session, or null", async () => {
    const store = new MemoryStore();
    expect(await store.peekCurrent()).toBeNull();
    const state = sessionState();
    await store.save(state, []);
    expect(await store.peekCurrent()).toEqual(state);
    await store.clearCurrent();
    expect(await store.peekCurrent()).toBeNull();
  });
});

describe("openStore", () => {
  it("opens the IndexedDB store when there is an IndexedDB", async () => {
    const { IDBFactory } = await import("fake-indexeddb");
    const store = await openStore(new IDBFactory());
    expect(store.persistent).toBe(true);
  });

  it("falls back to the memory store when the browser has no IndexedDB", async () => {
    const store = await openStore(null);
    expect(store.persistent).toBe(false);
    await store.save(sessionState(), []);
    expect((await store.loadCurrent()).state).not.toBeNull();
  });

  it("falls back to the memory store when IndexedDB will not open", async () => {
    const refusing = {
      open() {
        throw new DOMException("denied", "SecurityError");
      },
    } as unknown as IDBFactory;
    const store = await openStore(refusing);
    expect(store.persistent).toBe(false);
  });
});
