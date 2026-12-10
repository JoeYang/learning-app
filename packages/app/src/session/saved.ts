import {
  ANSWER_STEPS,
  LIMITS,
  RATINGS,
  manifestSchema,
  questionSchema,
  slugId,
  utcTimestamp,
  uuid,
} from "@joes-learning-app/schema";
import { z } from "zod";
import type { SessionState } from "./types";

/**
 * The format of a saved session. Change it, and raise it, when `SessionState` changes in a way
 * that an old record cannot meet: the app then drops the old record, with a note, and never
 * tries to read it.
 */
export const SAVED_VERSION = 1;

const answerSchema = z.strictObject({
  step: z.enum(ANSWER_STEPS),
  item: slugId,
  q: slugId,
  choice: z
    .int()
    .min(0)
    .max(LIMITS.optionsMax - 1)
    .nullable(),
  correct: z.boolean(),
  firstTry: z.boolean(),
  slide: z.int().min(1).nullable(),
});

/**
 * The most answers a session can hold: 30 questions of the main item, 30 of the check, and the
 * 5 warm-up answers that a session saved before warm-ups were taken out may hold.
 */
const ANSWERS_MAX = LIMITS.warmupMax + 2 * LIMITS.questionsMax;

const stateSchema: z.ZodType<SessionState> = z
  .strictObject({
    id: uuid,
    manifest: manifestSchema,
    // Tolerated, for a session saved before warm-ups were taken out: it is checked as it was,
    // and dropped, because the state has no warm-up.
    warmup: z
      .array(
        z.strictObject({
          item: slugId,
          title: z.string().max(LIMITS.title),
          question: questionSchema,
        }),
      )
      .max(LIMITS.warmupMax)
      .optional(),
    step: z.enum([...ANSWER_STEPS, "done"]),
    index: z.int().min(0),
    check: z.array(slugId).max(LIMITS.questionsMax),
    answers: z.array(answerSchema).max(ANSWERS_MAX),
    progress: z
      .strictObject({ at: z.int().min(1), of: z.int().min(1) })
      .refine((p) => p.at <= p.of, "must not be greater than of")
      .nullable(),
    listenPosition: z.number().min(0).max(Number.MAX_SAFE_INTEGER),
    mainFinished: z.boolean(),
    rating: z.enum(RATINGS).nullable(),
    startedAt: utcTimestamp,
    finishedAt: utcTimestamp.nullable(),
    rev: z.int().min(0),
    // Tolerated, for a session saved before the feed was taken out (#35), or none for one saved
    // before T-12: it is checked as it was, and dropped, because the state has no feed version.
    feedVersion: z.int().min(0).nullable().optional(),
  })
  .superRefine((s, ctx) => {
    const fail = (path: string, message: string) => {
      ctx.addIssue({ code: "custom", path: [path], message });
    };
    const questions = s.manifest.questions ?? [];
    if (s.step === "warmup" && s.index >= (s.warmup?.length ?? 0)) {
      fail("index", "must be the place of a warm-up question");
    }
    if (s.step === "check") {
      if (s.index >= s.check.length) {
        fail("index", "must be the place of a check question");
      }
      if (s.check.some((id) => !questions.some((q) => q.id === id))) {
        fail("check", "names a question that the manifest does not have");
      }
    }
    if (s.step === "main") {
      const limit = s.manifest.kind === "quiz" ? questions.length : 1;
      if (s.index >= limit) {
        fail("index", "must be the place of a question of the item");
      }
    }
    if (s.manifest.kind === "quiz" && s.check.length > 0) {
      fail("check", "a quiz has no check step");
    }
    if (s.step === "done" && s.finishedAt === null) {
      fail("finishedAt", "a finished session has a finish time");
    }
    if (s.step !== "done" && s.finishedAt !== null) {
      fail("finishedAt", "only a finished session has a finish time");
    }
    if (s.step !== "done" && s.rating !== null) {
      fail("rating", "a rating comes on the done screen");
    }
  })
  // A session has no warm-up now: its questions are dropped, and one that stopped in a warm-up
  // resumes at its main item. It has no feed version either: that is dropped too.
  .transform((s): SessionState => {
    const { step } = s;
    const state: SessionState & { warmup?: unknown; feedVersion?: unknown } =
      step === "warmup" ? { ...s, step: "main", index: 0 } : { ...s, step };
    delete state.warmup;
    delete state.feedVersion;
    return state;
  });

const savedSchema = z.strictObject({
  version: z.literal(SAVED_VERSION),
  state: stateSchema,
});

/** What is kept for a session: the state, and the format it is written in. */
export interface SavedSession {
  readonly version: typeof SAVED_VERSION;
  readonly state: SessionState;
}

export type ParsedSaved =
  | { readonly ok: true; readonly state: SessionState }
  | { readonly ok: false; readonly reason: string };

export function toSaved(state: SessionState): SavedSession {
  return { version: SAVED_VERSION, state };
}

/**
 * Reads a record from the store. It never throws. A record in another format version is refused
 * by its version, with both versions named, and anything else that does not fit is "damaged",
 * with the first field that is wrong. A record that stopped in a warm-up (saved before warm-ups
 * were taken out) is read as the main step, at its first place.
 */
export function parseSaved(raw: unknown): ParsedSaved {
  if (typeof raw === "object" && raw !== null && "version" in raw) {
    const version = raw.version;
    if (typeof version === "number" && version !== SAVED_VERSION) {
      return {
        ok: false,
        reason: `unknown format version ${String(version)} (this app reads version ${String(SAVED_VERSION)})`,
      };
    }
  }
  const parsed = savedSchema.safeParse(raw);
  if (parsed.success) return { ok: true, state: parsed.data.state };
  const issue = parsed.error.issues[0];
  const where = issue?.path.join(".") ?? "";
  return {
    ok: false,
    reason: `damaged: ${where === "" ? "(whole record)" : where}: ${issue?.message ?? "does not fit"}`,
  };
}
