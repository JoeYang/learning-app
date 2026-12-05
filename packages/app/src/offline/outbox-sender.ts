import {
  MAX_BATCH_EVENTS,
  eventBatchAnswerSchema,
  type EventBatchAnswer,
  type StudyEventInput,
} from "@joes-learning-app/schema";
import type { OutboxStore, RefusedEntry, SyncState } from "./types";

/** The most bytes of JSON in one batch. The API takes 64 KiB; this keeps well under it. */
export const BATCH_MAX_BYTES = 48 * 1024;
/** How long a send may take before it counts as a failure. A tunnel can stall a request. */
export const SEND_TIMEOUT_MS = 15_000;
/** The waits after a failure: 5 s, 15 s and 60 s, then every 2 minutes. */
export const BACKOFF_MS: readonly number[] = [5_000, 15_000, 60_000];
export const BACKOFF_STEADY_MS = 120_000;
/** A kick waits this long, so that events saved in a burst go in one request. */
export const KICK_DELAY_MS = 1_000;
/** The name of the lock that keeps two tabs from sending at once. */
export const SEND_LOCK = "study-outbox-send";

export interface Timers {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

/** The part of `navigator.locks` that the sender uses. */
export interface Locks {
  request<T>(
    name: string,
    options: { ifAvailable: true },
    callback: (lock: unknown) => Promise<T>,
  ): Promise<T>;
}

export interface SenderOptions {
  readonly store: OutboxStore;
  /** Records the time of the last answer, and whether the gate said no. */
  readonly setSync: (change: Partial<SyncState>) => Promise<void>;
  readonly fetch: typeof fetch;
  readonly now: () => Date;
  readonly timers: Timers;
  /** Replaces the 15 s limit on a send. */
  readonly timeoutMs?: number;
  /** True while the page is in front. Nothing is retried on a timer while it is not. */
  readonly isVisible: () => boolean;
  /** `navigator.locks`, or null where it does not exist. */
  readonly locks?: Locks | null;
}

/**
 * How a send ended: `empty` (nothing was waiting), `sent` (everything that waited was
 * answered), `retry` (a failure: the events stay and a retry is set), `signed-out` (the gate
 * said no: the events stay), `busy` (another tab is sending).
 */
export type SendResult = "empty" | "sent" | "retry" | "signed-out" | "busy";

export interface OutboxSender {
  /** Sends what waits, oldest first, until none is left or an attempt fails. One send runs at a time. */
  send(): Promise<SendResult>;
  /** Asks for a send in a second, so that a burst of saves goes in one request. */
  kick(): void;
  /** The page left the front: no timer stays set. */
  pause(): void;
  /** Hears each send that ends. Returns the function that stops listening. */
  subscribe(listener: () => void): () => void;
}

type Answer =
  | { kind: "answer"; answer: EventBatchAnswer }
  | { kind: "bad" }
  | { kind: "signed-out" }
  | { kind: "fail" };

const hex = (bytes: ArrayBuffer): string =>
  [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

const encoder = new TextEncoder();

/** The events of the oldest end of `events` that fit in a batch: at most 100 and 48 KiB of JSON. */
export function batchOf(events: readonly StudyEventInput[]): StudyEventInput[] {
  const batch: StudyEventInput[] = [];
  // `{"events":[]}` is 13 bytes, and each event after the first adds a comma.
  let bytes = 13;
  for (const event of events) {
    if (batch.length >= MAX_BATCH_EVENTS) break;
    const size = encoder.encode(JSON.stringify(event)).byteLength;
    const next = bytes + size + (batch.length > 0 ? 1 : 0);
    // One event is always sent, however big, so that the outbox cannot get stuck behind it.
    if (batch.length > 0 && next > BATCH_MAX_BYTES) break;
    batch.push(event);
    bytes = next;
  }
  return batch;
}

/**
 * Sends the outbox to `POST /api/events` (design 5.3). It never relies on background sync: it
 * runs when the app starts, when the network returns, when the page comes back to the front,
 * and after a save (`kick`). The answers are those of docs/api.md:
 *
 * - 200 with a body that fits the schema: the `stored` ids leave the outbox, the `refused` ones
 *   move to the refused store. An id in neither list stays; when none was settled the send is
 *   a failure, so that it cannot go round and round.
 * - 400, 413 or 415: the batch is sent again one event at a time, and an event that is refused
 *   alone is moved to the refused store.
 * - 403, or a page of HTML where the answer should be: the events stay and `signedOut` is set.
 * - 5xx, any other status, no network, a timeout or a body that does not parse: the events stay
 *   and a retry follows after 5 s, 15 s, 60 s and then every 2 minutes, but only while the page
 *   is in front.
 */
export function createOutboxSender(options: SenderOptions): OutboxSender {
  const { store, setSync, now, timers, isVisible } = options;
  const timeoutMs = options.timeoutMs ?? SEND_TIMEOUT_MS;
  const locks = options.locks ?? null;
  const listeners = new Set<() => void>();
  let running: Promise<SendResult> | null = null;
  let failures = 0;
  let retryTimer: unknown = null;
  let kickTimer: unknown = null;

  const clearRetry = () => {
    if (retryTimer !== null) timers.clearTimeout(retryTimer);
    retryTimer = null;
  };
  const clearKick = () => {
    if (kickTimer !== null) timers.clearTimeout(kickTimer);
    kickTimer = null;
  };

  function scheduleRetry(): void {
    clearRetry();
    if (!isVisible()) return;
    const wait = BACKOFF_MS[failures] ?? BACKOFF_STEADY_MS;
    failures += 1;
    retryTimer = timers.setTimeout(() => {
      retryTimer = null;
      if (isVisible()) void send();
    }, wait);
  }

  /** POSTs the events, and says what came back. It never throws. */
  async function post(batch: readonly StudyEventInput[]): Promise<Answer> {
    const abort = new AbortController();
    let timer: unknown = null;
    try {
      const body = JSON.stringify({ events: batch });
      const digest = await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(body),
      );
      const response = await Promise.race([
        options.fetch("/api/events", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "content-type": "application/json",
            "x-amz-content-sha256": hex(digest),
          },
          body,
          signal: abort.signal,
        }),
        new Promise<never>((_, reject) => {
          timer = timers.setTimeout(() => {
            abort.abort();
            reject(new Error("the send took too long"));
          }, timeoutMs);
        }),
      ]);
      if (response.status === 403) return { kind: "signed-out" };
      if ([400, 413, 415].includes(response.status)) return { kind: "bad" };
      if (response.status !== 200) return { kind: "fail" };
      const type = response.headers.get("content-type") ?? "";
      let json: unknown;
      try {
        json = await response.json();
      } catch {
        // A page of HTML in place of the answer is the login page.
        return type.includes("text/html")
          ? { kind: "signed-out" }
          : { kind: "fail" };
      }
      const parsed = eventBatchAnswerSchema.safeParse(json);
      return parsed.success
        ? { kind: "answer", answer: parsed.data }
        : { kind: "fail" };
    } catch {
      return { kind: "fail" };
    } finally {
      if (timer !== null) timers.clearTimeout(timer);
    }
  }

  /** Settles what an answer says. False when it settled nothing, or the store failed. */
  async function settle(
    batch: readonly StudyEventInput[],
    answer: EventBatchAnswer,
  ): Promise<boolean> {
    const inBatch = new Set(batch.map((e) => e.id));
    const stored = answer.stored.filter((id) => inBatch.has(id));
    const refused: RefusedEntry[] = [];
    for (const item of answer.refused) {
      const id = item.id ?? batch[item.index]?.id;
      if (id !== undefined && inBatch.has(id) && !stored.includes(id)) {
        refused.push({ id, reason: item.reason });
      }
    }
    if (stored.length === 0 && refused.length === 0) return false;
    try {
      await store.settle(stored, refused);
    } catch {
      return false;
    }
    return true;
  }

  async function recordAnswer(): Promise<void> {
    failures = 0;
    clearRetry();
    await setSync({
      lastSyncedAt: now().toISOString(),
      signedOut: false,
    }).catch(() => undefined);
  }

  /** Sends one batch. `ok` when it was answered, else what to do. */
  async function sendBatch(
    batch: readonly StudyEventInput[],
  ): Promise<"ok" | "retry" | "signed-out"> {
    const result = await post(batch);
    switch (result.kind) {
      case "answer": {
        if (!(await settle(batch, result.answer))) return "retry";
        await recordAnswer();
        return "ok";
      }
      case "bad": {
        if (batch.length > 1) {
          for (const event of batch) {
            const one = await sendBatch([event]);
            if (one !== "ok") return one;
          }
          return "ok";
        }
        const [event] = batch;
        if (event === undefined) return "ok";
        try {
          await store.settle(
            [],
            [{ id: event.id, reason: "the server refused this answer" }],
          );
        } catch {
          return "retry";
        }
        await recordAnswer();
        return "ok";
      }
      case "signed-out":
        await setSync({ signedOut: true }).catch(() => undefined);
        return "signed-out";
      case "fail":
        return "retry";
    }
  }

  async function drain(): Promise<SendResult> {
    let sent = false;
    for (;;) {
      let batch: StudyEventInput[];
      try {
        batch = batchOf(await store.oldest(MAX_BATCH_EVENTS));
      } catch {
        scheduleRetry();
        return "retry";
      }
      if (batch.length === 0) return sent ? "sent" : "empty";
      const outcome = await sendBatch(batch);
      if (outcome === "retry") {
        scheduleRetry();
        return "retry";
      }
      if (outcome === "signed-out") return "signed-out";
      sent = true;
    }
  }

  function send(): Promise<SendResult> {
    if (running !== null) return running;
    const run = (async (): Promise<SendResult> => {
      try {
        if (locks === null) return await drain();
        return await locks.request(
          SEND_LOCK,
          { ifAvailable: true },
          async (lock) => (lock === null ? "busy" : await drain()),
        );
      } catch {
        return "retry";
      }
    })().finally(() => {
      running = null;
      for (const listener of listeners) listener();
    });
    running = run;
    return run;
  }

  return {
    send,
    kick() {
      if (!isVisible()) return;
      clearKick();
      kickTimer = timers.setTimeout(() => {
        kickTimer = null;
        void send();
      }, KICK_DELAY_MS);
    },
    pause() {
      clearRetry();
      clearKick();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** What `startSender` listens to: the window and the document of the page. */
export interface PageEvents {
  readonly window: Pick<
    EventTarget,
    "addEventListener" | "removeEventListener"
  >;
  readonly document: Pick<
    EventTarget,
    "addEventListener" | "removeEventListener"
  > & { readonly visibilityState: DocumentVisibilityState };
}

/**
 * Sends at once, and again when the network returns (`online`), when the page comes back to the
 * front (`visibilitychange` to visible, `pageshow`). A page that leaves the front stops its
 * timers. Returns the function that stops all this.
 */
export function startSender(
  sender: OutboxSender,
  page: PageEvents,
): () => void {
  const wake = () => {
    void sender.send();
  };
  const onVisibility = () => {
    if (page.document.visibilityState === "visible") wake();
    else sender.pause();
  };
  page.window.addEventListener("online", wake);
  page.window.addEventListener("pageshow", wake);
  page.document.addEventListener("visibilitychange", onVisibility);
  wake();
  return () => {
    page.window.removeEventListener("online", wake);
    page.window.removeEventListener("pageshow", wake);
    page.document.removeEventListener("visibilitychange", onVisibility);
    sender.pause();
  };
}
