import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { slugId } from "@joes-learning-app/schema";
import { templateFiles } from "../templates";
import { consoleIo, isMain, type Io } from "./io";
import { formatTopic, planAdd } from "./topic-add";

export const USAGE = `Usage: npm run new-item -- --kind deck|quiz|listen|html --id <id> [--dir <folder>] [--topic <id>]

Writes a new item folder that already passes npm run check-item. The id is a slug, such as
java-observer-1. The folder is content/<id>, or --dir. It must not exist yet.
With --topic, it also adds the item to the last phase of that topic: the file <topic>.json in
the topics folder next to the item folder (content/topics/<topic>.json). The topic must exist.
Exit code 0: the folder was written. 2: a usage error or a refusal, and nothing was written.`;

/** The folder next to the item folders where the topic files are. It is not an item. */
const TOPICS_FOLDER = "topics";

/**
 * What a test can change: the folder that relative paths start from, how a file is written, and
 * how a file or folder is removed when a run has to be undone.
 */
export interface Options {
  cwd?: string;
  write?: (path: string, data: string | Buffer) => Promise<void>;
  remove?: (path: string) => Promise<void>;
}

/**
 * The `new-item` command. It writes the files of a template into a new folder and answers the
 * exit code: 0 when it wrote them, 2 when it refused or could not write. A refusal writes
 * nothing. If a file cannot be written, the folder it made is removed again, so a half-written
 * item is never left behind.
 *
 * With `--topic`, the topic is read and checked first (`planAdd`), so that a refusal writes
 * nothing. After the folder is written, the topic file is replaced in one step: a copy is
 * written next to it and moved over it. If that fails, the item folder is removed and the topic
 * is as it was.
 */
export async function main(
  argv: string[],
  io: Io,
  options: Options = {},
): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        kind: { type: "string" },
        id: { type: "string" },
        dir: { type: "string" },
        topic: { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    return usageError(
      io,
      error instanceof Error ? error.message : String(error),
    );
  }
  const { values, positionals } = parsed;
  if (values.help === true) {
    io.out(USAGE);
    return 0;
  }
  const [stray] = positionals;
  if (stray !== undefined) {
    return usageError(io, `unexpected argument ${JSON.stringify(stray)}.`);
  }
  if (values.kind === undefined) {
    return usageError(io, "give --kind: deck, quiz, listen or html.");
  }
  if (values.id === undefined) {
    return usageError(io, "give --id, a slug such as java-observer-1.");
  }

  const id = slugId.safeParse(values.id);
  if (!id.success) {
    const why = id.error.issues.map((issue) => issue.message).join("; ");
    io.err(`new-item: ${JSON.stringify(values.id)} is not a valid id: ${why}.`);
    return 2;
  }
  let topicId: string | undefined;
  if (values.topic !== undefined) {
    const parsedTopic = slugId.safeParse(values.topic);
    if (!parsedTopic.success) {
      const why = parsedTopic.error.issues
        .map((issue) => issue.message)
        .join("; ");
      io.err(
        `new-item: ${JSON.stringify(values.topic)} is not a valid topic id: ${why}.`,
      );
      return 2;
    }
    topicId = parsedTopic.data;
  }
  let files;
  try {
    files = templateFiles(values.kind, id.data);
  } catch (error) {
    io.err(
      `new-item: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 2;
  }

  const shown = values.dir ?? join("content", id.data);
  const dir = resolve(options.cwd ?? process.cwd(), shown);
  // `check-item` reads the json files of a folder named `topics` next to an item as topics.
  if (id.data === TOPICS_FOLDER || basename(dir) === TOPICS_FOLDER) {
    io.err(
      `new-item: ${JSON.stringify(TOPICS_FOLDER)} is the folder of the topic files, so an item cannot be named or made there. Nothing was written. Choose another --id or --dir.`,
    );
    return 2;
  }
  let topic:
    | {
        id: string;
        file: string;
        shownFile: string;
        /** The title of the last phase, where the item goes. */
        phase: string;
        /** The version of the topic, which this command does not change. */
        version: number;
        /** The new text of the topic file. */
        text: string;
      }
    | undefined;
  if (topicId !== undefined) {
    // The topics folder is next to the item folder, where `check-item` and `check-topic` look.
    const name = `${topicId}.json`;
    const file = join(dirname(dir), "topics", name);
    const shownFile = join(dirname(shown), "topics", name);
    const planned = await planAdd(file, shownFile, topicId, id.data);
    if (!("plan" in planned)) {
      for (const line of planned.refusal) io.err(`new-item: ${line}`);
      return 2;
    }
    let text: string;
    try {
      text = await formatTopic(planned.plan.next, file);
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      io.err(
        `new-item: could not lay out ${shownFile} with prettier: ${why.replace(/\s+/g, " ").trim()} Nothing was written.`,
      );
      return 2;
    }
    topic = {
      id: topicId,
      file,
      shownFile,
      phase: planned.plan.phase,
      version: planned.plan.next.version,
      text,
    };
  }
  try {
    await mkdir(dirname(dir), { recursive: true });
  } catch (error) {
    io.err(
      `new-item: could not make the folder ${dirname(shown)}: ${code(error)}.`,
    );
    return 2;
  }
  try {
    await mkdir(dir);
  } catch (error) {
    io.err(
      code(error) === "EEXIST"
        ? `new-item: ${shown} already exists. Nothing was written. Choose another --id or --dir.`
        : `new-item: could not make the folder ${shown}: ${code(error)}.`,
    );
    return 2;
  }

  const write = options.write ?? ((path, data) => writeFile(path, data));
  const remove =
    options.remove ?? ((path) => rm(path, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    try {
      await write(join(dir, name), content);
    } catch (error) {
      const end = await cleanUp([{ path: dir, shown }], remove);
      io.err(
        `new-item: could not write ${join(shown, name)}: ${code(error)}. ${end}`,
      );
      return 2;
    }
  }
  if (topic !== undefined) {
    const copy = `${topic.file}.${String(process.pid)}.tmp`;
    try {
      await write(copy, topic.text);
      await rename(copy, topic.file);
    } catch (error) {
      const end = await cleanUp(
        [
          {
            path: copy,
            shown: `${topic.shownFile}.${String(process.pid)}.tmp`,
          },
          { path: dir, shown },
        ],
        remove,
      );
      io.err(
        `new-item: could not update ${topic.shownFile}: ${code(error)}. ${end}`,
      );
      return 2;
    }
  }
  const count = Object.keys(files).length;
  io.out(
    `new-item: wrote ${shown} (a ${values.kind} item, ${String(count)} ${count === 1 ? "file" : "files"})`,
  );
  if (topic !== undefined) {
    io.out(
      `new-item: added ${id.data} to the last phase (${JSON.stringify(topic.phase)}) of the topic ${topic.id} (${topic.shownFile})`,
    );
    // At version 1 there is nothing to raise. Above it, the topic may be published already.
    if (topic.version > 1) {
      io.out(
        `new-item: note: the topic is at version ${String(topic.version)}, and new-item does not raise it. Raise "version" by hand before you publish the changed topic.`,
      );
    }
  }
  io.out(`Next: edit the files, then run: npm run check-item ${shown}`);
  return 0;
}

/**
 * Undoes a failed run: removes each path, and goes on with the next one when a removal fails.
 * It never throws, so that the error which made the cleanup necessary is always the one shown.
 * It answers the end of that message: that nothing was left behind, or which paths were, and why.
 * `shown` is a path as the author reads it.
 */
async function cleanUp(
  paths: { path: string; shown: string }[],
  remove: (path: string) => Promise<void>,
): Promise<string> {
  const left: string[] = [];
  for (const { path, shown } of paths) {
    try {
      await remove(path);
    } catch (error) {
      left.push(`${shown} (${code(error)})`);
    }
  }
  return left.length === 0
    ? "Nothing was left behind."
    : `Cleanup failed too: could not remove ${left.join(", ")}. Remove ${left.length === 1 ? "it" : "them"} by hand.`;
}

function usageError(io: Io, message: string): number {
  io.err(`new-item: ${message}`);
  io.err(USAGE);
  return 2;
}

/** The error code (`ENOSPC`), or the message when there is none. */
function code(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    if (typeof error.code === "string") return error.code;
  }
  return error instanceof Error ? error.message : String(error);
}

// Run as a command, not when a test imports `main`.
if (isMain(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), consoleIo);
}
