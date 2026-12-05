import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EDGE_TTS_VOICES, type Speaker } from "../types";
import { isMp3, mp3Info } from "./mp3";

/**
 * The exact release of the `edge-tts` tool that is run. It is the newest release that was at
 * least 7 days old on 5 Dec 2026 (see `docs/dependencies.md`). It is run through `uvx`, so it is
 * never installed in this repository and never shipped.
 */
export const EDGE_TTS_VERSION = "7.3.1";

/** How long one run may take, and how many runs a clip gets. */
export const EDGE_TTS_TIMEOUT_MS = 60_000;
export const EDGE_TTS_ATTEMPTS = 3;

/** What one run of a program gives back: its exit code, or `timedOut` when it was killed. */
export interface RunResult {
  code: number;
  timedOut: boolean;
  stderr: string;
}

/**
 * Runs a program with arguments and no shell, and kills it when `timeoutMs` passes. It rejects
 * with an error whose `code` is `ENOENT` when the program is not there.
 */
export type Run = (
  file: string,
  args: readonly string[],
  options: { timeoutMs: number },
) => Promise<RunResult>;

export interface EdgeTtsOptions {
  run?: Run;
  /** Waits that long between tries. */
  sleep?: (ms: number) => Promise<void>;
  /** The most that one run may take. Default: 60 s. */
  timeoutMs?: number;
}

/** The speech could not be made. The message says what to do. */
export class EdgeTtsError extends Error {
  override name = "EdgeTtsError";
  /** True when `uvx` is not installed, so that trying again cannot help. */
  readonly missingUvx: boolean;
  constructor(
    message: string,
    options?: { missingUvx?: boolean; cause?: unknown },
  ) {
    super(
      message,
      options?.cause === undefined ? {} : { cause: options.cause },
    );
    this.missingUvx = options?.missingUvx ?? false;
  }
}

/** The real `run`: `execFile` with no shell, a timeout, and SIGKILL when it passes. */
export const execRun: Run = (file, args, { timeoutMs }) =>
  new Promise((resolve, reject) => {
    execFile(
      file,
      [...args],
      { timeout: timeoutMs, killSignal: "SIGKILL", maxBuffer: 1_000_000 },
      (error, _stdout, stderr) => {
        if (error === null) {
          resolve({ code: 0, timedOut: false, stderr });
          return;
        }
        const code: unknown = (error as { code?: unknown }).code;
        if (code === "ENOENT") {
          reject(
            Object.assign(
              new Error(`${file} was not found`, { cause: error }),
              { code },
            ),
          );
          return;
        }
        const killed = (error as { killed?: unknown }).killed === true;
        resolve({
          code: typeof code === "number" ? code : 1,
          timedOut: killed,
          stderr,
        });
      },
    );
  });

const sleepFor = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A `Speaker` that makes speech with `edge-tts`, the unofficial client of the Edge read-aloud
 * service. The text goes to Microsoft.
 *
 * - The voice must be in `EDGE_TTS_VOICES`; that is checked before anything runs.
 * - The text goes into a file (mode 0600) in a new temp folder, and never on the command line.
 * - `uvx --from edge-tts==<pin> edge-tts` runs with no shell, for at most `timeoutMs`, and is
 *   killed when that passes.
 * - A run that fails or is too slow is tried 3 times with a longer wait each time. A missing
 *   `uvx` stops at once.
 * - The sound must be whole MP3 (`isMp3`, `mp3Info`), or it is refused.
 * - The temp folder is removed in every case.
 */
export function edgeTtsSpeaker(options: EdgeTtsOptions = {}): Speaker {
  const run = options.run ?? execRun;
  const sleep = options.sleep ?? sleepFor;
  const timeoutMs = options.timeoutMs ?? EDGE_TTS_TIMEOUT_MS;
  return {
    async speak(text, voice) {
      if (!(EDGE_TTS_VOICES as readonly string[]).includes(voice)) {
        throw new EdgeTtsError(
          `the voice ${JSON.stringify(voice)} is not one of ${EDGE_TTS_VOICES.join(", ")}.`,
        );
      }
      const dir = await mkdtemp(join(tmpdir(), "edge-tts-"));
      try {
        const textFile = join(dir, "text.txt");
        const mediaFile = join(dir, "speech.mp3");
        await writeFile(textFile, text, { mode: 0o600 });
        const args = [
          "--from",
          `edge-tts==${EDGE_TTS_VERSION}`,
          "edge-tts",
          "--voice",
          voice,
          "--file",
          textFile,
          "--write-media",
          mediaFile,
        ];
        let last = "";
        for (let attempt = 1; attempt <= EDGE_TTS_ATTEMPTS; attempt += 1) {
          if (attempt > 1) await sleep(1000 * 2 ** (attempt - 2));
          let result: RunResult;
          try {
            result = await run("uvx", args, { timeoutMs });
          } catch (error) {
            if ((error as { code?: unknown }).code === "ENOENT") {
              throw new EdgeTtsError(
                "uvx was not found. Install uv (https://docs.astral.sh/uv/), then build again.",
                { missingUvx: true, cause: error },
              );
            }
            throw error;
          }
          if (result.timedOut) {
            last = `it took more than ${String(timeoutMs / 1000)} seconds and was stopped`;
            continue;
          }
          if (result.code !== 0) {
            last = `it exited with code ${String(result.code)}: ${result.stderr.trim().slice(-300)}`;
            continue;
          }
          return await soundOf(mediaFile);
        }
        throw new EdgeTtsError(
          `edge-tts failed ${String(EDGE_TTS_ATTEMPTS)} times, and the last time ${last}. Check the network, then build again.`,
        );
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
  };
}

/** The bytes of the MP3 file, or an error when it is missing or is not whole MP3 sound. */
async function soundOf(path: string): Promise<Uint8Array> {
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await readFile(path));
  } catch {
    throw new EdgeTtsError(
      "edge-tts ended well but wrote no sound file. Nothing was saved.",
    );
  }
  if (!isMp3(bytes)) {
    throw new EdgeTtsError(
      `edge-tts wrote ${String(bytes.length)} bytes that are not MP3 sound. Nothing was saved.`,
    );
  }
  try {
    mp3Info(bytes);
  } catch (error) {
    throw new EdgeTtsError(
      `edge-tts wrote damaged MP3 sound: ${error instanceof Error ? error.message : String(error)} Nothing was saved.`,
      { cause: error },
    );
  }
  return bytes;
}
