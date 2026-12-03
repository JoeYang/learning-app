import { findFileLinks } from "./one-file";
import type { CheckProblem } from "./types";

/**
 * The static scan of an `.html` entry. An item is one file that runs offline from a `blob:` URL,
 * so the scan refuses two faults:
 *
 * - an outside URL: a network address anywhere in the file, in an attribute, a style or a script;
 * - a link to another file, such as `<img src="a.png">` (the one-file rule, see `one-file.ts`).
 *
 * It reads the text, not the page, so a script that builds an address at run time is not seen
 * here. The headless run blocks and reports those.
 */

const LISTED_MAX = 20;
const SHOWN_MAX = 80;

/** The namespace addresses that inline svg and xhtml use. They name a vocabulary and load nothing. */
const NAMESPACES = new Set([
  "http://www.w3.org/2000/svg",
  "http://www.w3.org/1999/xlink",
  "http://www.w3.org/1999/xhtml",
  "http://www.w3.org/1998/math/mathml",
  "http://www.w3.org/xml/1998/namespace",
  "http://www.w3.org/2000/xmlns",
]);

const HOST = String.raw`(?:[a-z0-9-]+(?:\.[a-z0-9-]+)+|localhost)(?::\d+)?`;
/** What can follow a scheme or a host in an address: up to a space, a quote, a bracket or a tag. */
const REST = "[^\\s\"'<>`\\\\)]*";
/** `https://x.com/a`, `wss://x.com`, `ftp://x.com`. */
const NETWORK_URL = new RegExp(`(?:https?|wss?|ftp):\\/\\/${REST}`, "gi");
/** `//x.com/a` straight after a quote, a bracket or `=`. Base64 text has no dot, so it is not a host. */
const PROTOCOL_RELATIVE = new RegExp(`(?<=["'\`(=])\\/\\/${HOST}${REST}`, "gi");

/** A value that the two scans for outside URLs report, so the one-file rule leaves it alone. */
const IS_NETWORK = new RegExp(
  `^\\s*(?:(?:https?|wss?|ftp):\\/\\/|\\/\\/${HOST})`,
  "i",
);

interface Finding {
  index: number;
  message: (line: number) => string;
}

/** The problems in an entry file, each with its line. All have the check name `urls`. */
export function scanHtml(source: string, fileName: string): CheckProblem[] {
  // Comments do not run, so blank them. The text keeps its length, so every index stays true.
  const text = source.includes("<!--")
    ? source.replace(/<!--[\s\S]*?(?:-->|$)/g, (c) => c.replace(/[^\n]/g, " "))
    : source;
  const findings: Finding[] = [];

  const outside = (index: number, url: string) =>
    findings.push({
      index,
      message: (line) =>
        `${fileName}:${String(line)}: "${shorten(url)}" is an outside URL. An item must work offline, so put the content inside the file or remove the link.`,
    });
  const another = (index: number, what: string) =>
    findings.push({
      index,
      message: (line) =>
        `${fileName}:${String(line)}: ${what} points at another file. An item is one file, so put the content inside it (an image or a sound can be a data: URL).`,
    });

  for (const m of text.matchAll(NETWORK_URL)) {
    if (!NAMESPACES.has(namespaceKey(m[0]))) outside(m.index, m[0]);
  }
  for (const m of text.matchAll(PROTOCOL_RELATIVE)) outside(m.index, m[0]);
  for (const link of findFileLinks(text)) {
    if (!IS_NETWORK.test(link.value)) {
      another(link.index, link.describe(shorten(link.value)));
    }
  }

  findings.sort((a, b) => a.index - b.index);
  const lineOf = lineLookup(text);
  const problems: CheckProblem[] = findings
    .slice(0, LISTED_MAX)
    .map((f) => ({ check: "urls", message: f.message(lineOf(f.index)) }));
  if (findings.length > LISTED_MAX) {
    problems.push({
      check: "urls",
      message: `${fileName}: ${String(findings.length - LISTED_MAX)} more problems of this kind are not listed.`,
    });
  }
  return problems;
}

/** `http://www.w3.org/2000/svg.` and `.../svg/` both read as the namespace `.../svg`. */
function namespaceKey(url: string): string {
  return url
    .toLowerCase()
    .replace(/[.,;:]+$/, "")
    .replace(/\/+$/, "");
}

function shorten(value: string): string {
  return value.length > SHOWN_MAX ? `${value.slice(0, SHOWN_MAX)}…` : value;
}

/** A function from a position in the text to its line, counted from 1. */
function lineLookup(text: string): (index: number) => number {
  const starts = [0];
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) {
    starts.push(i + 1);
  }
  return (index) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if ((starts[mid] ?? 0) <= index) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  };
}
