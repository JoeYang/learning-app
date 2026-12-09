import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sessionState } from "../testing/fixtures";
import { eventN, rawAll } from "../testing/idb";
import { openIdbStore } from "./idb-store";
import { StoreError } from "./types";

afterEach(() => {
  vi.restoreAllMocks();
});

async function fresh() {
  const factory = new IDBFactory();
  return { factory, store: await openIdbStore(factory) };
}

/**
 * Makes `method` of an object store throw `error` for the calls that `when` picks. `call` counts
 * the calls on the store of that name, from 1.
 */
function failOn(
  method: "put" | "get",
  when: (store: string, call: number) => boolean,
  error: () => unknown,
) {
  // The method is taken off its object on purpose: it is called again with `this` set.
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const original = IDBObjectStore.prototype[method] as (
    this: IDBObjectStore,
    ...args: unknown[]
  ) => IDBRequest;
  const calls = new Map<string, number>();
  vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (
    this: IDBObjectStore,
    ...args: unknown[]
  ) {
    const call = (calls.get(this.name) ?? 0) + 1;
    calls.set(this.name, call);
    if (when(this.name, call)) throw error();
    return original.apply(this, args);
  } as never);
}

describe("a store that will not open", () => {
  it("rejects with an open error when open throws", async () => {
    const factory = {
      open() {
        throw new DOMException("denied", "SecurityError");
      },
    } as unknown as IDBFactory;
    const error = await openIdbStore(factory).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(StoreError);
    expect(error).toMatchObject({ kind: "open" });
  });

  it("rejects with an open error when the request fails", async () => {
    const factory = {
      open() {
        const req: Record<string, unknown> = {
          error: new DOMException("broken", "UnknownError"),
        };
        setTimeout(() => {
          (req.onerror as () => void)();
        });
        return req;
      },
    } as unknown as IDBFactory;
    await expect(openIdbStore(factory)).rejects.toMatchObject({ kind: "open" });
  });

  it("rejects with an open error when another tab blocks it", async () => {
    const factory = {
      open() {
        const req: Record<string, unknown> = {};
        setTimeout(() => {
          (req.onblocked as () => void)();
        });
        return req;
      },
    } as unknown as IDBFactory;
    const error = await openIdbStore(factory).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: "open" });
    expect((error as StoreError).message).toMatch(/another tab/);
  });
});

describe("a save that fails", () => {
  it("leaves the state and the outbox as they were when an event put fails", async () => {
    const { factory, store } = await fresh();
    const before = sessionState({ step: "main", rev: 1 });
    await store.save(before, [eventN(1)]);
    failOn(
      "put",
      (name, call) => name === "outbox" && call === 2,
      () => new DOMException("bad event", "DataError"),
    );
    const error = await store
      .save(sessionState({ step: "main", rev: 2 }), [eventN(2), eventN(3)])
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(StoreError);
    expect(error).toMatchObject({ kind: "write" });
    vi.restoreAllMocks();
    expect((await store.loadCurrent()).state).toEqual(before);
    const outbox = await rawAll(factory, "outbox");
    expect(outbox.keys).toEqual([eventN(1).id]);
  });

  it("is a quota error when the phone is full, and changes nothing", async () => {
    const { factory, store } = await fresh();
    const before = sessionState({ step: "main", rev: 1 });
    await store.save(before, []);
    failOn(
      "put",
      (name) => name === "outbox",
      () => new DOMException("full", "QuotaExceededError"),
    );
    await expect(
      store.save(sessionState({ step: "main", rev: 2 }), [eventN(1)]),
    ).rejects.toMatchObject({ kind: "quota" });
    vi.restoreAllMocks();
    expect((await store.loadCurrent()).state).toEqual(before);
    expect((await rawAll(factory, "outbox")).values).toEqual([]);
  });

  it("is a quota error when the state itself does not fit", async () => {
    const { store } = await fresh();
    failOn(
      "put",
      (name) => name === "sessions",
      () => new DOMException("full", "QuotaExceededError"),
    );
    await expect(store.save(sessionState(), [])).rejects.toMatchObject({
      kind: "quota",
    });
  });

  it("is a write error for a state that cannot be copied, and leaves the outbox alone", async () => {
    const { factory, store } = await fresh();
    const broken = { ...sessionState(), rev: () => 1 } as never;
    await expect(store.save(broken, [eventN(1)])).rejects.toMatchObject({
      kind: "write",
    });
    expect((await rawAll(factory, "outbox")).values).toEqual([]);
    expect((await rawAll(factory, "sessions")).values).toEqual([]);
  });

  it("does not stop the next save: a failure is not a jam", async () => {
    const { store } = await fresh();
    await store.save(sessionState({ step: "main", rev: 1 }), []);
    failOn(
      "put",
      (name, call) => name === "outbox" && call === 1,
      () => new DOMException("bad", "DataError"),
    );
    const failing = store.save(sessionState({ step: "main", rev: 2 }), [
      eventN(2),
    ]);
    const after = store.save(sessionState({ step: "main", rev: 3 }), [
      eventN(3),
    ]);
    await expect(failing).rejects.toMatchObject({ kind: "write" });
    await expect(after).resolves.toBeUndefined();
    vi.restoreAllMocks();
    expect((await store.loadCurrent()).state?.rev).toBe(3);
  });

  it("makes every failure a StoreError with a message that says what failed", async () => {
    const { store } = await fresh();
    failOn(
      "put",
      () => true,
      () => new Error("something odd"),
    );
    const error = await store.save(sessionState(), []).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(StoreError);
    expect((error as StoreError).message).toMatch(/could not be saved/);
    expect((error as StoreError).cause).toBeInstanceOf(Error);
  });
});

describe("a read that fails", () => {
  it("rejects with a read error when loading fails", async () => {
    const { store } = await fresh();
    await store.save(sessionState(), []);
    failOn(
      "get",
      () => true,
      () => new DOMException("broken", "UnknownError"),
    );
    const error = await store.loadCurrent().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(StoreError);
    expect(error).toMatchObject({ kind: "read" });
  });

  it("can load again after a read failed", async () => {
    const { store } = await fresh();
    const state = sessionState({ step: "main", rev: 6 });
    await store.save(state, []);
    failOn(
      "get",
      (name, call) => name === "meta" && call === 1,
      () => new DOMException("broken", "UnknownError"),
    );
    await expect(store.loadCurrent()).rejects.toMatchObject({ kind: "read" });
    expect((await store.loadCurrent()).state).toEqual(state);
  });

  it("rejects with a write error when clearing fails, and keeps the session", async () => {
    const { store } = await fresh();
    const state = sessionState({ step: "main", rev: 2 });
    await store.save(state, []);
    failOn(
      "get",
      () => true,
      () => new DOMException("broken", "UnknownError"),
    );
    await expect(store.clearCurrent()).rejects.toMatchObject({ kind: "write" });
    vi.restoreAllMocks();
    expect((await store.loadCurrent()).state).toEqual(state);
  });

  it("rejects with a write error when clearing one named session fails, and keeps it", async () => {
    const { store } = await fresh();
    const state = sessionState({ step: "main", rev: 2 });
    await store.save(state, []);
    failOn(
      "get",
      () => true,
      () => new DOMException("broken", "UnknownError"),
    );
    await expect(store.clearCurrentIf(state.id)).rejects.toMatchObject({
      kind: "write",
    });
    vi.restoreAllMocks();
    expect((await store.loadCurrent()).state).toEqual(state);
  });
});
