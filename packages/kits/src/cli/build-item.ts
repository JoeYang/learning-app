import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { buildItem, sourceKind } from "../builder/build-item";
import type { CheckResult } from "../check/types";
import { MarkupError } from "../deck/markup";
import { validateDeck } from "../deck/validate";
import { BuildError, WriteError } from "../errors";
import { validateListen } from "../listen/validate";
import { edgeTtsSpeaker, type Run } from "../narration/edge-tts";
import { NarrationError } from "../narration/narrate";
import { silentSpeaker } from "../narration/silent";
import { ownerClient, ownerSpeaker } from "../owner/client";
import { fromEnv } from "../owner/env";
import { OwnerError } from "../owner/errors";
import type { BuildProblem, ItemSource, Speaker } from "../types";
import { consoleIo, isMain, type Io } from "./io";

export const USAGE = `Usage: npm run build-item <source.ts> [-- --out <folder>] [--cache <folder>] [--silent]

Builds a narrated deck or a listen from a TypeScript source, such as content/src/java-observer-1.ts, whose
default export is a deck (it has slides) or a listen (it has chapters). The item is written to
content/<id>, or to --out, and it must pass check-item before it is put in place.

  --out <folder>    Where to put the item. Default: content/<id>.
  --cache <folder>  Where spoken clips are kept. Default: .cache/narration at the root.
  --silent          Make silence in place of speech: no site, no passcode, no cost. Needs --out. The item has
                    no narration, so it is not for publishing.
  -h, --help        This text.

Speech comes from the owner API of the site (Amazon Polly) unless the source says engine: "edge-tts".
Set STUDY_SITE_URL, STUDY_PASSCODE and STUDY_OWNER_TOKEN for the owner API. The edge-tts engine needs
none of them: it runs edge-tts through uvx (install uv first), and sends the narration text to Microsoft.
Exit code 0: the item is built and passes. 1: the source has problems, or the checker refused the item.
2: a usage or environment error: no source, a module with no deck or listen, a variable that is not set,
the site that did not answer, Chromium that would not start.`;

/** What the command needs from outside, so that a test can give its own. */
export interface BuildItemDeps {
  /** The environment. Default: `process.env`. */
  env?: Readonly<Record<string, string | undefined>>;
  /** The folder that a relative path starts at. Default: the working folder. */
  cwd?: string;
  /** `fetch`, for the owner API. */
  fetch?: typeof fetch;
  /** Waits that long, for the owner API's retries. */
  sleep?: (ms: number) => Promise<void>;
  /** Loads the default export of a module. Default: `import()`. */
  load?: (path: string) => Promise<unknown>;
  /** Runs a program, for the edge-tts engine: a test gives a fake, so that no process starts. */
  run?: Run;
  /** The checker, for a test that makes it refuse. */
  check?: (folder: string) => Promise<CheckResult>;
}

/**
 * The `build-item` command. It answers the exit code: 0 when the item is built and passes, 1 for
 * content problems or a check refusal, 2 for a usage or environment error.
 */
export async function main(
  argv: string[],
  io: Io,
  deps: BuildItemDeps = {},
): Promise<number> {
  const usage = (message: string): number => {
    io.err(`build-item: ${message}`);
    io.err(USAGE);
    return 2;
  };
  let parsed: ReturnType<typeof parse>;
  try {
    parsed = parse(argv);
  } catch (error) {
    return usage(error instanceof Error ? error.message : String(error));
  }
  if (parsed.help) {
    io.out(USAGE);
    return 0;
  }
  const { positionals, silent, out, cache } = parsed;
  const [file] = positionals;
  if (file === undefined) return usage("give the source file to build.");
  if (positionals.length > 1) {
    return usage(`give one source file, not ${String(positionals.length)}.`);
  }
  if (silent && out === undefined) {
    return usage(
      "--silent needs --out, so that an item with no narration is never written to content/.",
    );
  }
  if (silent && cache !== undefined) {
    return usage(
      "--silent makes no speech, so it keeps no cache: leave out --cache.",
    );
  }

  const cwd = deps.cwd ?? process.cwd();
  let source: unknown;
  try {
    source = await (deps.load ?? loadDefault)(resolve(cwd, file));
  } catch (error) {
    if (error instanceof MarkupError) {
      return failures(io, [{ where: "markup", message: error.message }]);
    }
    return fault(io, `could not load ${file}: ${messageOf(error)}`);
  }
  const kind = sourceKind(source);
  if (kind === undefined) {
    return fault(
      io,
      `${file} has no deck or listen as its default export. A deck has slides, and a listen has chapters.`,
    );
  }

  // Content problems come first, so that an author sees them with no site and no passcode.
  const found =
    kind === "deck"
      ? validateDeck(source as Parameters<typeof validateDeck>[0])
      : validateListen(source as Parameters<typeof validateListen>[0]);
  if (found.length > 0) return failures(io, found);

  // The validation has made sure that the id is a slug, so it is safe as the name of a folder.
  const id = (source as { id: string }).id;
  const folder = resolve(cwd, out ?? join("content", id));

  // The engine picks the speaker. A source with no engine uses Polly, through the owner API.
  const engine = (source as { engine?: unknown }).engine;
  let speaker: Speaker;
  try {
    if (silent) {
      speaker = silentSpeaker;
    } else if (engine === "edge-tts") {
      speaker = edgeTtsSpeaker({
        ...(deps.run === undefined ? {} : { run: deps.run }),
        ...(deps.sleep === undefined ? {} : { sleep: deps.sleep }),
      });
    } else {
      speaker = ownerSpeaker(
        ownerClient({
          ...fromEnv(deps.env ?? process.env),
          ...(deps.fetch === undefined ? {} : { fetch: deps.fetch }),
          ...(deps.sleep === undefined ? {} : { sleep: deps.sleep }),
        }),
      );
    }
  } catch (error) {
    return fault(io, messageOf(error));
  }
  if (silent) {
    io.err(
      "build-item: warning: --silent makes silence in place of speech, so this item has no narration and is not for publishing.",
    );
  }

  // A silent build uses a cache of its own, which is removed, so that silence is never read as speech.
  const scratch = silent
    ? await mkdtemp(join(tmpdir(), "build-item-silent-"))
    : undefined;
  try {
    const cacheDir =
      scratch ?? (cache === undefined ? undefined : resolve(cwd, cache));
    const result = await buildItem(source as ItemSource, {
      outDir: folder,
      speaker,
      ...(silent ? { silent: true } : {}),
      ...(cacheDir === undefined ? {} : { cacheDir }),
      ...(deps.check === undefined ? {} : { check: deps.check }),
    });
    const noun = kind === "deck" ? "slides" : "chapters";
    io.out(
      `build-item: ${result.path}  ${(result.bytes / 1e6).toFixed(1)} MB  ${String(result.count)} ${noun}  ` +
        `${String(result.minutes)} min  (${String(result.spoken)} spoken, ${String(result.cached)} from the cache)`,
    );
    return 0;
  } catch (error) {
    if (error instanceof BuildError) {
      const environment = error.problems.some(
        (p) => p.where === "check browser",
      );
      return failures(io, error.problems, environment ? 2 : 1);
    }
    if (
      error instanceof NarrationError ||
      error instanceof OwnerError ||
      error instanceof WriteError
    ) {
      return fault(io, error.message);
    }
    return fault(io, `unexpected: ${messageOf(error)}`);
  } finally {
    if (scratch !== undefined) {
      await rm(scratch, { recursive: true, force: true }).catch(
        () => undefined,
      );
    }
  }
}

function parse(argv: string[]) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: "string" },
      cache: { type: "string" },
      silent: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  return {
    positionals,
    out: values.out,
    cache: values.cache,
    silent: values.silent === true,
    help: values.help === true,
  };
}

/** The default export of a module. A path is made into a `file:` URL, so that the folder's own modules load. */
async function loadDefault(path: string): Promise<unknown> {
  const module = (await import(pathToFileURL(path).href)) as {
    default?: unknown;
  };
  return module.default;
}

/** One `FAIL <where>: <message>` line for each problem, each on one line. */
function failures(io: Io, problems: readonly BuildProblem[], code = 1): number {
  for (const problem of problems) {
    io.out(`FAIL ${problem.where}: ${oneLine(problem.message)}`);
  }
  return code;
}

/** A usage or environment error: the message goes to stderr, and the code is 2. */
function fault(io: Io, message: string): number {
  io.err(`build-item: error: ${oneLine(message)}`);
  return 2;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Run as a command, not when a test imports `main`.
if (isMain(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), consoleIo);
}
