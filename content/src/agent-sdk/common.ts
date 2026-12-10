import {
  slide,
  type ContentSlideSource,
  type SpeechEngine,
} from "@joes-learning-app/kits";

/** The track of the ten parts. */
export const TRACK = "The Claude Agent SDK";

/** The same voice as the Java decks (`content/src/java-ll/common.ts`), as the person chose. */
export const ENGINE: SpeechEngine = "edge-tts";
export const VOICE = "en-GB-RyanNeural";

/**
 * The three steps of every part, in order (docs/content.md, "The Agent SDK course"): the
 * principle and the reasoning behind it, the rules for understanding and using it, then cases.
 * The questions come after the last case, and each names the slide that teaches it.
 */
export const STEPS = ["Principle", "Rules", "Cases"] as const;
export type Step = (typeof STEPS)[number];

/** The mark between the step and the heading: "Rules · The ladder". */
export const STEP_MARK = " · ";

function stepSlide(step: Step) {
  return (heading: string, html: string, say: string): ContentSlideSource =>
    slide(`${step}${STEP_MARK}${heading}`, html, say);
}

/** A slide of step 1: why the idea exists. */
export const principle = stepSlide("Principle");
/** A slide of step 2: how to understand the idea and use it. */
export const rule = stepSlide("Rules");
/** A slide of step 3: a precedent, a case, a worked example. */
export const example = stepSlide("Cases");

/** The heading that `principle`, `rule` or `example` gave a slide, for a question's `teaches`. */
export function heading(step: Step, title: string): string {
  return `${step}${STEP_MARK}${title}`;
}
