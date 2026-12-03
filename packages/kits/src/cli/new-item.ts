import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { slugId } from "@joes-learning-app/schema";
import { templateFiles } from "../templates";
import { consoleIo, isMain, type Io } from "./io";

export const USAGE = `Usage: npm run new-item -- --kind deck|quiz|listen|html --id <id> [--dir <folder>]

Writes a new item folder that already passes npm run check-item. The id is a slug, such as
java-observer-1. The folder is content/<id>, or --dir. It must not exist yet.
Exit code 0: the folder was written. 2: a usage error or a refusal, and nothing was written.`;

/** What a test can change: the folder that relative paths start from, and how a file is written. */
export interface Options {
  cwd?: string;
  write?: (path: string, data: string | Buffer) => Promise<void>;
}

/**
 * The `new-item` command. It writes the files of a template into a new folder and answers the
 * exit code: 0 when it wrote them, 2 when it refused or could not write. A refusal writes
 * nothing. If a file cannot be written, the folder it made is removed again, so a half-written
 * item is never left behind.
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
  for (const [name, content] of Object.entries(files)) {
    try {
      await write(join(dir, name), content);
    } catch (error) {
      await rm(dir, { recursive: true, force: true });
      io.err(
        `new-item: could not write ${join(shown, name)}: ${code(error)}. Nothing was left behind.`,
      );
      return 2;
    }
  }
  const count = Object.keys(files).length;
  io.out(
    `new-item: wrote ${shown} (a ${values.kind} item, ${String(count)} ${count === 1 ? "file" : "files"})`,
  );
  io.out(`Next: edit the files, then run: npm run check-item ${shown}`);
  return 0;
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
