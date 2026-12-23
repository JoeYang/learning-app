import { escapeHtml } from "../templates/common";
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

/** The environments of Preprint, and the label that each one shows. */
export const ENV_NAMES = {
  definition: "Definition",
  theorem: "Theorem",
  example: "Example",
  note: "Note",
  warning: "Warning",
  solution: "Solution",
} as const;
export type EnvKind = keyof typeof ENV_NAMES;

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
  /** Not spoken: question slides have no voice (see `QuestionSlideSource`). */
  say?: string;
  /** A figure (markup), above the question or beside it. */
  figure?: string;
  /**
   * The heading of the teaching slide (made with `slide`) that this question tests. It must come
   * before the question, and no other teaching slide may share its heading. The manifest gets
   * that slide's number as the question's `slide`, so the app can say "Look again: slide 4".
   */
  teaches?: string;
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
    ...(spec.say === undefined ? {} : { say: spec.say }),
    question: {
      id: spec.id,
      stem: spec.stem,
      options: [...spec.options],
      answer: spec.answer,
      why: spec.why,
      layout: layout ?? "stacked",
      beside: beside ?? false,
      ...(spec.teaches === undefined ? {} : { teaches: spec.teaches }),
    },
  };
}

function isBeside(value: unknown): value is boolean | "wide" {
  return value === true || value === false || value === "wide";
}

function isLayout(value: unknown): value is ChoiceLayout {
  return LAYOUTS.some((layout) => layout === value);
}

export interface EnvOptions {
  number?: number | string;
  title?: string;
  /** Renames the kind: a Theorem can be shown as a Rule. */
  label?: string;
  /** Starts hidden: a Solution shows when its question is answered. */
  hidden?: boolean;
}

/** A Definition, Theorem, Example, Note, Warning or Solution block. */
export function env(
  kind: EnvKind,
  body: string,
  options: EnvOptions = {},
): string {
  if (!Object.hasOwn(ENV_NAMES, kind)) {
    throw new MarkupError(
      `unknown environment ${JSON.stringify(kind)}; use one of ${Object.keys(ENV_NAMES).join(", ")}.`,
    );
  }
  const head =
    (options.label ?? ENV_NAMES[kind]) +
    (options.number === undefined ? "" : ` ${String(options.number)}`);
  const name =
    options.title === undefined || options.title === ""
      ? ""
      : `<span class="pp-env__title">${options.title}</span>`;
  const inner = body.trimStart().startsWith("<") ? body : `<p>${body}</p>`;
  return (
    `<div class="pp pp-env pp-env--${kind}"${options.hidden === true ? " hidden" : ""}>` +
    `<span class="pp-env__label">${head}${name}.</span>` +
    `<div class="pp-env__body">${inner}</div></div>`
  );
}

/** A drawing, or any markup, with a numbered caption. Figures are numbered 1, 2, 3 in order. */
export function figure(
  drawing: string,
  number: number,
  caption: string,
): string {
  return (
    `<figure class="pp pp-fig">${drawing}` +
    `<figcaption class="pp-fig__cap"><b>Figure ${String(number)}</b> ${caption}</figcaption></figure>`
  );
}

/** A ruled table with its numbered caption above it. A row with the wrong number of cells is refused. */
export function table(
  number: number,
  caption: string,
  columns: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  if (rows.some((row) => row.length !== columns.length)) {
    throw new MarkupError(
      `Table ${String(number)}: every row needs ${String(columns.length)} cells.`,
    );
  }
  const head = columns.map((c) => `<th scope="col">${c}</th>`).join("");
  const body = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`)
    .join("");
  return (
    `<div class="pp pp-table"><div class="pp-table__cap"><b>Table ${String(number)}</b> ${caption}</div>` +
    `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`
  );
}

/** The marker over a key term, once, where it is defined. */
export function hl(text: string): string {
  return `<span class="pp-hl">${text}</span>`;
}

/** A numbered list: the steps of a method or of a worked example. */
export function steps(items: readonly string[]): string {
  return `<ol>${items.map((item) => `<li>${item}</li>`).join("")}</ol>`;
}

/** Two columns. `narrow` keeps the left one just wide enough for an upright drawing. */
export function cols(
  left: string,
  right: string,
  options: { narrow?: boolean } = {},
): string {
  return `<div class="cols${options.narrow === true ? " cols--narrow" : ""}"><div>${left}</div><div>${right}</div></div>`;
}

/** Code, as text: it is escaped, so `<` and `&` show as they are written. Lines and indent are kept. */
export function code(text: string): string {
  return `<pre><code>${escapeHtml(text)}</code></pre>`;
}

const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  times: "×",
  divide: "÷",
  minus: "−",
  plusmn: "±",
  deg: "°",
  middot: "·",
  rarr: "→",
  larr: "←",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
  copy: "©",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,15});/gi,
    (whole, name: string) => {
      if (name.startsWith("#")) {
        const point =
          name[1] === "x" || name[1] === "X"
            ? Number.parseInt(name.slice(2), 16)
            : Number.parseInt(name.slice(1), 10);
        return point > 0 && point <= 0x10ffff
          ? String.fromCodePoint(point)
          : whole;
      }
      return ENTITIES[name] ?? whole;
    },
  );
}

/** Tags that end a word: the cells of a table, the items of a list and the blocks of a page. */
const BLOCK_TAG =
  /<\/?(?:p|div|li|ul|ol|br|tr|td|th|table|thead|tbody|figure|figcaption|h[1-6]|pre|section|header|footer|blockquote)\b[^>]*>/gi;

/**
 * The words a reader sees in some markup: no tags, no drawings, entities decoded, and white
 * space made single. A tag of a block, a list item or a table cell ends a word, so that two
 * cells are two words; a tag inside a line (`<em>`, `<b>`) does not. The limit on the words
 * of a slide counts these.
 */
export function visibleText(markup: string): string {
  const noDrawings = markup.replace(/<svg\b[\s\S]*?<\/svg>/gi, " ");
  const noTags = noDrawings.replace(BLOCK_TAG, " ").replace(/<[^>]+>/g, "");
  return decodeEntities(noTags).replace(/\s+/g, " ").trim();
}
