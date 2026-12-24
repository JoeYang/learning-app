import { readFileSync } from "node:fs";

/**
 * A code region of a source file, between `// snippet:<name>` and `// end-snippet:<name>`,
 * or between `# snippet:<name>` and `# end-snippet:<name>` in a file such as Python's.
 */
export interface Snippet {
  name: string;
  /** The line of the opening marker, from 1. */
  line: number;
  /** The code: the lines between the markers, without the marker lines of regions inside it. */
  code: string;
}

/** A snippet could not be taken from a file. The message names the file and the region. */
export class SnippetError extends Error {
  override name = "SnippetError";
}

const START = /^\s*(?:\/\/|#)\s*snippet:([A-Za-z0-9_-]+)\s*$/;
const END = /^\s*(?:\/\/|#)\s*end-snippet:([A-Za-z0-9_-]+)\s*$/;

/** How a message writes the comment of a marker, in the language of `file`. */
function comment(file: string): string {
  return file.endsWith(".py") ? "#" : "//";
}

/**
 * The lines of the region `name` in `file`: the lines between `// snippet:<name>` and
 * `// end-snippet:<name>` (`#` in place of `//` in Python), with the indent that all of them share taken off, and with the marker
 * lines of any region inside it dropped. Code that a slide shows comes from here, never from a
 * string in the deck, so that a test can compile the file that it came from.
 *
 * It refuses, with a message that names the file and the region: a name that the file does not
 * have, a region that is opened twice, a region that is never closed, an end with no start, and a
 * region with no code in it. The whole file is read, so a fault in another region is refused too.
 */
export function snippet(file: string, name: string): string {
  const found = listSnippets(file).find((s) => s.name === name);
  if (found === undefined) {
    const known = listSnippets(file).map((s) => s.name);
    throw new SnippetError(
      `${file}: there is no snippet "${name}". ${known.length === 0 ? "The file has no snippet regions." : `It has: ${known.join(", ")}.`} Mark one with ${comment(file)} snippet:${name} and ${comment(file)} end-snippet:${name}.`,
    );
  }
  return found.code;
}

/** Every region of `file`, in the order of their opening markers. */
export function listSnippets(file: string): Snippet[] {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    throw new SnippetError(
      `${file}: the file could not be read (${error instanceof Error ? error.message : String(error)}).`,
      { cause: error },
    );
  }
  return parse(file, text.split(/\r?\n/));
}

interface Open {
  name: string;
  line: number;
  /** The index of the opening marker in `lines`. */
  at: number;
}

function parse(file: string, lines: readonly string[]): Snippet[] {
  const opened = new Map<string, Open>();
  const seen = new Set<string>();
  const out: (Snippet & { order: number })[] = [];
  lines.forEach((text, at) => {
    const line = at + 1;
    const start = START.exec(text)?.[1];
    if (start !== undefined) {
      if (seen.has(start)) {
        throw new SnippetError(
          `${file}: line ${String(line)}: the snippet "${start}" is opened twice. Give each region its own name.`,
        );
      }
      seen.add(start);
      opened.set(start, { name: start, line, at });
      return;
    }
    const end = END.exec(text)?.[1];
    if (end === undefined) return;
    const open = opened.get(end);
    if (open === undefined) {
      throw new SnippetError(
        `${file}: line ${String(line)}: ${comment(file)} end-snippet:${end} has no ${comment(file)} snippet:${end} before it.`,
      );
    }
    opened.delete(end);
    const body = lines
      .slice(open.at + 1, at)
      .filter((l) => !START.test(l) && !END.test(l));
    if (body.every((l) => l.trim() === "")) {
      throw new SnippetError(
        `${file}: the snippet "${end}" (line ${String(open.line)}) is empty. Put code between its markers.`,
      );
    }
    out.push({
      name: end,
      line: open.line,
      code: dedent(body),
      order: open.at,
    });
  });
  const [left] = opened.values();
  if (left !== undefined) {
    throw new SnippetError(
      `${file}: the snippet "${left.name}" (line ${String(left.line)}) is never closed. Add ${comment(file)} end-snippet:${left.name}.`,
    );
  }
  return out
    .sort((a, b) => a.order - b.order)
    .map(({ name, line, code }) => ({ name, line, code }));
}

/** Takes off the indent that every line that is not blank shares, and the blank lines at the ends. */
function dedent(body: readonly string[]): string {
  let first = 0;
  let last = body.length;
  while (first < last && (body[first] ?? "").trim() === "") first += 1;
  while (last > first && (body[last - 1] ?? "").trim() === "") last -= 1;
  const kept = body.slice(first, last);
  const indents = kept
    .filter((l) => l.trim() !== "")
    .map((l) => /^[ \t]*/.exec(l)?.[0].length ?? 0);
  const common = indents.length === 0 ? 0 : Math.min(...indents);
  return kept.map((l) => l.slice(common).replace(/\s+$/, "")).join("\n");
}
