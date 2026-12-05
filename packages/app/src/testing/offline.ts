import type {
  Feed,
  ItemsIndex,
  Manifest,
  StudyEventInput,
} from "@joes-learning-app/schema";
import type { OutboxStore } from "../offline/types";
import { eventN } from "./idb";

/** What the offline tests share: a feed, an index and events, built from plain lists. */

/** A feed of the given version, with one entry for each item, ranked in the order given. */
export function feedOf(version: number, items: readonly string[]): Feed {
  return {
    version,
    entries: items.map((item, place) => ({
      item,
      rank: place + 1,
      why: `Why ${item}.`,
      warmup: [],
    })),
    lastFetchedAt: null,
  };
}

/** An index of the manifests, each published one hour after the one before. */
export function indexOf(manifests: readonly Manifest[]): ItemsIndex {
  return {
    items: manifests.map((manifest, place) => ({
      manifest,
      publishedAt: new Date(
        Date.UTC(2026, 11, 4, 9 + place, 0, 0),
      ).toISOString(),
    })),
  };
}

/** The events 1 to `count`, in the order of their time. */
export function events(count: number): StudyEventInput[] {
  return Array.from({ length: count }, (_, i) => eventN(i + 1));
}

/** A file of `text`, as the entry of an item. */
export const blobOf = (text: string): Blob =>
  new Blob([text], { type: "text/html" });

/** The text of a blob. */
export const textOf = (blob: Blob | null): Promise<string | null> =>
  blob === null ? Promise.resolve(null) : blob.text();

/** An outbox in memory. `waiting` is the live list, oldest first. */
export function memoryOutbox(initial: readonly StudyEventInput[] = []) {
  const waiting: StudyEventInput[] = [...initial];
  const refused = new Map<string, string>();
  const store = {
    settleCalls: 0,
    oldest: (limit: number) => Promise.resolve(waiting.slice(0, limit)),
    count: () => Promise.resolve(waiting.length),
    settle(
      stored: readonly string[],
      move: readonly { id: string; reason: string }[],
    ) {
      store.settleCalls += 1;
      const drop = (id: string) => {
        const at = waiting.findIndex((e) => e.id === id);
        if (at >= 0) waiting.splice(at, 1);
        return at >= 0;
      };
      for (const id of stored) drop(id);
      for (const { id, reason } of move) if (drop(id)) refused.set(id, reason);
      return Promise.resolve();
    },
    refusedCount: () => Promise.resolve(refused.size),
  } satisfies OutboxStore & { settleCalls: number };
  return { store: store as OutboxStore & typeof store, waiting, refused };
}

/** Timers that a test fires by hand. */
export function fakeTimers() {
  let next = 1;
  const pending = new Map<number, { callback: () => void; ms: number }>();
  return {
    setTimeout(callback: () => void, ms: number): number {
      const id = next++;
      pending.set(id, { callback, ms });
      return id;
    },
    clearTimeout(id: unknown): void {
      pending.delete(id as number);
    },
    /** The waits of the timers that are set, oldest first. */
    get waits(): number[] {
      return [...pending.values()].map((t) => t.ms);
    },
    /** Fires the oldest timer, and returns its wait. */
    fire(): number {
      const first = pending.entries().next();
      if (first.done) throw new Error("no timer is set");
      const [id, timer] = first.value;
      pending.delete(id);
      timer.callback();
      return timer.ms;
    },
  };
}
