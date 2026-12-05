import { asRecord, list } from "../lenient";
import type { ListenSource } from "../types";

/** The file name of the entry of a listen: one MP3 with all its chapters. */
export const LISTEN_ENTRY = "listen.mp3";

/** The manifest of a listen, before the schema has looked at it. `starts` is the second of each chapter. */
export function listenManifest(
  source: ListenSource,
  minutes: number,
  starts: readonly number[],
): Record<string, unknown> {
  const questions = list(source.questions);
  return {
    id: source.id,
    version: source.version,
    title: source.title,
    track: source.track,
    kind: "listen",
    minutes,
    entry: LISTEN_ENTRY,
    chapters: list(source.chapters).map((chapter, i) => ({
      title: asRecord(chapter).title,
      at: starts[i] ?? 0,
    })),
    ...(questions.length > 0 ? { questions } : {}),
  };
}
