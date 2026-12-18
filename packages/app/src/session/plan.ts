import type { ItemsIndex, Manifest } from "@joes-learning-app/schema";
import type { SessionAnswer, SessionState } from "./types";

/** The most questions in the check step. */
export const CHECK_MAX = 3;

export type NewSession =
  | { readonly ok: true; readonly state: SessionState }
  | {
      readonly ok: false;
      readonly kind: "not-found";
      readonly message: string;
    };

/**
 * Makes the state of a new session on `itemId`, from the index (the manifests). The session
 * starts at the main step: it has no warm-up. The main manifest is copied into the state, so a
 * resume needs no index, and keeps the version it began with. An item that is not in the index
 * is `not-found`.
 */
export function newSession(
  itemId: string,
  index: ItemsIndex,
  now: Date,
  newId: () => string = () => crypto.randomUUID(),
): NewSession {
  const manifest = index.items.find((i) => i.manifest.id === itemId)?.manifest;
  if (manifest === undefined) {
    return {
      ok: false,
      kind: "not-found",
      message: `There is no item "${itemId}" to study.`,
    };
  }
  return {
    ok: true,
    state: {
      id: newId(),
      manifest,
      step: "main",
      index: 0,
      check: [],
      answers: [],
      progress: null,
      listenPosition: 0,
      mainFinished: false,
      rating: null,
      startedAt: now.toISOString(),
      finishedAt: null,
      rev: 0,
    },
  };
}

/**
 * The ids of the check questions, chosen when the main step ends: the questions of the item that
 * the main step did not ask, in the order of the manifest, `CHECK_MAX` at most. A question that
 * was asked is not asked again, whether the first answer to it was right or wrong: the done screen
 * lists the misses, and the check adds only what the main step left out. So a deck that asked all
 * its questions has no check, and a deck left early with Finish, or a listen (which asks nothing),
 * has the first of its questions. A quiz has no check step, and neither has an item with no
 * questions.
 */
export function pickCheck(
  manifest: Manifest,
  answers: readonly SessionAnswer[],
): string[] {
  if (manifest.kind === "quiz") return [];
  const asked = new Set(
    answers.filter((a) => a.step === "main").map((a) => a.q),
  );
  return (manifest.questions ?? [])
    .map((q) => q.id)
    .filter((id) => !asked.has(id))
    .slice(0, CHECK_MAX);
}
