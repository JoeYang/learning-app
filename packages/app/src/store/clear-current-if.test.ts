import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { sessionState } from "../testing/fixtures";
import { openIdbStore } from "./idb-store";
import { MemoryStore } from "./memory-store";
import type { SessionStore } from "./types";

const A = "aaaaaaaa-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const B = "bbbbbbbb-4d5e-4f60-8a7b-9c0d1e2f3a4b";

const stores: [string, () => Promise<SessionStore>][] = [
  ["the memory store", () => Promise.resolve(new MemoryStore())],
  ["the IndexedDB store", () => openIdbStore(new IDBFactory())],
];

describe.each(stores)("clearCurrentIf, %s", (_name, open) => {
  it("clears the current session when it is the one named, and says so", async () => {
    const store = await open();
    await store.save(sessionState({ id: A }), []);
    expect(await store.clearCurrentIf(A)).toBe(true);
    expect(await store.peekCurrent()).toBeNull();
    expect(await store.listFinished()).toEqual([]);
  });

  it("keeps a session that took its place: a newer one is not cleared", async () => {
    const store = await open();
    await store.save(sessionState({ id: A }), []);
    const newer = sessionState({ id: B });
    await store.save(newer, []);
    expect(await store.clearCurrentIf(A)).toBe(false);
    expect(await store.peekCurrent()).toEqual(newer);
  });

  it("clears nothing when there is no current session", async () => {
    const store = await open();
    expect(await store.clearCurrentIf(A)).toBe(false);
    expect(await store.peekCurrent()).toBeNull();
  });

  it("keeps the named session in the history when it finished meanwhile", async () => {
    const store = await open();
    const done = sessionState({
      id: A,
      step: "done",
      finishedAt: "2026-12-05T09:13:00.000Z",
    });
    await store.save(done, []);
    expect(await store.clearCurrentIf(A)).toBe(true);
    expect(await store.peekCurrent()).toBeNull();
    expect(await store.listFinished()).toEqual([done]);
  });
});
