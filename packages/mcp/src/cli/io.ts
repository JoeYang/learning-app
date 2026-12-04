import { pathToFileURL } from "node:url";

/** Where a command writes. A line has no newline at its end. A test passes its own. */
export interface Io {
  out(line: string): void;
  err(line: string): void;
}

/** The terminal: `out` to stdout, `err` to stderr. */
export const consoleIo: Io = {
  out: (line) => {
    console.log(line);
  },
  err: (line) => {
    console.error(line);
  },
};

/**
 * True when the module with this URL is the file that node was started with, so that a command
 * runs itself when it is started as a command, and not when a test imports it. (The same as the
 * one in `packages/kits`, which does not export it.)
 */
export function isMain(moduleUrl: string): boolean {
  const started = process.argv[1];
  return started !== undefined && moduleUrl === pathToFileURL(started).href;
}
