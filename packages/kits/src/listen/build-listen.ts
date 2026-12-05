import { manifestSchema, type Manifest } from "@joes-learning-app/schema";
import { BuildError } from "../errors";
import { Mp3Error, joinMp3, mp3Info } from "../narration/mp3";
import { NarrationError, narrate } from "../narration/narrate";
import type { ListenSource, Speaker } from "../types";
import { listenManifest } from "./manifest";
import { splitText } from "./split";
import { validateListen } from "./validate";

export interface BuildListenOptions {
  speaker: Speaker;
  /** Default: `DEFAULT_CACHE_DIR` of the narration cache. */
  cacheDir?: string;
}

/** What `buildListen` makes: the manifest, the one MP3, and how many clips were spoken or read from the cache. */
export interface BuiltListen {
  manifest: Manifest;
  audio: Uint8Array;
  spoken: number;
  cached: number;
}

/**
 * Builds a listen: one MP3 with chapters, and its manifest. It validates first, and stops
 * before any speech call on a problem. Each chapter's text is cut into pieces (see
 * `splitText`), the pieces are spoken, or read from the cache, and the clips are joined. The
 * start of a chapter is the sum of the lengths of the clips before it, so the first is at 0 and
 * the audio lasts as long as all the clips. `minutes` is the length rounded up, and a listen
 * may last at most 60.
 */
export async function buildListen(
  source: ListenSource,
  options: BuildListenOptions,
): Promise<BuiltListen> {
  const problems = validateListen(source);
  if (problems.length > 0) throw new BuildError(problems);

  const pieces = source.chapters.flatMap((chapter, index) =>
    splitText(chapter.text).map((piece) => ({ chapter: index, piece })),
  );
  const narration = await narrate(
    pieces.map((p) => p.piece),
    {
      speaker: options.speaker,
      ...(source.engine === undefined ? {} : { engine: source.engine }),
      ...(source.voice === undefined ? {} : { voice: source.voice }),
      ...(options.cacheDir === undefined ? {} : { cacheDir: options.cacheDir }),
      label: (i) => `chapter ${String((pieces[i]?.chapter ?? 0) + 1)}`,
    },
  );

  const starts: number[] = source.chapters.map(() => 0);
  let elapsed = 0;
  let current = -1;
  pieces.forEach(({ chapter }, i) => {
    if (chapter !== current) {
      starts[chapter] = Math.round(elapsed * 1000) / 1000;
      current = chapter;
    }
    elapsed += narration.clips[i]?.seconds ?? 0;
  });

  let audio: Uint8Array;
  try {
    audio = joinMp3(narration.clips.map((clip) => clip.bytes));
  } catch (error) {
    if (!(error instanceof Mp3Error)) throw error;
    throw new NarrationError(`the clips cannot be joined: ${error.message}`, {
      cause: error,
    });
  }
  const total = mp3Info(audio).seconds;
  const minutes = Math.max(1, Math.ceil(total / 60));
  const parsed = manifestSchema.safeParse(
    listenManifest(source, minutes, starts),
  );
  if (!parsed.success) {
    throw new BuildError(
      parsed.error.issues.map((issue) => ({
        where: "listen",
        message:
          issue.path[0] === "minutes"
            ? `the audio lasts ${(total / 60).toFixed(1)} minutes, and an item may take at most 60. Shorten the text.`
            : `${issue.path.join(".")}: ${issue.message}.`,
      })),
    );
  }
  return {
    manifest: parsed.data,
    audio,
    spoken: narration.spoken,
    cached: narration.cached,
  };
}
