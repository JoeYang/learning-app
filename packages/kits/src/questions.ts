import { slugId } from "@joes-learning-app/schema";
import { visibleText } from "./deck/markup";
import { text } from "./lenient";
import type { BuildProblem } from "./types";

/** A question must have at least this many options, and at most `OPTIONS_MAX`. */
export const OPTIONS_MIN = 3;
export const OPTIONS_MAX = 5;
/** A pattern in the answers is looked for only from this many questions. */
const PATTERN_FROM = 3;

/** What the rules need of a question. A deck and a listen both give it. */
export interface QuestionFacts {
  id: string;
  /** The question: a stem (markup, on a slide) or a prompt (plain text, in a listen). */
  text: string;
  options: readonly string[];
  /** The index of the right option. */
  answer: number;
  /** The reason that is shown after the answer. */
  why: string;
}

/** A question and the place it is in: `slide 4`, or `question 2`. */
export interface QuestionEntry {
  where: string;
  question: QuestionFacts;
}

export interface QuestionRules {
  /** True when the text, the options and the why are markup, as they are on a slide. */
  markup: boolean;
}

/**
 * Every problem of a list of questions. These are the rules of amanda-study, and a deck and a
 * listen share them:
 *
 * - each question has some text, a unique id that is a slug, 3 to 5 different options, an
 *   answer that is the index of one of them, and a `why`;
 * - with 3 or more questions, the right answer is not always in the same place, and it is
 *   not the longest option in most of the questions, so a learner cannot guess the key.
 *
 * Each message names its place. The pattern rules are checked only when every question is
 * sound, because they need a valid answer in each.
 */
export function questionProblems(
  entries: readonly QuestionEntry[],
  rules: QuestionRules,
): BuildProblem[] {
  const plain = (text: string): string =>
    rules.markup ? visibleText(text) : text.trim();
  const out: BuildProblem[] = [];
  const seen = new Map<string, string>();

  for (const { where, question: q } of entries) {
    const here = (message: string) => out.push({ where, message });
    if (plain(text(q.text)) === "") {
      here("the question has no text. Write what it asks.");
    }
    const id = text(q.id);
    if (!slugId.safeParse(id).success) {
      here(
        `the question id ${JSON.stringify(id)} is not a slug: use lowercase letters and digits, joined by single hyphens, such as "obs-3".`,
      );
    } else if (seen.has(id)) {
      here(
        `the question id ${JSON.stringify(id)} is already used by ${seen.get(id) ?? "another question"}. Ids are unique.`,
      );
    } else {
      seen.set(id, where);
    }
    const options = Array.isArray(q.options) ? (q.options as unknown[]) : [];
    const shown = options.map((o) => plain(text(o)));
    const wrongCount =
      options.length < OPTIONS_MIN || options.length > OPTIONS_MAX;
    const repeated = new Set(shown).size !== shown.length;
    const empty = shown.includes("");
    if (wrongCount || repeated || empty) {
      const also = wrongCount
        ? ""
        : repeated
          ? " that are not all different"
          : " and one is empty";
      here(
        `a question needs ${String(OPTIONS_MIN)} to ${String(OPTIONS_MAX)} different options, and this one has ${String(options.length)}${also}.`,
      );
    }
    if (
      !Number.isInteger(q.answer) ||
      q.answer < 0 ||
      q.answer >= options.length
    ) {
      here(
        `the answer ${JSON.stringify(q.answer)} is not the index of an option: use 0 for the first, up to ${String(Math.max(0, options.length - 1))}.`,
      );
    }
    if (plain(text(q.why)) === "") {
      here(
        'the question has no "why". Add the reason that is shown after the answer.',
      );
    }
  }

  const sound = out.length === 0;
  if (sound && entries.length >= PATTERN_FROM) {
    const facts = entries.map((e) => e.question);
    if (new Set(facts.map((q) => q.answer)).size === 1) {
      out.push({
        where: "questions",
        message: `the right answer is always the option at index ${String(facts[0]?.answer)}. Mix them, so that the key cannot be guessed.`,
      });
    }
    const longest = facts.filter((q) => rightIsLongest(q, plain)).length;
    if (longest * 2 > facts.length) {
      out.push({
        where: "questions",
        message: `the right answer is the longest option in ${String(longest)} of ${String(facts.length)} questions. Make the wrong options as long as the right one.`,
      });
    }
  }
  return out;
}

/** True when the right option is longer than every other one. */
function rightIsLongest(
  q: QuestionFacts,
  plain: (text: string) => string,
): boolean {
  const lengths = q.options.map((o) => plain(o).length);
  const right = lengths[q.answer] ?? 0;
  return lengths.every((length, i) => i === q.answer || right > length);
}
