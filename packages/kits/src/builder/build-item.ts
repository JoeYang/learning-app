import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { ITEM_MAX_BYTES, type Manifest } from "@joes-learning-app/schema";
import { checkItem } from "../check/check-item";
import { renderDeck } from "../deck/render";
import { validateDeck } from "../deck/validate";
import { BuildError, WriteError } from "../errors";
import { LISTEN_ENTRY } from "../listen/manifest";
import { buildListen } from "../listen/build-listen";
import { type Clip, narrate } from "../narration/narrate";
import type {
  BuildOptions,
  BuildResult,
  DeckSource,
  ItemSource,
  ListenSource,
} from "../types";
import { DECK_ENTRY } from "../deck/manifest";
import { deckLook } from "./deck-look";

/** What a source is, by its shape: a deck has slides, and a listen has chapters. */
export function sourceKind(source: unknown): "deck" | "listen" | undefined {
  const parts = source as { slides?: unknown; chapters?: unknown } | null;
  if (typeof parts !== "object" || parts === null) return undefined;
  if (Array.isArray(parts.slides)) return "deck";
  if (Array.isArray(parts.chapters)) return "listen";
  return undefined;
}

/** What a build makes before it is written: the manifest, and the one entry file. */
interface Made {
  manifest: Manifest;
  entryName: string;
  entry: string | Uint8Array;
  count: number;
  spoken: number;
  cached: number;
}

/**
 * Builds an item, from a deck or a listen source, into the folder `outDir`. It works in this
 * order, and each step stops at its first fault:
 *
 * 1. It validates, narrates and renders, as a deck or a listen by the shape of the source. A
 *    problem in the source stops it before any speech call. A deck is rendered in the look of
 *    the topic that lists it (`deckLook`), or in no look when no topic does.
 * 2. An entry over the size limit (`ITEM_MAX_BYTES`) is refused before anything is written.
 * 3. It writes `manifest.json` and the entry into a new folder beside `outDir`.
 * 4. It runs the checker (`checkItem`) on that folder. The item must pass it.
 * 5. Only then does it put the folder in place: the old `outDir` is renamed aside, the new
 *    folder is renamed in, and the old one is removed.
 *
 * A content problem, a speech fault, a check refusal and a write fault all leave the old
 * `outDir` as it was, and no new folder. A folder that already is at `outDir` is replaced only
 * when it is empty or is an item folder (it has a `manifest.json`), so that a wrong `--out` can
 * never wipe a folder that holds other things.
 */
export async function buildItem(
  source: ItemSource,
  options: BuildOptions,
): Promise<BuildResult> {
  const made = await make(source, options);
  const maxBytes = options.maxBytes ?? ITEM_MAX_BYTES;
  const bytes =
    typeof made.entry === "string"
      ? Buffer.byteLength(made.entry)
      : made.entry.length;
  if (bytes > maxBytes) {
    throw new BuildError([
      {
        where: made.manifest.kind,
        message: `the ${made.entryName} file would be ${String(bytes)} bytes, and the most that an item may have is ${String(maxBytes)}. Make the item shorter. Nothing was written.`,
      },
    ]);
  }

  const out = resolve(options.outDir);
  const temp = join(
    dirname(out),
    `${basename(out)}.tmp-${randomUUID().slice(0, 8)}`,
  );
  const write = options.writeFile ?? ((path, data) => writeFile(path, data));
  try {
    await refuseToReplaceOther(out);
    await mkdir(temp, { recursive: true });
    await write(
      join(temp, "manifest.json"),
      `${JSON.stringify(made.manifest, null, 2)}\n`,
    );
    await write(join(temp, made.entryName), made.entry);
    const result = await (options.check ?? checkItem)(temp, { maxBytes });
    if (!result.ok) {
      throw new BuildError(
        result.problems.map((p) => ({
          where: `check ${p.check}`,
          message: p.message,
        })),
      );
    }
    await swap(temp, out);
  } catch (error) {
    await rm(temp, { recursive: true, force: true }).catch(() => undefined);
    if (error instanceof BuildError || error instanceof WriteError) throw error;
    throw new WriteError(
      `could not write the item to ${out}: ${codeOf(error)}.`,
      { cause: error },
    );
  }
  return {
    path: out,
    bytes,
    count: made.count,
    minutes: made.manifest.minutes,
    spoken: made.spoken,
    cached: made.cached,
  };
}

/** Validates, narrates and renders the source. */
async function make(source: ItemSource, options: BuildOptions): Promise<Made> {
  const kind = sourceKind(source);
  if (kind === "listen") {
    const listen = source as ListenSource;
    const built = await buildListen(listen, {
      speaker: options.speaker,
      ...(options.cacheDir === undefined ? {} : { cacheDir: options.cacheDir }),
    });
    return {
      manifest: built.manifest,
      entryName: LISTEN_ENTRY,
      entry: built.audio,
      count: listen.chapters.length,
      spoken: built.spoken,
      cached: built.cached,
    };
  }
  if (kind === "deck") {
    const deck = source as DeckSource;
    const problems = validateDeck(deck);
    if (problems.length > 0) throw new BuildError(problems);
    // Question slides are not spoken: only the other slides are narrated, and each clip goes
    // back to its slide. A fault names the slide by its place in the deck.
    const spoken = deck.slides.flatMap((slide, at) =>
      slide.kind === "question" ? [] : [{ at, say: slide.say }],
    );
    const narration = await narrate(
      spoken.map((s) => s.say),
      {
        speaker: options.speaker,
        ...(deck.engine === undefined ? {} : { engine: deck.engine }),
        ...(deck.voice === undefined ? {} : { voice: deck.voice }),
        ...(options.cacheDir === undefined
          ? {}
          : { cacheDir: options.cacheDir }),
        label: (i) => `slide ${String((spoken[i]?.at ?? i) + 1)}`,
      },
    );
    const clips: (Clip | null)[] = deck.slides.map(() => null);
    spoken.forEach((s, i) => {
      clips[s.at] = narration.clips[i] ?? null;
    });
    const rendered = renderDeck(
      deck,
      clips,
      options.silent === true
        ? "silent"
        : { engine: deck.engine ?? "polly", voice: narration.voice },
      await deckLook(options.outDir, deck.id),
    );
    return {
      manifest: rendered.manifest,
      entryName: DECK_ENTRY,
      entry: rendered.html,
      count: deck.slides.length,
      spoken: narration.spoken,
      cached: narration.cached,
    };
  }
  throw new BuildError([
    {
      where: "source",
      message:
        "the source is not a deck and not a listen. A deck has slides, and a listen has chapters.",
    },
  ]);
}

/** The folder at `out`, if there is one, must be empty or hold an item (a `manifest.json`). */
async function refuseToReplaceOther(out: string): Promise<void> {
  let names: string[];
  try {
    if (!(await stat(out)).isDirectory()) throw notAnItem(out, "it is a file");
    names = await readdir(out);
  } catch (error) {
    if (codeOf(error) === "ENOENT") return;
    throw error;
  }
  if (names.length > 0 && !names.includes("manifest.json")) {
    throw notAnItem(out, "it holds files but no manifest.json");
  }
}

function notAnItem(out: string, why: string): BuildError {
  return new BuildError([
    {
      where: "output",
      message: `${out} exists and is not an item folder (${why}), so it was not replaced. Remove it, or choose another folder with --out.`,
    },
  ]);
}

/**
 * Puts the new folder in place of the old one. The old one is renamed aside first, so that a
 * fault in the second rename can put it back, and it is removed only when the new one is in.
 */
async function swap(temp: string, out: string): Promise<void> {
  const aside = `${out}.old-${randomUUID().slice(0, 8)}`;
  let moved = false;
  try {
    await rename(out, aside);
    moved = true;
  } catch (error) {
    if (codeOf(error) !== "ENOENT") throw error;
  }
  try {
    await rename(temp, out);
  } catch (error) {
    if (moved) await rename(aside, out).catch(() => undefined);
    throw error;
  }
  if (moved)
    await rm(aside, { recursive: true, force: true }).catch(() => undefined);
}

function codeOf(error: unknown): string {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : error instanceof Error
      ? error.message
      : String(error);
}
