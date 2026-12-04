import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { codeOf } from "./session";
import { StudyError } from "./types";

export interface ReadOptions {
  readonly file: string;
  /** What the file is, for a message: `the entry file deck.html`. Never its path. */
  readonly what: string;
  readonly maxBytes: number;
  /** The most, as a person reads it: `25 MiB`. */
  readonly limit: string;
}

/**
 * Reads a plain file, with no more than `maxBytes` in memory, and nothing that can swap or
 * stall it: the file is opened without following a link (so a file that is swapped for a link
 * after it was checked is refused, not read), without waiting for a writer (so a named pipe
 * does not hang the call), and the kind and the size are taken from the open file, not from
 * the path. A link, a folder, a pipe or a device is refused with the same message as any file
 * that is not a plain one.
 */
export async function readRegularFile(
  options: ReadOptions,
): Promise<{ bytes: Buffer<ArrayBuffer>; mode: number }> {
  const { file, what, maxBytes, limit } = options;
  let handle;
  try {
    handle = await open(
      file,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
  } catch (error) {
    const code = codeOf(error);
    if (code === "ENOENT") {
      throw new StudyError("not-found", `${what} is missing.`);
    }
    if (code === "ELOOP") {
      throw new StudyError(
        "rejected",
        `${what} is a link, which is not followed. Use a plain file.`,
      );
    }
    throw new StudyError("local-file", `${what} could not be read (${code}).`);
  }
  try {
    const info = await handle.stat();
    if (!info.isFile()) {
      throw new StudyError("rejected", `${what} is not a plain file.`);
    }
    if (info.size > maxBytes) {
      throw new StudyError(
        "rejected",
        `${what} is over ${limit}, which is the most that it may be.`,
      );
    }
    const bytes = Buffer.alloc(info.size);
    let read = 0;
    while (read < bytes.length) {
      const { bytesRead } = await handle.read(
        bytes,
        read,
        bytes.length - read,
        read,
      );
      if (bytesRead === 0) {
        break;
      }
      read += bytesRead;
    }
    return {
      bytes: read === bytes.length ? bytes : bytes.subarray(0, read),
      mode: info.mode & 0o777,
    };
  } catch (error) {
    if (error instanceof StudyError) {
      throw error;
    }
    throw new StudyError(
      "local-file",
      `${what} could not be read (${codeOf(error)}).`,
    );
  } finally {
    await handle.close();
  }
}
