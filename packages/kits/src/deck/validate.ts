import { manifestSchema } from "@joes-learning-app/schema";
import { narrationProblems, voiceProblems } from "../narration/rules";
import { asRecord, list, text } from "../lenient";
import {
  questionProblems,
  type QuestionEntry,
  type QuestionFacts,
} from "../questions";
import type { BuildProblem, DeckSource } from "../types";
import {
  checkPlace,
  deckManifest,
  questionPlaces,
  teachingSlides,
} from "./manifest";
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
 *   (see `questions.ts`). The questions of the slides and the check questions (`check`, which no
 *   slide shows) are one list for these rules, and a problem of a check question says
 *   `check question 2`;
 * - a question that names the slide that teaches it (`teaches`) names exactly one teaching slide
 *   before it; a check question must name one, and it may be any teaching slide of the deck;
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
    // A question slide is not spoken, so a say left on one is not read, and not checked.
    if (kind !== "question") out.push(...narrationProblems(slide.say, where));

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
    if (asked !== undefined) entries.push({ where, question: facts(asked) });
  });

  if (source.check !== undefined && !Array.isArray(source.check)) {
    out.push({
      where: "deck",
      message:
        "check is not a list. Give a list of check questions, or leave it out.",
    });
  }
  list(source.check).forEach((raw, index) => {
    const where = checkPlace(index);
    const asked = asRecord(raw);
    const name = text(asked.teaches);
    // No slide shows a check question, so any teaching slide of the deck can teach it.
    const found = teachingSlides(slides, slides.length, name).length;
    if (name === "") {
      out.push({
        where,
        message:
          "a check question names the slide that teaches it. Add teaches, with the heading of a slide made with slide().",
      });
    } else if (found !== 1) {
      out.push({
        where,
        message:
          found === 0
            ? `teaches ${JSON.stringify(name)}, but no teaching slide of the deck has that heading. Name the heading of a slide made with slide().`
            : `teaches ${JSON.stringify(name)}, but ${String(found)} teaching slides have that heading. Give them different headings.`,
      });
    }
    entries.push({ where, question: facts(asked) });
  });

  out.push(...questionProblems(entries, { markup: true }));
  if (figures.some((n, i) => n !== i + 1)) {
    out.push({
      where: "figures",
      message: `figures are numbered ${figures.join(", ")}, and they must be numbered 1 to ${String(figures.length)} in order.`,
    });
  }
  out.push(...manifestProblems(source));
  return out;
}

/** What the question rules need of a question of the source, a slide's or a check question. */
function facts(asked: Record<string, unknown>): QuestionFacts {
  return {
    id: text(asked.id),
    text: text(asked.stem),
    options: list(asked.options).map(text),
    answer: asked.answer as number,
    why: text(asked.why),
  };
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
function manifestProblems(source: DeckSource): BuildProblem[] {
  const draft = manifestSchema.safeParse(deckManifest(source, 1));
  if (draft.success) return [];
  const places = questionPlaces(source);
  const out: BuildProblem[] = [];
  for (const issue of draft.error.issues) {
    const [top, index, field] = issue.path;
    if (top !== "questions") {
      out.push({
        where: "deck",
        message: `${issue.path.join(".") || "the deck"}: ${issue.message}.`,
      });
    } else if (issue.code === "too_big") {
      out.push({
        where:
          (typeof index === "number" ? places[index] : undefined) ?? "deck",
        message:
          typeof index === "number"
            ? `the question's ${FIELD_NAMES[String(field)] ?? "text"} is too long (${issue.message}).`
            : `a deck has too many questions (${issue.message}).`,
      });
    }
  }
  return out;
}
