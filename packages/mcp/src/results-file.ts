import { randomBytes } from "node:crypto";
import { mkdir, open, readFile, rename, rm, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { studyEventSchema, type StudyEvent } from "@joes-learning-app/schema";
import { codeOf } from "./session";
import { StudyError } from "./types";

/** What was read from the results file: its events, its exact bytes and its mode. */
export interface LocalFile {
  readonly events: StudyEvent[];
  readonly raw: Buffer;
  /** The permission bits of the file, or 0644 when there is none yet. */
  readonly mode: number;
}

/**
 * The lines of a text, split on a line feed only. A split on every line terminator of
 * JavaScript also breaks at the two separators U+2028 and U+2029, which JSON allows inside a
 * string, so a line would break in the middle of an event.
 */
export function splitLines(text: string): string[] {
  const lines = text.split("\n");
  if (lines.at(-1) === "") {
    lines.pop();
  }
  return lines;
}

/**
 * Reads `results/events.jsonl`: one event on each line. A missing file is empty. A line that is
 * not an event is a "local-file" error that names the line, never repeats it, and stops the
 * sync before a request is sent, so that a damaged file is never added to.
 */
export async function readLocal(file: string): Promise<LocalFile> {
  let raw: Buffer;
  let mode = 0o644;
  try {
    raw = await readFile(file);
    mode = (await stat(file)).mode & 0o777;
  } catch (error) {
    if (codeOf(error) === "ENOENT") {
      return { events: [], raw: Buffer.alloc(0), mode };
    }
    throw new StudyError(
      "local-file",
      `the results file ${file} could not be read (${codeOf(error)}).`,
    );
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
  } catch {
    throw new StudyError(
      "local-file",
      `the results file ${file} is not UTF-8 text. Nothing was changed.`,
    );
  }
  const events: StudyEvent[] = [];
  for (const [index, line] of splitLines(text).entries()) {
    if (line === "") {
      continue;
    }
    const at = `line ${String(index + 1)} of ${file}`;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new StudyError(
        "local-file",
        `${at} is not JSON. Fix or remove that line, then sync again. Nothing was changed.`,
      );
    }
    const parsed = studyEventSchema.safeParse(value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new StudyError(
        "local-file",
        `${at} is not a study event (${issue?.path.join(".") ?? ""}: ${issue?.message ?? "not valid"}). Fix or remove that line, then sync again. Nothing was changed.`,
      );
    }
    events.push(parsed.data);
  }
  return { events, raw, mode };
}

/** The events of the results file; an empty list when there is none. */
export async function readLocalEvents(file: string): Promise<StudyEvent[]> {
  return (await readLocal(file)).events;
}

/**
 * Writes the old bytes plus the new events, one on each line, in one step: the whole text goes
 * to a temporary file next to the results file, which is renamed over it. The folder is made
 * when it is missing. A fault leaves the old file as it was and removes the temporary file.
 */
export async function appendEvents(
  file: string,
  local: LocalFile,
  events: readonly StudyEvent[],
): Promise<void> {
  const needsBreak = local.raw.length > 0 && local.raw.at(-1) !== 0x0a;
  const added = events.map((event) => `${JSON.stringify(event)}\n`).join("");
  const content = Buffer.concat([
    local.raw,
    Buffer.from(`${needsBreak ? "\n" : ""}${added}`, "utf8"),
  ]);
  const temporary = `${file}.${String(process.pid)}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    await mkdir(dirname(file), { recursive: true });
    const handle = await open(temporary, "wx", local.mode);
    try {
      await handle.writeFile(content);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temporary, file);
  } catch (error) {
    await rm(temporary, { force: true });
    throw new StudyError(
      "local-file",
      `the results file ${file} could not be written (${codeOf(error)}). Nothing was changed.`,
    );
  }
}

const queues = new Map<string, Promise<unknown>>();

/**
 * Runs `task` after every task that was given for the same file in this process has ended, so
 * that two syncs at once do not read the same old file and write over each other. A task that
 * fails does not stop the next one.
 */
export function exclusive<T>(file: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(file) ?? Promise.resolve();
  const run = previous.then(task, task);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  queues.set(file, tail);
  void tail.then(() => {
    if (queues.get(file) === tail) {
      queues.delete(file);
    }
  });
  return run;
}
