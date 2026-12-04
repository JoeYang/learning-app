import { z } from "zod";
import { LIMITS, slugId } from "./common";

/** The version of the messages an item sends to the app. Changing a message means a new version. */
export const BRIDGE_VERSION = 1;

/** The versions the app and the checker accept. */
export const KNOWN_BRIDGE_VERSIONS: readonly number[] = [BRIDGE_VERSION];

const bridgeVersion = z
  .int()
  .refine(
    (v) => KNOWN_BRIDGE_VERSIONS.includes(v),
    `unknown bridge version; known versions: ${KNOWN_BRIDGE_VERSIONS.join(", ")}`,
  );

/** The fields of a progress report. The events use them too. */
export const progressFields = {
  at: z.int().min(1),
  of: z.int().min(1),
};

/** The fields of an answer. The events use them too. */
export const answerFields = {
  q: slugId,
  choice: z
    .int()
    .min(0)
    .max(LIMITS.optionsMax - 1),
  correct: z.boolean(),
  firstTry: z.boolean(),
};

/** The position cannot pass the total. Use with `refine`, on an object that has `at` and `of`. */
export const atMostOf = (p: { at: number; of: number }) => p.at <= p.of;
export const atMostOfError = {
  error: "must not be greater than of",
  path: ["at"],
};

export const progressMessageSchema = z
  .strictObject({
    bridge: bridgeVersion,
    type: z.literal("progress"),
    ...progressFields,
  })
  .refine(atMostOf, atMostOfError);

export const answerMessageSchema = z.strictObject({
  bridge: bridgeVersion,
  type: z.literal("answer"),
  ...answerFields,
});

export const doneMessageSchema = z.strictObject({
  bridge: bridgeVersion,
  type: z.literal("done"),
});

/** A message an item posts to the app: `study.progress`, `study.answer` or `study.done`. */
export const bridgeMessageSchema = z.discriminatedUnion("type", [
  progressMessageSchema,
  answerMessageSchema,
  doneMessageSchema,
]);

/** The themes the app can ask an item to wear. */
export const THEMES = ["day", "night"] as const;

/**
 * The one message the app posts to an item, when the frame has loaded: the slide to show
 * (`at`, 1 for a new session, the saved slide for a resume) and the theme. An item posts
 * nothing that the app accepts until the app has sent this message.
 */
export const startMessageSchema = z.strictObject({
  bridge: bridgeVersion,
  type: z.literal("start"),
  at: z.int().min(1),
  theme: z.enum(THEMES),
});

/** A message the app posts to an item. Only `start` for now. */
export const hostMessageSchema = z.discriminatedUnion("type", [
  startMessageSchema,
]);

export type ProgressMessage = z.infer<typeof progressMessageSchema>;
export type AnswerMessage = z.infer<typeof answerMessageSchema>;
export type DoneMessage = z.infer<typeof doneMessageSchema>;
export type BridgeMessage = z.infer<typeof bridgeMessageSchema>;
export type StartMessage = z.infer<typeof startMessageSchema>;
export type HostMessage = z.infer<typeof hostMessageSchema>;
export type Theme = (typeof THEMES)[number];
