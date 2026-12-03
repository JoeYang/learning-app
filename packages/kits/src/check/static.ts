import { constants, type Dirent } from "node:fs";
import { lstat, open, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { MANIFEST_MAX_BYTES, type Manifest } from "@joes-learning-app/schema";
import { checkManifest } from "./manifest-check";
import type { CheckName, CheckProblem } from "./types";

const MANIFEST = "manifest.json";

export interface StaticResult {
  /** Every fault found. Empty when the item passes the static checks. */
  problems: CheckProblem[];
  /** The manifest, when it passed the schema. */
  manifest: Manifest | undefined;
}

/**
 * The checks that do not run the item: the folder and the manifest. It lists every fault. When the manifest is not valid, it checks no more, because
 * the other checks need the manifest to know the entry.
 */
export async function checkStatic(folder: string): Promise<StaticResult> {
  const problems: CheckProblem[] = [];
  const fail = (check: CheckName, message: string) => {
    problems.push({ check, message });
  };
  const result = (manifest?: Manifest): StaticResult => ({
    problems,
    manifest,
  });

  const listing = await listFolder(folder);
  if (typeof listing === "string") {
    fail("folder", listing);
    return result();
  }

  const manifestFile = listing.find((f) => f.name === MANIFEST);
  if (manifestFile === undefined) {
    fail("manifest", `${MANIFEST} is missing. Every item folder has one.`);
    return result();
  }
  if (!manifestFile.isFile()) {
    fail("files", notRegular(manifestFile));
    return result();
  }
  const manifestRead = await readFile(folder, MANIFEST, MANIFEST_MAX_BYTES);
  if (manifestRead.kind !== "ok") {
    fail(
      manifestRead.kind === "big" ? "size" : "manifest",
      manifestRead.message,
    );
    return result();
  }
  let raw: unknown;
  try {
    raw = JSON.parse(manifestRead.bytes.toString("utf8"));
  } catch (error) {
    fail("manifest", `${MANIFEST} is not valid JSON: ${errorText(error)}`);
    return result();
  }
  const checked = checkManifest(raw);
  problems.push(...checked.problems);
  const manifest = checked.manifest;
  if (manifest === undefined) return result();

  return result(manifest);
}

/** The folder's entries, sorted by name, or a message when it cannot be listed. */
async function listFolder(folder: string): Promise<Dirent[] | string> {
  const hint =
    "Give the path of an item folder, such as content/java-observer-1.";
  try {
    if (!(await stat(folder)).isDirectory()) {
      return `${folder} is not a folder. ${hint}`;
    }
    const files = await readdir(folder, { withFileTypes: true });
    return files.sort((a, b) => (a.name < b.name ? -1 : 1));
  } catch (error) {
    return errorCode(error) === "ENOENT"
      ? `${folder} does not exist. ${hint}`
      : `could not read ${folder}: ${errorText(error)}.`;
  }
}

function notRegular(file: Dirent): string {
  const what = file.isSymbolicLink()
    ? "a symbolic link"
    : file.isDirectory()
      ? "a folder"
      : "a special file";
  return `${file.name} is ${what}, not a regular file. An item holds only regular files, with no symbolic links or subfolders.`;
}

type Read =
  { kind: "ok"; bytes: Buffer } | { kind: "big" | "failed"; message: string };

/**
 * Reads a regular file. Its size is read first, from the folder entry, and a file over `limit`
 * is not opened. The file is opened without following a link, and its size is read again from
 * the open file, so a file that grew in between is refused too. With `head`, only that many
 * bytes are read.
 */
async function readFile(
  folder: string,
  name: string,
  limit: number,
  head?: number,
): Promise<Read> {
  const tooBig = (size: number): Read => ({
    kind: "big",
    message: `${name} is ${String(size)} bytes. The most allowed is ${bytesText(limit)}.`,
  });
  try {
    const path = join(folder, name);
    const before = (await lstat(path)).size;
    if (before > limit) return tooBig(before);
    const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const { size } = await handle.stat();
      if (size > limit) return tooBig(size);
      const buffer = Buffer.alloc(
        head === undefined ? size : Math.min(size, head),
      );
      const { bytesRead } =
        buffer.length === 0
          ? { bytesRead: 0 }
          : await handle.read(buffer, 0, buffer.length, 0);
      return { kind: "ok", bytes: buffer.subarray(0, bytesRead) };
    } finally {
      await handle.close();
    }
  } catch (error) {
    return {
      kind: "failed",
      message: `could not read ${name}: ${errorText(error)}.`,
    };
  }
}

/** `26214400 bytes (25 MiB)`, `262144 bytes (256 KiB)` or `100 bytes`. */
function bytesText(bytes: number): string {
  const text = `${String(bytes)} bytes`;
  if (bytes % (1024 * 1024) === 0) {
    return `${text} (${String(bytes / (1024 * 1024))} MiB)`;
  }
  if (bytes % 1024 === 0) return `${text} (${String(bytes / 1024)} KiB)`;
  return text;
}

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : undefined;
}

function errorText(error: unknown): string {
  return (
    errorCode(error) ?? (error instanceof Error ? error.message : String(error))
  );
}
