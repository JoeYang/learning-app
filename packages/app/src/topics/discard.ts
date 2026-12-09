import { RESET_ITEMS_MAX } from "@joes-learning-app/schema";
import type { SessionState } from "../session/types";
import type { SessionStore } from "../store/types";
import type { ResetFailure, ResetTopic } from "./reset";
import type { CatalogTopic } from "./types";

/** What a Discard needs: whether the phone has signal, the reset route, and this phone's session store. */
export interface DiscardDeps {
  /** False when the phone knows it has no network (`navigator.onLine`). */
  readonly online: () => boolean;
  readonly reset: ResetTopic;
  readonly store: Promise<Pick<SessionStore, "peekCurrent" | "clearCurrentIf">>;
}

/**
 * What a Discard came to. `discarded`: the server reset the topic; `session` says whether the
 * half-finished session of this phone was of it and was cleared (`cleared`), was of it and could
 * not be cleared (`kept`), or was not of it (`none`). `needs-signal`: the phone is offline, and
 * nothing was called. `too-many`: a 409 for a topic of more items than one reset holds.
 * `failed`: the reset did not work, for `reason`; nothing was cleared on this phone.
 */
export type DiscardOutcome =
  | {
      readonly kind: "discarded";
      readonly session: "cleared" | "kept" | "none";
    }
  | { readonly kind: "needs-signal" }
  | { readonly kind: "too-many"; readonly count: number }
  | {
      readonly kind: "failed";
      readonly reason: ResetFailure;
      readonly status?: number;
    };

/** How many item ids a topic lists, live or not: what the server counts against `RESET_ITEMS_MAX`. */
const listed = (topic: CatalogTopic): number =>
  topic.topic.phases.reduce((n, phase) => n + phase.items.length, 0);

/**
 * This phone's half-finished session as the Discard is confirmed, or null; `unread` when the
 * store cannot be read. A finished session is history: it is not this one.
 */
async function sessionAtConfirm(
  store: DiscardDeps["store"],
): Promise<SessionState | null | "unread"> {
  try {
    const current = await (await store).peekCurrent();
    return current?.finishedAt === null ? current : null;
  } catch {
    return "unread";
  }
}

/**
 * Clears the session that was half-finished at confirm, when its item is one of `items` (the
 * items the server reset), and only while it is still the current one: a session started
 * while the reset waited stays (`clearCurrentIf`).
 */
async function clearSessionOf(
  store: DiscardDeps["store"],
  atConfirm: SessionState | null | "unread",
  items: readonly string[],
): Promise<"cleared" | "kept" | "none"> {
  if (atConfirm === "unread") return "kept";
  if (atConfirm === null || !items.includes(atConfirm.manifest.id)) {
    return "none";
  }
  try {
    return (await (await store).clearCurrentIf(atConfirm.id))
      ? "cleared"
      : "none";
  } catch {
    return "kept";
  }
}

/**
 * Discards a topic: Discard on Home, once confirmed. Offline it calls nothing (`needs-signal`).
 * Otherwise it notes this phone's half-finished session, resets the topic on the server, and
 * only when that worked does it clear that session, when its item is one the server reset and
 * it is still the current one (a session started while the reset waited stays). The answers already
 * sent stay, as history, and so does the outbox. A failure changes nothing on this phone. A 409
 * is `too-many` when the topic lists more items than one reset holds, else a topic that kept
 * changing. It never throws.
 */
export async function discardTopic(
  deps: DiscardDeps,
  topic: CatalogTopic,
): Promise<DiscardOutcome> {
  if (!deps.online()) return { kind: "needs-signal" };
  const atConfirm = await sessionAtConfirm(deps.store);
  const result = await deps.reset(topic.topic.id);
  if (!result.ok) {
    const count = listed(topic);
    if (result.kind === "conflict" && count > RESET_ITEMS_MAX) {
      return { kind: "too-many", count };
    }
    return result.status === undefined
      ? { kind: "failed", reason: result.kind }
      : { kind: "failed", reason: result.kind, status: result.status };
  }
  return {
    kind: "discarded",
    session: await clearSessionOf(deps.store, atConfirm, result.answer.items),
  };
}

/**
 * Runs one Discard at a time: a call while one is running answers null and calls nothing, so
 * that a Discard tapped twice sends one reset.
 */
export function createDiscarder(deps: DiscardDeps): {
  discard(topic: CatalogTopic): Promise<DiscardOutcome | null>;
} {
  let running = false;
  return {
    async discard(topic) {
      if (running) return null;
      running = true;
      try {
        return await discardTopic(deps, topic);
      } finally {
        running = false;
      }
    },
  };
}
