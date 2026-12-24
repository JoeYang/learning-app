import { readFileSync } from "node:fs";
import type { DeckSource, SlideSource } from "@joes-learning-app/kits";
import { describe, expect, it } from "vitest";

/** One fact of a ledger (`sources.md`): what a deck may state, where it is from, and its hedge. */
export interface LedgerRow {
  fact: string;
  source: string;
  /** Empty, or the hedge of the source as quoted phrases that the deck must contain. */
  doubt: string;
}

/** A ledger could not be read. The message names the session and what is wrong. */
export class LedgerError extends Error {
  override name = "LedgerError";
}

const COLUMNS = ["fact", "source", "doubt"] as const;

/** The cells of one line of a table. `\|` is a bar inside a cell. */
function cells(line: string): string[] {
  const inner = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return inner
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replaceAll("\\|", "|").trim());
}

/**
 * The facts of one session of a ledger: the rows of the table under `## Session <n>`, whose
 * columns are Fact, Source and Doubt. It refuses a session that is not there, a session with
 * no table, other columns, and a row with a cell too many or too few.
 */
export function ledgerRows(markdown: string, session: number): LedgerRow[] {
  const lines = markdown.split("\n");
  const heading = new RegExp(`^## Session ${String(session)}\\b`);
  const start = lines.findIndex((line) => heading.test(line));
  if (start === -1) {
    throw new LedgerError(
      `The ledger has no "## Session ${String(session)}" section.`,
    );
  }
  const rows: LedgerRow[] = [];
  let header = false;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (line.startsWith("## ")) break;
    if (!line.trim().startsWith("|")) continue;
    const row = cells(line);
    if (!header) {
      if (
        row.map((cell) => cell.toLowerCase()).join("|") !== COLUMNS.join("|")
      ) {
        throw new LedgerError(
          `Session ${String(session)}: the columns of the table must be Fact | Source | Doubt.`,
        );
      }
      header = true;
      continue;
    }
    if (row.every((cell) => /^:?-+:?$/.test(cell))) continue;
    if (row.length !== COLUMNS.length) {
      throw new LedgerError(
        `Session ${String(session)}: line ${String(i - start + 1)} has ${String(row.length)} cells, not 3.`,
      );
    }
    rows.push({
      fact: row[0] ?? "",
      source: row[1] ?? "",
      doubt: row[2] ?? "",
    });
  }
  if (!header)
    throw new LedgerError(`Session ${String(session)} has no table.`);
  return rows;
}

/**
 * The numbers that some text shows in digits, in its order: no sign, no thousands comma, and
 * 20.00 as 20. Digits that follow a letter (Q1) are part of a name, and are not numbers.
 */
export function numbersIn(text: string): string[] {
  const found =
    text.match(/(?<![A-Za-z\d.,])\d[\d,]*(?:\.\d+)?|(?<=\.)\d+/g) ?? [];
  return found.map((token) => String(Number(token.replaceAll(",", ""))));
}

/**
 * The words that some markup shows, with the labels of its drawings. It leaves out a block of
 * code, and the number that the kit gives a table or a figure ("Table 3"), which is no fact.
 */
function shown(markup: string): string {
  return markup
    .replace(/<pre><code>[\s\S]*?<\/code><\/pre>/g, " ")
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<b>(?:Table|Figure) \d+<\/b>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&#?\w+;/g, " ");
}

/** What a slide shows, and what it says, as markup. */
function parts(slide: SlideSource): { seen: string; said: string } {
  if (slide.kind === "title") return { seen: slide.abstract, said: slide.say };
  if (slide.kind === "content") {
    return { seen: `${slide.heading} ${slide.html}`, said: slide.say };
  }
  const { stem, options, why } = slide.question;
  return {
    seen: [slide.heading, slide.figure, stem, ...options, why].join(" "),
    said: "",
  };
}

const plain = (text: string): string =>
  shown(text).replace(/\s+/g, " ").toLowerCase();

/**
 * Where a deck leaves its ledger, one line for each problem, and none when it holds. A number
 * that a slide or a question shows in digits must be in a fact of the session. A hedge of the
 * session (a quoted phrase in a Doubt cell) must be in the deck, on a slide or in the narration.
 * The narration writes its numbers as words, so a reader checks those, not this.
 */
export function ledgerProblems(
  deck: DeckSource,
  session: number,
  rows: readonly LedgerRow[],
): string[] {
  const facts = new Set(rows.flatMap((row) => numbersIn(row.fact)));
  const problems: string[] = [];
  let all = "";
  for (const [i, slide] of deck.slides.entries()) {
    const { seen, said } = parts(slide);
    all += ` ${plain(seen)} ${plain(said)}`;
    for (const number of new Set(numbersIn(shown(seen)))) {
      if (facts.has(number)) continue;
      problems.push(
        `${deck.id} slide ${String(i + 1)}: ${number} is in no fact of session ${String(session)}`,
      );
    }
  }
  for (const row of rows) {
    for (const [, hedge] of row.doubt.matchAll(/"([^"]+)"/g)) {
      if (hedge === undefined || all.includes(plain(hedge))) continue;
      problems.push(
        `${deck.id}: the hedge "${hedge}" of session ${String(session)} is nowhere in the deck`,
      );
    }
  }
  return problems;
}

/** The session of a deck, from the two digits of its id (`a-course-07-a-name` is session 7). */
function sessionOf(deck: DeckSource): number {
  const digits = /-(\d\d)-/.exec(deck.id)?.[1];
  if (digits === undefined) {
    throw new LedgerError(
      `${deck.id}: the id of a deck has no session number in it.`,
    );
  }
  return Number(digits);
}

/** The tests that hold the decks of a course to its ledger, the file `ledger`. */
export function describeLedger(
  decks: readonly DeckSource[],
  ledger: string,
): void {
  describe("the ledger of the course", () => {
    it.each(decks.map((deck) => [deck.id, deck] as const))(
      "%s shows only numbers of its session, and keeps its hedges",
      (_id, deck) => {
        const session = sessionOf(deck);
        const rows = ledgerRows(readFileSync(ledger, "utf8"), session);
        expect(ledgerProblems(deck, session, rows)).toEqual([]);
      },
    );
  });
}
