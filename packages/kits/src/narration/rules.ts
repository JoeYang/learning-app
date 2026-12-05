import { SPEECH_MAX_CHARS, SPEECH_VOICES } from "@joes-learning-app/schema";
import {
  EDGE_TTS_VOICES,
  type BuildProblem,
  type SpeechEngine,
} from "../types";

/**
 * Anything but letters, digits, white space and these marks: `. , ; : ? ! ' ’ " “ ” ( ) - – —`.
 * A voice reads a symbol such as `%`, `@`, `<` or an emoji badly, or not at all, so it is
 * written as words. Digits are allowed: the neural voices of Amazon Polly read them well.
 */
const UNSPEAKABLE = /[^\p{L}\p{M}\p{Nd}\s.,;:?!'’"“”()\-–—]/gu;

/** How many odd symbols a message lists. */
const SHOWN = 8;

/**
 * The problems of one text that a voice is to read: it is not blank, it is not longer than the
 * speech route takes (`SPEECH_MAX_CHARS`), and it holds no symbol that a voice reads badly.
 * `where` is the place: `slide 3`. A text that is split into pieces before it is spoken (a
 * chapter of a listen) is not capped as a whole: pass `{ capped: false }`.
 */
export function narrationProblems(
  say: unknown,
  where: string,
  noun = "narration",
  options: { capped?: boolean } = {},
): BuildProblem[] {
  if (typeof say !== "string" || say.trim() === "") {
    return [
      {
        where,
        message: `no ${noun}. Every ${where.split(" ")[0] ?? "part"} has a text that the voice reads.`,
      },
    ];
  }
  const out: BuildProblem[] = [];
  if (options.capped !== false && say.length > SPEECH_MAX_CHARS) {
    out.push({
      where,
      message: `the ${noun} is ${String(say.length)} characters, and the voice takes at most ${String(SPEECH_MAX_CHARS)}. Shorten it.`,
    });
  }
  const odd = [...new Set(say.match(UNSPEAKABLE) ?? [])];
  if (odd.length > 0) {
    const shown = odd.slice(0, SHOWN).join(" ");
    out.push({
      where,
      message: `the ${noun} has ${shown}${odd.length > SHOWN ? " and more" : ""}, which a voice reads badly. Write them as words.`,
    });
  }
  return out;
}

/** The engines that a source may name. A source with none uses `polly`. */
export const SPEECH_ENGINES: readonly SpeechEngine[] = ["polly", "edge-tts"];

/** The voices of an engine: `SPEECH_VOICES` for `polly`, `EDGE_TTS_VOICES` for `edge-tts`. */
export function voicesOf(engine: SpeechEngine): readonly string[] {
  return engine === "edge-tts" ? EDGE_TTS_VOICES : SPEECH_VOICES;
}

/**
 * The problems of the engine and the voice of a source. The engine is `polly` or `edge-tts`, or
 * it is not named (then it is `polly`). The voice must be in the list of that engine, so a Polly
 * voice with the `edge-tts` engine, and the other way round, is refused before any speech. A
 * voice that is not named is fine: the engine has a default.
 */
export function voiceProblems(
  voice: unknown,
  where = "deck",
  engine?: unknown,
): BuildProblem[] {
  if (
    engine !== undefined &&
    !(SPEECH_ENGINES as readonly unknown[]).includes(engine)
  ) {
    return [
      {
        where,
        message: `the engine ${JSON.stringify(engine)} is not one of ${SPEECH_ENGINES.join(", ")}.`,
      },
    ];
  }
  if (voice === undefined) return [];
  const chosen: SpeechEngine = engine === "edge-tts" ? "edge-tts" : "polly";
  const voices = voicesOf(chosen);
  if (typeof voice === "string" && voices.includes(voice)) return [];
  return [
    {
      where,
      message: `the voice ${JSON.stringify(voice)} is not one of ${voices.join(", ")}${chosen === "polly" ? "" : `, the voices of the ${chosen} engine`}.`,
    },
  ];
}
