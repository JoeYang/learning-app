import type { Question, Screen } from "@joes-learning-app/schema";
import type { CheckOptions, CheckResult } from "./check/types";

/**
 * What a builder needs to turn text into sound. `speak` answers the bytes of an MP3. The real
 * one asks the owner API (see `owner/client.ts`); a test passes a fake, and `--silent` passes one
 * that makes silence.
 */
export interface Speaker {
  speak(text: string, voice: string): Promise<Uint8Array>;
}

/**
 * Who makes the speech of an item. `polly` is the default: the owner API of the site, which asks
 * Amazon Polly. `edge-tts` is the unofficial Edge read-aloud service, run on this machine by the
 * `edge-tts` tool. A source with no engine uses `polly`.
 */
export type SpeechEngine = "polly" | "edge-tts";

/**
 * The look of a deck, which is the screen of the topic that lists it: `phone` is built for a
 * phone held upright, with short slides and large text, and `desktop` is built for a 16:9
 * page, with room for figures. A deck that no topic lists has no look, and is built as it
 * always was.
 */
export type DeckLook = Screen;

/** The voices that the `edge-tts` engine takes: male British voices for the trial content. */
export const EDGE_TTS_VOICES = [
  "en-GB-RyanNeural",
  "en-GB-ThomasNeural",
] as const;

/** How the choices of a question are laid out: one under another, in a row, or in two columns. */
export type ChoiceLayout = "stacked" | "inline" | "grid";

/**
 * A question on a slide. `answer` is the index of the right option, from 0, as in the manifest.
 * `stem`, `options` and `why` are markup, written by the author. `beside` puts an upright figure
 * to the left of the question instead of above it; `"wide"` gives the figure half the slide.
 */
export interface QuestionSource {
  id: string;
  stem: string;
  options: string[];
  answer: number;
  why: string;
  layout: ChoiceLayout;
  beside: boolean | "wide";
  /** The heading of the teaching slide that this question tests (see `questionSlide`). */
  teaches?: string;
}

/**
 * A question that no slide shows: it is asked only by the check that ends a session. It has the
 * fields of a question on a slide, and no `say`, heading, figure or layout, since no slide holds
 * it. `teaches` is the heading of the teaching slide that it tests, so that a miss can link back
 * to that slide; it is required here, since a check question has no slide to carry the link.
 */
export interface CheckQuestionSource {
  id: string;
  stem: string;
  options: string[];
  answer: number;
  why: string;
  teaches: string;
}

/** The opening slide: the title, the track and a short abstract. */
export interface TitleSlideSource {
  kind: "title";
  abstract: string;
  say: string;
}

/** A teaching slide: a heading and markup. */
export interface ContentSlideSource {
  kind: "content";
  heading: string;
  html: string;
  say: string;
}

/** A slide that asks a question, with an optional figure (markup) above or beside it. */
export interface QuestionSlideSource {
  kind: "question";
  heading: string;
  figure: string;
  question: QuestionSource;
  /**
   * Question slides are not spoken: the slide shows everything that the question needs. A `say`
   * here is left over from before, and the build ignores it; sources are taking it out.
   */
  say?: string;
}

export type SlideSource =
  TitleSlideSource | ContentSlideSource | QuestionSlideSource;

/**
 * A narrated deck. Each slide has one narration text (`say`). The questions of the slides go
 * into the manifest, in the order of the slides, and `check` (if any) follows them. `engine`
 * says who speaks (default `polly`). `voice` is a name from `SPEECH_VOICES` for `polly`, or
 * from `EDGE_TTS_VOICES` for `edge-tts`; left out, the engine uses its default.
 */
export interface DeckSource {
  id: string;
  version: number;
  title: string;
  track: string;
  engine?: SpeechEngine;
  voice?: string;
  slides: SlideSource[];
  /** Questions that no slide shows, for the check at the end of a session (see `CheckQuestionSource`). */
  check?: CheckQuestionSource[];
}

/** One chapter of a listen: its title, and the text that is spoken. */
export interface ChapterSource {
  title: string;
  text: string;
}

/**
 * A narrated listen: one audio file with chapters. `questions` are the manifest's own questions,
 * written as plain text: a listen has no page to show them in, so the app asks them after it.
 */
export interface ListenSource {
  id: string;
  version: number;
  title: string;
  track: string;
  engine?: SpeechEngine;
  voice?: string;
  chapters: ChapterSource[];
  questions?: Question[];
}

/** What a builder can build. */
export type ItemSource = DeckSource | ListenSource;

/**
 * One fault in a source, found before anything is spoken. `where` names the place (`slide 3`,
 * `chapter 2`, `question obs-4`, or the whole source), so that an author can go to it.
 */
export interface BuildProblem {
  where: string;
  message: string;
}

/**
 * What `buildItem` takes. `outDir` is the item folder to make: it is replaced as a whole, and
 * only after the new one has passed the checker. `cacheDir` is where spoken clips are kept
 * (default: `.cache/narration` at the root). `maxBytes`, `check` and `writeFile` are for a
 * test: it sets a small cap, makes the check refuse, or makes a write fail.
 */
export interface BuildOptions {
  outDir: string;
  speaker: Speaker;
  cacheDir?: string;
  maxBytes?: number;
  /** True when the speaker makes silence: the data block of a deck then says `silent`. */
  silent?: boolean;
  check?: (folder: string, options?: CheckOptions) => Promise<CheckResult>;
  writeFile?: (path: string, data: string | Uint8Array) => Promise<void>;
}

/** What `buildItem` answers when the item is built, and has passed the checker. */
export interface BuildResult {
  /** The item folder that was made. */
  path: string;
  /** The size of the entry file, in bytes. */
  bytes: number;
  /** The number of slides (a deck) or chapters (a listen). */
  count: number;
  /** The `minutes` that the manifest says. */
  minutes: number;
  /** Clips that were spoken by the speech route in this build. */
  spoken: number;
  /** Clips that were read from the cache. */
  cached: number;
}
