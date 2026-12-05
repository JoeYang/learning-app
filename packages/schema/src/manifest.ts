import { z } from "zod";
import { LIMITS, boundedText, slugId } from "./common";

export const ITEM_KINDS = ["deck", "quiz", "listen", "html"] as const;

/**
 * One question. `answer` is the index of the right option; `why` is shown after the answer.
 * `slide` is the slide of a deck that teaches it: the done screen links a miss to it.
 */
export const questionSchema = z
  .strictObject({
    id: slugId,
    prompt: boundedText(LIMITS.prompt),
    options: z
      .array(boundedText(LIMITS.option))
      .min(LIMITS.optionsMin)
      .max(LIMITS.optionsMax),
    answer: z.int().min(0),
    why: boundedText(LIMITS.why),
    slide: z.int().min(1).optional(),
  })
  .refine((q) => q.answer < q.options.length, {
    error: "must be the index of one of the options",
    path: ["answer"],
  });

const questionList = z
  .array(questionSchema)
  .min(1)
  .max(LIMITS.questionsMax)
  .refine(
    (qs) => new Set(qs.map((q) => q.id)).size === qs.length,
    "question ids must be unique",
  );

/** A bare file name next to manifest.json: no folder, no URL. */
const htmlFile = z
  .string()
  .max(LIMITS.entry)
  .regex(
    /^[a-z0-9][a-z0-9_-]*\.html$/,
    "must be a bare file name ending in .html",
  );
const audioFile = z
  .string()
  .max(LIMITS.entry)
  .regex(
    /^[a-z0-9][a-z0-9_-]*\.(?:mp3|m4a)$/,
    "must be a bare file name ending in .mp3 or .m4a",
  );

/**
 * One chapter of a listen: a title and the second at which it starts in the audio. The first
 * chapter starts at 0 and each later one starts after the one before it, so a player can jump to
 * any of them.
 */
export const chapterSchema = z.strictObject({
  title: boundedText(LIMITS.title),
  at: z.number().min(0),
});

const chapterList = z
  .array(chapterSchema)
  .min(1)
  .max(LIMITS.chaptersMax)
  .check((ctx) => {
    const chapters = ctx.value;
    const refuse = (index: number, message: string) => {
      ctx.issues.push({
        code: "custom",
        message,
        input: chapters[index],
        path: [index, "at"],
      });
    };
    if (chapters[0]?.at !== 0) refuse(0, "the first chapter must start at 0");
    for (let i = 1; i < chapters.length; i++) {
      const before = chapters[i - 1];
      const at = chapters[i]?.at;
      if (before !== undefined && at !== undefined && at <= before.at) {
        refuse(i, "must be later than the chapter before it");
      }
    }
  });

const common = {
  id: slugId,
  version: z.int().min(1),
  title: boundedText(LIMITS.title),
  track: boundedText(LIMITS.track),
  minutes: z.int().min(LIMITS.minutesMin).max(LIMITS.minutesMax),
};

/**
 * The manifest of an item, a union on `kind`.
 * A quiz has questions and no entry. The other kinds have an entry and may have questions.
 */
export const manifestSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    ...common,
    kind: z.literal("deck"),
    entry: htmlFile,
    questions: questionList.optional(),
  }),
  z.strictObject({
    ...common,
    kind: z.literal("html"),
    entry: htmlFile,
    questions: questionList.optional(),
  }),
  z.strictObject({
    ...common,
    kind: z.literal("listen"),
    entry: audioFile,
    questions: questionList.optional(),
    chapters: chapterList.optional(),
  }),
  z.strictObject({
    ...common,
    kind: z.literal("quiz"),
    questions: questionList,
  }),
]);

export type Chapter = z.infer<typeof chapterSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Manifest = z.infer<typeof manifestSchema>;
export type ItemKind = (typeof ITEM_KINDS)[number];
