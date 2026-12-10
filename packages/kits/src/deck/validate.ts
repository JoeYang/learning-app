import { manifestSchema } from "@joes-learning-app/schema";
import { narrationProblems, voiceProblems } from "../narration/rules";
import { asRecord, list, text } from "../lenient";
import { questionProblems, type QuestionEntry } from "../questions";
import type { BuildProblem, DeckSource } from "../types";
import { deckManifest, teachingSlides } from "./manifest";
import { visibleText } from "./markup";

/** The most visible words on one slide; the voice carries the rest. Same limit as amanda-study. */
export const MAX_WORDS = 90;

/**
 * Every problem that must be fixed before a deck is spoken or built: an empty list when it is
 * sound. Each message names its slide (`slide 3`), or the deck. These are the rules of
 * `validate()` in amanda-study, and the build stops on any of them before it makes a speech
 * call:
 *
 * - the deck has slides, and each has narration that is not blank, not over `SPEECH_MAX_CHARS`
 *   and has no symbol that a voice reads badly;
 * - no slide has more than 90 visible words;
 * - each question has 3 to 5 different options, an answer that is one of them, a `why` and a
 *   unique slug id, and from 3 questions the key does not show in its place or its length
 *   (see `questions.ts`);
 * - a question that names the slide that teaches it (`teaches`) names exactly one teaching slide
 *   before it;
 * - figures are numbered 1, 2, 3 in order;
 * - the engine is `polly` or `edge-tts`, and the voice is one of the voices of that engine
 *   (`SPEECH_VOICES` or `EDGE_TTS_VOICES`);
 * - the manifest that the deck makes would pass the schema (the id, the title, the length of a
 *   question's text, and so on), so a fault there does not cost a speech call either.
 */
export function validateDeck(source: DeckSource): BuildProblem[] {
  const out: BuildProblem[] = [
    ...voiceProblems(source.voice, "deck", source.engine),
  ];
  const slides: unknown[] = Array.isArray(source.slides) ? source.slides : [];
  if (slides.length === 0) {
    out.push({
      where: "deck",
      message: "the deck has no slides. Add a title slide and some slides.",
    });
  }

  const entries: QuestionEntry[] = [];
  const figures: number[] = [];
  slides.forEach((raw, index) => {
    const where = `slide ${String(index + 1)}`;
    const slide = asRecord(raw);
    const kind = slide.kind;
    if (kind !== "title" && kind !== "content" && kind !== "question") {
      out.push({
        where,
        message: `the slide kind ${JSON.stringify(kind)} is not title, content or question. Make slides with titleSlide, slide and questionSlide.`,
      });
      return;
    }
    out.push(...narrationProblems(slide.say, where));

    const asked = kind === "question" ? asRecord(slide.question) : undefined;
    const body =
      kind === "title"
        ? text(slide.abstract)
        : kind === "content"
          ? text(slide.html)
          : text(slide.figure);
    const seen = [
      kind === "title" ? "" : text(slide.heading),
      body,
      ...(asked === undefined
        ? []
        : [text(asked.stem), ...list(asked.options).map(text)]),
    ].join(" ");
    const words = visibleText(seen).split(" ").filter(Boolean).length;
    if (words > MAX_WORDS) {
      out.push({
        where,
        message: `${String(words)} words on the slide, and the most is ${String(MAX_WORDS)}. The voice can carry the rest: move words into the narration.`,
      });
    }
    for (const m of body.matchAll(/<b>Figure (\d+)<\/b>/g)) {
      figures.push(Number(m[1]));
    }
    if (asked?.teaches !== undefined) {
      const name = text(asked.teaches);
      const found = teachingSlides(slides, index, name).length;
      if (found !== 1) {
        out.push({
          where,
          message:
            found === 0
              ? `teaches ${JSON.stringify(name)}, but no teaching slide before this question has that heading. Name the heading of a slide made with slide(), earlier in the deck.`
              : `teaches ${JSON.stringify(name)}, but ${String(found)} teaching slides before this question have that heading. Give them different headings.`,
        });
      }
    }
    if (asked !== undefined) {
      entries.push({
        where,
        question: {
          id: text(asked.id),
          text: text(asked.stem),
          options: list(asked.options).map(text),
          answer: asked.answer as number,
          why: text(asked.why),
        },
      });
    }
  });

  out.push(...questionProblems(entries, { markup: true }));
  if (figures.some((n, i) => n !== i + 1)) {
    out.push({
      where: "figures",
      message: `figures are numbered ${figures.join(", ")}, and they must be numbered 1 to ${String(figures.length)} in order.`,
    });
  }
  out.push(...manifestProblems(source, entries));
  return out;
}

/** What an author calls the fields of a question in the manifest. */
const FIELD_NAMES: Readonly<Record<string, string>> = {
  prompt: "text",
  options: "option",
  why: "why",
};

/**
 * What the schema says of the manifest that this deck makes. The checks that `questionProblems`
 * already makes are left out, so a fault is not reported twice: what is left is the id, the
 * version, the title and the track, and the sizes of a question's text, an option and a `why`.
 */
function manifestProblems(
  source: DeckSource,
  entries: readonly QuestionEntry[],
): BuildProblem[] {
  const draft = manifestSchema.safeParse(deckManifest(source, 1));
  if (draft.success) return [];
  const out: BuildProblem[] = [];
  for (const issue of draft.error.issues) {
    const [top, index, field] = issue.path;
    if (top !== "questions") {
      out.push({
        where: "deck",
        message: `${issue.path.join(".") || "the deck"}: ${issue.message}.`,
      });
    } else if (issue.code === "too_big") {
      const entry = typeof index === "number" ? entries[index] : undefined;
      out.push({
        where: entry?.where ?? "deck",
        message:
          typeof index === "number"
            ? `the question's ${FIELD_NAMES[String(field)] ?? "text"} is too long (${issue.message}).`
            : `a deck has too many questions (${issue.message}).`,
      });
    }
  }
  return out;
}
