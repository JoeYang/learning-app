import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { manifestSchema, type Manifest } from "@joes-learning-app/schema";
import { bridgeClientScript } from "../bridge-client";
import { BuildError } from "../errors";
import type { Clip } from "../narration/narrate";
import { escapeHtml } from "../templates/common";
import type {
  BuildProblem,
  DeckLook,
  DeckSource,
  QuestionSlideSource,
  QuestionSource,
  SpeechEngine,
} from "../types";
import { deckManifest, questionPlaces } from "./manifest";
import { lookProblem } from "./look";
import { cols, env } from "./markup";
import { validateDeck } from "./validate";

/** What `renderDeck` makes: the manifest of the item, and its one HTML file. */
export interface RenderedDeck {
  manifest: Manifest;
  html: string;
}

const LETTERS = "ABCDE";

/** A file that sits beside this one, or at the root of the repository. */
function asset(path: string): string {
  return readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
}

/**
 * The time a question slide counts for in the deck's `minutes`. It has no sound, so the time to
 * read it and tap is counted instead: 12 s, the median length of the spoken prompts that question
 * slides had before they went quiet (450 clips, measured on 23 Dec 2026).
 */
export const QUESTION_SECONDS = 12;

/** A clip on a question slide, or no clip on any other slide: each one named by its slide. */
function clipProblems(
  source: DeckSource,
  clips: readonly (Clip | null)[],
): BuildProblem[] {
  return source.slides.flatMap((slide, i) => {
    const where = `slide ${String(i + 1)}`;
    const clip = clips[i] ?? null;
    if (slide.kind === "question" && clip !== null) {
      return [
        {
          where,
          message:
            "this is a question slide, and question slides have no sound, but a clip was given for it.",
        },
      ];
    }
    if (slide.kind !== "question" && clip === null) {
      return [
        {
          where,
          message:
            "no clip of sound was given for this slide. Every slide but a question is spoken.",
        },
      ];
    }
    return [];
  });
}

/** Who spoke the deck, as the data block says it: an engine and a voice, or `silent`. */
export type NarrationVoice = { engine: SpeechEngine; voice: string } | "silent";

/**
 * Makes the one HTML file of a deck, and its manifest, from the source and one clip of sound
 * for each slide. It refuses a deck that has problems (see `validateDeck`) and a number of
 * clips that is not the number of slides. The page holds Preprint (`.lavish/preprint.css`,
 * with its five font faces as data: URIs, and both themes), `deck.css`, the slides, a JSON
 * block with the narration, the sound and the length of each slide, and the engine and the voice
 * that spoke it (or `"silent"`), the bridge client, and
 * `deck.js`. There is no address in it, so it runs offline from a `blob:` URL.
 *
 * `look` is the look of the topic that lists the deck (`phone` or `desktop`). It names the look on
 * the page (`data-look`) and adds the rules of that look after `deck.css`. A deck with no look is
 * rendered as it always was, and any other value is refused.
 */
export function renderDeck(
  source: DeckSource,
  clips: readonly (Clip | null)[],
  narration: NarrationVoice = "silent",
  look?: DeckLook,
): RenderedDeck {
  const problems = validateDeck(source);
  if (problems.length > 0) throw new BuildError(problems);
  if (clips.length !== source.slides.length) {
    throw new BuildError([
      {
        where: "deck",
        message: `the deck has ${String(source.slides.length)} slides, but ${String(clips.length)} places for clips of sound were given. Each slide has one place: a clip, or nothing for a question slide.`,
      },
    ]);
  }
  const misplaced = clipProblems(source, clips);
  if (misplaced.length > 0) throw new BuildError(misplaced);
  const wrongLook = lookProblem(look);
  if (wrongLook !== undefined) throw new BuildError([wrongLook]);
  const questions = source.slides.filter((s) => s.kind === "question").length;
  const seconds =
    clips.reduce((sum, clip) => sum + (clip?.seconds ?? 0), 0) +
    QUESTION_SECONDS * questions;
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  const manifest = parseManifest(source, minutes, seconds);

  const data = {
    narration,
    say: source.slides.map((slide) =>
      slide.kind === "question" ? "" : slide.say,
    ),
    audio: clips.map((clip) =>
      clip === null
        ? ""
        : `data:audio/mpeg;base64,${Buffer.from(clip.bytes).toString("base64")}`,
    ),
    secs: clips.map((clip) =>
      clip === null ? 0 : Math.round(clip.seconds * 1000) / 1000,
    ),
  };
  const html = `<!doctype html>
<html lang="en" data-theme="paper"${look === undefined ? "" : ` data-look="${look}"`}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(source.title)}</title>
<style>
${asset("../../../../.lavish/preprint.css")}${asset("./deck.css")}${look === undefined ? "" : asset(`./look-${look}.css`)}</style>
</head>
<body>
<main class="deck" id="deck"><div class="stage" id="stage">
${slidesHtml(source)}
</div></main>
<div class="words pp" id="words" hidden></div>
<nav class="bar" aria-label="Deck controls">
<button id="back" type="button">Back</button>
<button id="play" type="button" class="primary">Listen</button>
<div class="meter" aria-hidden="true"><div class="meter__fill" id="fill"></div></div>
<span class="clock" id="clock">0:00</span>
<button id="wordsBtn" type="button" aria-expanded="false">Read the words</button>
<button id="speedBtn" type="button">1.2\u00d7 speed</button>
<button id="themeBtn" type="button">Night</button>
<button id="next" type="button" data-study-next>Next</button>
</nav>
<audio id="narration" preload="auto"></audio>
${dataBlock(data)}
${bridgeClientScript()}
<script>
${asset("./deck.js")}</script>
</body>
</html>
`;
  return { manifest, html };
}

/**
 * The data of the deck as JSON inside a script element that its own text cannot close: every
 * `<` becomes `\u003c`, which JSON reads as the same character.
 */
export function dataBlock(data: unknown): string {
  return `<script type="application/json" id="deck-data">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`;
}

/** The manifest, checked with the schema. Each issue names the slide or check question that it is about. */
function parseManifest(
  source: DeckSource,
  minutes: number,
  seconds: number,
): Manifest {
  const parsed = manifestSchema.safeParse(deckManifest(source, minutes));
  if (parsed.success) return parsed.data;
  const places = questionPlaces(source);
  const problems: BuildProblem[] = parsed.error.issues.map((issue) => {
    const [top, index] = issue.path;
    const place =
      top === "questions" && typeof index === "number"
        ? places[index]
        : undefined;
    const message =
      top === "minutes"
        ? `the deck takes ${(seconds / 60).toFixed(1)} minutes (its narration, and ${String(QUESTION_SECONDS)} seconds for each question), and an item may take at most 60. Shorten the deck.`
        : `${issue.path.join(".") || "the manifest"}: ${issue.message}.`;
    return {
      where: place ?? "deck",
      message,
    };
  });
  throw new BuildError(problems);
}

function slidesHtml(source: DeckSource): string {
  const total = source.slides.length;
  const asked = source.slides.some((slide) => slide.kind === "question");
  let heading = 0;
  let number = 0;
  return source.slides
    .map((slide, index) => {
      let body: string;
      if (slide.kind === "title") {
        body =
          `<header class="pp pp-title"><h1 class="pp-title__title">${escapeHtml(source.title)}</h1>` +
          `<p class="pp-title__sub">${escapeHtml(source.track)}</p>` +
          `<p class="pp-title__abstract"><b>In this deck. </b>${slide.abstract}</p></header>`;
      } else {
        heading += 1;
        body = `<h2 class="pp pp-h pp-h--1"><span class="pp-h__num">${String(heading)}</span>${slide.heading}</h2>`;
        if (slide.kind === "content") {
          body += slide.html;
        } else {
          number += 1;
          body += questionBody(slide, number);
        }
      }
      if (asked && index === total - 1) body += tallyHtml(source);
      return (
        `<section class="slide pp slide--${slide.kind}" data-i="${String(index + 1)}"${index === 0 ? "" : " hidden"}>` +
        `<div class="pp-page__header"><span>${escapeHtml(source.title)}</span><span>${escapeHtml(source.track)}</span></div>` +
        `<div class="slide__body">${body}</div>` +
        `<div class="pp-page__footer">Page ${String(index + 1)} of ${String(total)}</div></section>`
      );
    })
    .join("\n");
}

/** The count of right first tries, on the last slide. `deck.js` keeps it up to date. */
function tallyHtml(source: DeckSource): string {
  const count = source.slides.filter((s) => s.kind === "question").length;
  return `<p class="tally" data-tally>You have answered 0 of the ${String(count)} questions so far.</p>`;
}

/** A question slide: the figure above the question, or beside it. */
function questionBody(slide: QuestionSlideSource, number: number): string {
  const asked = questionHtml(slide.question, number);
  const { beside } = slide.question;
  if (beside === false) return slide.figure + asked;
  return cols(slide.figure, asked, { narrow: beside !== "wide" });
}

function questionHtml(q: QuestionSource, number: number): string {
  const choices = q.options
    .map(
      (option, i) =>
        `<li class="pp-choice" role="button" tabindex="0" data-study-choice data-index="${String(i)}">` +
        `<span class="pp-choice__letter">${LETTERS.charAt(i)}</span><span>${option}</span></li>`,
    )
    .join("");
  return (
    `<div class="pp pp-q" data-q="${escapeHtml(q.id)}" data-answer="${String(q.answer)}">` +
    `<span class="pp-q__num">${String(number)}</span>` +
    `<div class="pp-q__body"><div class="pp-q__stem">${q.stem}</div>` +
    `<ol class="pp pp-choices pp-choices--${q.layout}" aria-label="Choices">${choices}</ol>` +
    `${env("solution", q.why, { hidden: true })}</div></div>`
  );
}
