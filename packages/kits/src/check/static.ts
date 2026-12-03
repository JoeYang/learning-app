import { constants, type Dirent } from "node:fs";
import { lstat, open, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import {
  ITEM_MAX_BYTES,
  MANIFEST_MAX_BYTES,
  type Manifest,
} from "@joes-learning-app/schema";
import { scanHtml } from "./html-scan";
import { checkManifest } from "./manifest-check";
import type { CheckName, CheckOptions, CheckProblem } from "./types";

const MANIFEST = "manifest.json";
/** Enough bytes to tell an ID3 tag, an MPEG frame or an `ftyp` box. */
const HEAD_BYTES = 12;

export interface StaticResult {
  /** Every fault found. Empty when the item passes the static checks. */
  problems: CheckProblem[];
  /** The manifest, when it passed the schema. */
  manifest: Manifest | undefined;
  /** The text of an `.html` entry, when it was read. The headless run uses the same text. */
  entryHtml: string | undefined;
}

/**
 * The checks that do not run the item: the folder, the manifest, the files in the folder, the
 * size of the entry, and what the entry holds (the scan of an `.html` entry, the first bytes
 * of audio). It lists every fault. When the manifest is not valid, it checks no more, because
 * the other checks need the manifest to know the entry.
 */
export async function checkStatic(
  folder: string,
  options: CheckOptions = {},
): Promise<StaticResult> {
  const maxBytes = options.maxBytes ?? ITEM_MAX_BYTES;
  const problems: CheckProblem[] = [];
  const fail = (check: CheckName, message: string) => {
    problems.push({ check, message });
  };
  const result = (manifest?: Manifest, entryHtml?: string): StaticResult => ({
    problems,
    manifest,
    entryHtml,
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

  const entry = manifest.kind === "quiz" ? undefined : manifest.entry;
  const holds =
    entry === undefined
      ? MANIFEST
      : `${MANIFEST} and its entry file (${entry})`;
  for (const file of listing) {
    if (file.name === MANIFEST) continue;
    if (!file.isFile()) {
      fail("files", notRegular(file));
    } else if (file.name !== entry) {
      fail(
        "files",
        `${file.name} is not part of the item. An item holds only ${holds}. Remove it.`,
      );
    }
  }
  if (entry === undefined) return result(manifest);

  const entryFile = listing.find((f) => f.name === entry);
  if (entryFile === undefined) {
    fail(
      "entry",
      `${entry} is missing. The manifest names it as the entry, so put it in the folder.`,
    );
    return result(manifest);
  }
  if (!entryFile.isFile()) return result(manifest); // already reported above

  const listen = manifest.kind === "listen";
  const entryRead = await readFile(
    folder,
    entry,
    maxBytes,
    listen ? HEAD_BYTES : undefined,
  );
  if (entryRead.kind !== "ok") {
    fail(entryRead.kind === "big" ? "size" : "entry", entryRead.message);
    return result(manifest);
  }
  if (listen) {
    if (!looksLikeAudio(entry, entryRead.bytes)) fail("entry", notAudio(entry));
    return result(manifest);
  }
  const entryHtml = entryRead.bytes.toString("utf8");
  problems.push(...scanHtml(entryHtml, entry));
  return result(manifest, entryHtml);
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

/** An `.mp3` starts with an ID3 tag or an MPEG frame. An `.m4a` has an `ftyp` box at byte 4. */
function looksLikeAudio(name: string, bytes: Buffer): boolean {
  if (name.endsWith(".m4a")) {
    return bytes.subarray(4, 8).toString("latin1") === "ftyp";
  }
  const [first, second] = bytes;
  return (
    bytes.subarray(0, 3).toString("latin1") === "ID3" ||
    (first === 0xff && second !== undefined && (second & 0xe0) === 0xe0)
  );
}

function notAudio(name: string): string {
  const like = name.endsWith(".m4a")
    ? 'an M4A file (an "ftyp" box)'
    : "an MP3 file (an ID3 tag or an MPEG frame)";
  return `${name} is not audio: it does not start like ${like}.`;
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
