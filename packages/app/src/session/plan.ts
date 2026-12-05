import type { ItemsIndex, Manifest } from "@joes-learning-app/schema";
import type { QuestionRef } from "../feed/types";
import type { SessionAnswer, SessionState, WarmupQuestion } from "./types";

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
 * The warm-up questions for the given refs, in order. A ref to an item that is not published,
 * to an item that has no such question, or that repeats an earlier ref is left out.
 */
function warmupOf(
  refs: readonly QuestionRef[],
  index: ItemsIndex,
): WarmupQuestion[] {
  const questions: WarmupQuestion[] = [];
  for (const ref of refs) {
    if (questions.some((w) => w.item === ref.item && w.question.id === ref.q)) {
      continue;
    }
    const manifest = index.items.find(
      (i) => i.manifest.id === ref.item,
    )?.manifest;
    const question = manifest?.questions?.find((q) => q.id === ref.q);
    if (manifest !== undefined && question !== undefined) {
      questions.push({ item: manifest.id, title: manifest.title, question });
    }
  }
  return questions;
}

/**
 * Makes the state of a new session on `itemId`, from the index (the manifests), the warm-up
 * refs that `warmupsFor` chose, and the version of the feed it starts under. The session
 * starts at the warm-up when it has questions, else at the main step. The main manifest and
 * the warm-up questions are copied into the state, so a resume needs neither the feed nor the
 * index, and keeps the version it began with. An item that is not in the index is `not-found`.
 */
export function newSession(
  itemId: string,
  index: ItemsIndex,
  warmupRefs: readonly QuestionRef[],
  feedVersion: number | null,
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
  const warmup = warmupOf(warmupRefs, index);
  return {
    ok: true,
    state: {
      id: newId(),
      manifest,
      warmup,
      step: warmup.length > 0 ? "warmup" : "main",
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
      feedVersion,
    },
  };
}

/**
 * The ids of the check questions, chosen when the main step ends: at most `CHECK_MAX` of the
 * item's questions, first those missed in the main step (the first answer to them was not
 * right), then those that were not asked, then the rest. Each group is in the order of the
 * manifest. A quiz has no check step, and neither has an item with no questions.
 */
export function pickCheck(
  manifest: Manifest,
  answers: readonly SessionAnswer[],
): string[] {
  if (manifest.kind === "quiz") return [];
  const questions = manifest.questions ?? [];
  const firstMain = new Map<string, SessionAnswer>();
  for (const answer of answers) {
    if (answer.step === "main" && !firstMain.has(answer.q)) {
      firstMain.set(answer.q, answer);
    }
  }
  const ids = questions.map((q) => q.id);
  const missed = ids.filter((id) => firstMain.get(id)?.correct === false);
  const unasked = ids.filter((id) => !firstMain.has(id));
  const right = ids.filter((id) => firstMain.get(id)?.correct === true);
  return [...missed, ...unasked, ...right].slice(0, CHECK_MAX);
}
