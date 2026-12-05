import type {
  ChoiceLayout,
  ContentSlideSource,
  QuestionSlideSource,
  TitleSlideSource,
} from "../types";

/*
 * The markup helpers of a narrated deck, ported from `lesson_common.py` in amanda-study. The
 * markup is Preprint's own: Heading, Environment, Figure, Table, Question and Choices (see
 * `.lavish/preprint.css`). It is the author's markup, as it is there: a helper puts the text it
 * is given into the page as it is, so that a slide can hold `<em>`, `<b>` or a drawing. Only
 * `code` escapes its text.
 */

/** A helper was given something it cannot make markup of. The message says how to fix it. */
export class MarkupError extends Error {
  override name = "MarkupError";
}

export const LAYOUTS = ["stacked", "inline", "grid"] as const;

/** The opening slide: the title, the track, and an abstract. */
export function titleSlide(abstract: string, say: string): TitleSlideSource {
  return { kind: "title", abstract, say };
}

/** A teaching slide: a heading, its markup, and what is said. */
export function slide(
  heading: string,
  html: string,
  say: string,
): ContentSlideSource {
  return { kind: "content", heading, html, say };
}

export interface QuestionSlideSpec {
  /** The id in the manifest and in the answer messages: `obs-3`. Unique in the deck. */
  id: string;
  heading: string;
  stem: string;
  options: readonly string[];
  /** The index of the right option, from 0. */
  answer: number;
  why: string;
  say: string;
  /** A figure (markup), above the question or beside it. */
  figure?: string;
  layout?: ChoiceLayout;
  /** `true` puts an upright figure to the left of the question; `"wide"` gives it half the slide. */
  beside?: boolean | "wide";
}

/**
 * A slide with a question that marks itself. `beside` puts an upright figure to the left of the
 * question instead of above it; `"wide"` gives the figure half the slide, for two jugs side by
 * side. The key (`answer`), the options and the `why` are checked by `validateDeck`, which names
 * the slide.
 */
export function questionSlide(spec: QuestionSlideSpec): QuestionSlideSource {
  const beside: unknown = spec.beside;
  if (beside !== undefined && !isBeside(beside)) {
    throw new MarkupError(
      `beside=${JSON.stringify(beside)}: a figure sits beside its question as true or "wide".`,
    );
  }
  const layout: unknown = spec.layout;
  if (layout !== undefined && !isLayout(layout)) {
    throw new MarkupError(
      `layout=${JSON.stringify(layout)}: the choices are laid out as ${LAYOUTS.slice(0, -1).join(", ")} or ${LAYOUTS.at(-1) ?? ""}.`,
    );
  }
  return {
    kind: "question",
    heading: spec.heading,
    figure: spec.figure ?? "",
    say: spec.say,
    question: {
      id: spec.id,
      stem: spec.stem,
      options: [...spec.options],
      answer: spec.answer,
      why: spec.why,
      layout: layout ?? "stacked",
      beside: beside ?? false,
    },
  };
}

function isBeside(value: unknown): value is boolean | "wide" {
  return value === true || value === false || value === "wide";
}

function isLayout(value: unknown): value is ChoiceLayout {
  return LAYOUTS.some((layout) => layout === value);
}
