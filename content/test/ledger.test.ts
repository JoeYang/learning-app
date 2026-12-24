import type { DeckSource, SlideSource } from "@joes-learning-app/kits";
import { describe, expect, it } from "vitest";
import {
  LedgerError,
  ledgerProblems,
  ledgerRows,
  numbersIn,
  type LedgerRow,
} from "./ledger";

const LEDGER = `# Sources

## Session 6: Exposure

| Fact | Source | Doubt |
| --- | --- | --- |
| Net is 20% | guide | |

## Session 7: Execution

Some words before the table.

| Fact                                   | Source           | Doubt                    |
| -------------------------------------- | ---------------- | ------------------------ |
| The shortfall is A$11,203, or 56 bps   | guide; book.ts   |                          |
| Impact was about 9 bps, 1998 to 2016   | a paper \\| a note | "read through a summary" |
`;

const content = (html: string, say = "Spoken."): SlideSource => ({
  kind: "content",
  heading: "A heading",
  html,
  say,
});

const question = (
  stem: string,
  options: string[],
  why: string,
): SlideSource => ({
  kind: "question",
  heading: "Q1",
  figure: "",
  question: {
    id: "q1",
    stem,
    options,
    answer: 0,
    why,
    layout: "stacked",
    beside: false,
  },
});

const deck = (...slides: SlideSource[]): DeckSource => ({
  id: "a-course-07-a-deck",
  version: 1,
  title: "A deck",
  track: "A track",
  slides: [
    { kind: "title", abstract: "An abstract.", say: "Hello." },
    ...slides,
  ],
});

const ROWS: LedgerRow[] = ledgerRows(LEDGER, 7);
const HEDGED = content("<p>Fine.</p>", "We read through a summary.");
const problems = (...slides: SlideSource[]): string[] =>
  ledgerProblems(deck(HEDGED, ...slides), 7, ROWS);

describe("numbersIn", () => {
  it.each([
    ["A$11,203, or 56 bps", ["11203", "56"]],
    ["a loss of −1,600 and -803", ["1600", "803"]],
    ["20.00 is 20.0 is 20", ["20", "20", "20"]],
    ["Q1 asks about O-1002 and T-1", ["1002", "1"]],
    ["1.5% × √0.09 = 0.45%", ["1.5", "0.09", "0.45"]],
    ["version 0.2.177", ["0.2", "177"]],
    ["no number here", []],
  ])("reads %j", (text, numbers) => {
    expect(numbersIn(text)).toEqual(numbers);
  });
});

describe("ledgerRows", () => {
  it("gives the rows of one session, with no header and no rule line", () => {
    expect(ROWS).toEqual([
      {
        fact: "The shortfall is A$11,203, or 56 bps",
        source: "guide; book.ts",
        doubt: "",
      },
      {
        fact: "Impact was about 9 bps, 1998 to 2016",
        source: "a paper | a note",
        doubt: '"read through a summary"',
      },
    ]);
    expect(ledgerRows(LEDGER, 6)).toHaveLength(1);
  });

  it("refuses a session that the ledger does not have", () => {
    expect(() => ledgerRows(LEDGER, 8)).toThrow(LedgerError);
    expect(() => ledgerRows(LEDGER, 8)).toThrow(/no "## Session 8"/);
  });

  it("refuses a session with no table", () => {
    expect(() =>
      ledgerRows("## Session 3: Mandate\n\nWords only.\n", 3),
    ).toThrow(/Session 3 has no table/);
  });

  it("refuses a table whose columns are not Fact, Source, Doubt", () => {
    const bad =
      "## Session 3: Mandate\n\n| Fact | Key |\n| --- | --- |\n| a | b |\n";
    expect(() => ledgerRows(bad, 3)).toThrow(/Fact \| Source \| Doubt/);
  });

  it("refuses a row with a cell too many or too few, and names its line", () => {
    const bad =
      "## Session 3: Mandate\n\n| Fact | Source | Doubt |\n| --- | --- | --- |\n| a | b |\n";
    expect(() => ledgerRows(bad, 3)).toThrow(/line 5 has 2 cells/);
  });
});

describe("ledgerProblems", () => {
  it("passes a slide whose numbers are all facts of the session", () => {
    expect(
      problems(content("<p>A$11,203 is 56 bps. About 9 bps.</p>")),
    ).toEqual([]);
  });

  it("names the slide and the number that no fact holds", () => {
    expect(problems(content("<p>It cost 57 bps.</p>"))).toEqual([
      "a-course-07-a-deck slide 3: 57 is in no fact of session 7",
    ]);
  });

  it("does not take a number of another session", () => {
    expect(problems(content("<p>Net is 20%.</p>"))).toHaveLength(1);
  });

  it("reads the stem, the options and the why of a question", () => {
    const q = question(
      "Was it 56 bps?",
      ["56", "65"],
      "Because 11,203 of 2,000,000.",
    );
    expect(problems(q)).toEqual([
      "a-course-07-a-deck slide 3: 65 is in no fact of session 7",
      "a-course-07-a-deck slide 3: 2000000 is in no fact of session 7",
    ]);
  });

  it("reads the labels of a drawing, and not its geometry or its style", () => {
    const svg =
      '<svg viewBox="0 0 340 200"><style>.a{font-size:12px}</style><title>Costs</title>' +
      '<rect x="14" width="77"/><text x="3" y="4">−4,800</text></svg>';
    expect(problems(content(svg))).toEqual([
      "a-course-07-a-deck slide 3: 4800 is in no fact of session 7",
    ]);
  });

  it("leaves a block of code and the narration alone", () => {
    const html =
      "<pre><code>max_turns=12</code></pre><p>&#8722;56 bps&nbsp;here</p>";
    expect(problems(content(html, "Spoken: 99 times."))).toEqual([]);
  });

  it("does not count the number of a table or of a figure", () => {
    const html =
      '<div class="pp-table__cap"><b>Table 3</b> Costs.</div>' +
      '<figcaption class="pp-fig__cap"><b>Figure 2</b> The curve.</figcaption>';
    expect(problems(content(html))).toEqual([]);
    expect(problems(content("<p><b>Table 3</b> has 4 rows.</p>"))).toHaveLength(
      1,
    );
  });

  it("gives a number once for a slide, however often the slide shows it", () => {
    expect(problems(content("<p>57 and 57 and 57.0</p>"))).toHaveLength(1);
  });

  it("asks for each hedge of the session, on a slide or in the narration", () => {
    const bare = deck(content("<p>About 9 bps.</p>"));
    expect(ledgerProblems(bare, 7, ROWS)).toEqual([
      'a-course-07-a-deck: the hedge "read through a summary" of session 7 is nowhere in the deck',
    ]);
    const onSlide = deck(
      content("<p>About 9 bps, Read through\n a summary.</p>"),
    );
    expect(ledgerProblems(onSlide, 7, ROWS)).toEqual([]);
  });
});
