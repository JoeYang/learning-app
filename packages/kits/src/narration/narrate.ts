import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SPEECH_VOICES } from "@joes-learning-app/schema";
import { EDGE_TTS_VOICES, type SpeechEngine, type Speaker } from "../types";
import { isMp3, mp3Info } from "./mp3";

/** The voice that the speech route uses when a request names none: the first of the list. */
export const DEFAULT_VOICE: string = SPEECH_VOICES[0];

/**
 * Where spoken clips are kept: `.cache/narration` at the root of the repository, which git
 * ignores. A clip is named by what it says and how, so a rebuild does not pay for it again.
 */
export const DEFAULT_CACHE_DIR = fileURLToPath(
  new URL("../../../../.cache/narration", import.meta.url),
);

/** The audio format that the cache keeps. It is part of a clip's key. */
const FORMAT = "mp3";
/** A cached file bigger than this cannot be a clip (the route's text cap gives about 1.3 MB). */
const CLIP_MAX_BYTES = 4_000_000;

/** Speech could not be made or kept. The message names the slide or chapter it was for. */
export class NarrationError extends Error {
  override name = "NarrationError";
}

/** One spoken clip: MP3 bytes, and how long they last. */
export interface Clip {
  bytes: Uint8Array;
  seconds: number;
}

export interface NarrateOptions {
  /** Makes the sound for a text that is not in the cache. */
  speaker: Speaker;
  /** Who speaks. Default: `polly`. */
  engine?: SpeechEngine;
  /**
   * A name from `SPEECH_VOICES` (`polly`) or `EDGE_TTS_VOICES` (`edge-tts`). Default: the first
   * voice of the engine.
   */
  voice?: string;
  /** Default: `DEFAULT_CACHE_DIR`. */
  cacheDir?: string;
  /** Names clip number `index` (from 0) in a message, such as `slide 3`. Default: `clip 1`. */
  label?: (index: number) => string;
}

export interface Narration {
  /** The voice that spoke: the one named, or the default of the engine. */
  voice: string;
  /** One clip for each text, in order. */
  clips: Clip[];
  /** Clips that the speaker made in this run. */
  spoken: number;
  /** Clips that were read from the cache. */
  cached: number;
}

/**
 * Turns each text into a clip of MP3 sound, one after the other.
 *
 * - The key of a clip is the SHA-256 of the voice, the format and the text (and, for an engine
 *   other than `polly`, the engine in front). A text that was spoken
 *   before is read from the cache, and no call is made for it. A changed text or voice is spoken
 *   again.
 * - A cached file is used only when it is whole MP3 sound (`isMp3` and `mp3Info` both pass).
 *   Otherwise the text is spoken again, and the file is replaced.
 * - Speech that is not whole MP3 sound is refused, and is not cached.
 * - A new clip is written to a temp file with a name of its own, then renamed, so that a reader
 *   never sees half a file, and two runs at once do not damage each other.
 * - A fault throws `NarrationError` with the place in its message. A temp file is never left.
 *   Clips that were spoken before the fault stay in the cache, so a retry does not pay for them.
 */
export async function narrate(
  texts: readonly string[],
  options: NarrateOptions,
): Promise<Narration> {
  const { speaker } = options;
  const engine = options.engine ?? "polly";
  const voice =
    options.voice ??
    (engine === "edge-tts" ? EDGE_TTS_VOICES[0] : DEFAULT_VOICE);
  const dir = options.cacheDir ?? DEFAULT_CACHE_DIR;
  const label = options.label ?? ((i: number) => `clip ${String(i + 1)}`);

  try {
    await mkdir(dir, { recursive: true });
  } catch (error) {
    throw new NarrationError(
      `could not use the narration cache folder ${dir}: ${codeOf(error)}. Nothing was spoken.`,
      { cause: error },
    );
  }

  const clips: Clip[] = [];
  let spoken = 0;
  let cached = 0;
  for (const [index, text] of texts.entries()) {
    const where = label(index);
    const path = join(dir, `${keyOf(engine, voice, text)}.${FORMAT}`);

    const kept = await readCached(path);
    if (kept !== undefined) {
      clips.push(kept);
      cached += 1;
      continue;
    }

    let audio: Uint8Array;
    try {
      audio = await speaker.speak(text, voice);
    } catch (error) {
      throw new NarrationError(
        `${where}: no speech was made: ${messageOf(error)}`,
        {
          cause: error,
        },
      );
    }
    const clip = soundOf(audio, where);
    await save(path, audio, where);
    clips.push(clip);
    spoken += 1;
  }
  return { clips, voice, spoken, cached };
}

/**
 * The key of a clip. The voice and the format hold no NUL, so the parts cannot blur. A Polly key
 * is what it always was, so the clips in the cache stay valid; any other engine adds its name in
 * front, so that two engines never share a clip.
 */
function keyOf(engine: SpeechEngine, voice: string, text: string): string {
  const head = engine === "polly" ? "" : `${engine}\0`;
  return createHash("sha256")
    .update(`${head}${voice}\0${FORMAT}\0${text}`)
    .digest("hex");
}

/** A clip from the cache, or undefined when the file is missing or is not whole MP3 sound. */
async function readCached(path: string): Promise<Clip | undefined> {
  try {
    if ((await stat(path)).size > CLIP_MAX_BYTES) return undefined;
    const bytes = await readFile(path);
    if (!isMp3(bytes)) return undefined;
    return { bytes, seconds: mp3Info(bytes).seconds };
  } catch {
    return undefined; // missing, unreadable or damaged: speak it again
  }
}

/** The clip for speech, or a NarrationError when it is not whole MP3 sound. */
function soundOf(audio: unknown, where: string): Clip {
  if (!(audio instanceof Uint8Array)) {
    throw new NarrationError(`${where}: the voice service returned no sound.`);
  }
  if (!isMp3(audio)) {
    throw new NarrationError(
      `${where}: the voice service returned ${String(audio.length)} bytes that are not MP3 sound. Nothing was saved.`,
    );
  }
  try {
    return { bytes: audio, seconds: mp3Info(audio).seconds };
  } catch (error) {
    throw new NarrationError(
      `${where}: the voice service returned damaged MP3 sound: ${messageOf(error)} Nothing was saved.`,
      { cause: error },
    );
  }
}

/** Writes the clip to a temp file with its own name, then renames it onto its key. */
async function save(
  path: string,
  audio: Uint8Array,
  where: string,
): Promise<void> {
  const temp = `${path}.${String(process.pid)}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, audio, { flag: "wx" });
    await rename(temp, path);
  } catch (error) {
    await rm(temp, { force: true }).catch(() => undefined);
    throw new NarrationError(
      `${where}: could not save the clip in the narration cache: ${codeOf(error)}.`,
      { cause: error },
    );
  }
}

function codeOf(error: unknown): string {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : messageOf(error);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
