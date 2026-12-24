import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DeckSource, SlideSource } from "@joes-learning-app/kits";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { regionsOf, snippetProblems, type SnippetLimits } from "./snippet-rule";

const LIMITS: SnippetLimits = { maxLines: 3, maxColumns: 20, maxBlocks: 2 };

/** The regions of the Java, as the rule gets them. */
const REGIONS = new Set([
  "int a = 1;",
  "int b = 2;",
  "int c = 3;",
  "if (a < b) {\n  swap();\n}",
  "one\ntwo\nthree\nfour",
  "a line of code that is too wide",
]);

const block = (code: string): string =>
  `<pre><code>${code.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</code></pre>`;

const content = (heading: string, html: string): SlideSource => ({
  kind: "content",
  heading,
  html,
  say: "Spoken.",
});

const deck = (...slides: SlideSource[]): DeckSource => ({
  id: "a-deck",
  version: 1,
  title: "A deck",
  track: "A track",
  slides: [
    { kind: "title", abstract: "An abstract.", say: "Hello." },
    ...slides,
  ],
});

const problems = (d: DeckSource, limits = LIMITS): string[] =>
  snippetProblems(d, REGIONS, limits);

describe("snippetProblems", () => {
  it("has nothing to say about a deck with no code, or with regions inside the limits", () => {
    expect(problems(deck(content("Words", "<p>No code here.</p>")))).toEqual(
      [],
    );
    const shown = deck(
      content("One", `<p>Look.</p>${block("int a = 1;")}`),
      content("Two", block("if (a < b) {\n  swap();\n}")),
    );
    expect(problems(shown)).toEqual([]);
  });

  it("refuses code that is not a region of the Java, and names the slide", () => {
    const found = problems(deck(content("Typed", block("int z = 9;"))));
    expect(found).toEqual(["a-deck slide 2: code that is no snippet"]);
  });

  it("refuses a region with too many lines, and one with a line too wide", () => {
    const tall = problems(
      deck(content("Tall", block("one\ntwo\nthree\nfour"))),
    );
    expect(tall).toEqual(["a-deck slide 2: 4 lines of code, over 3"]);
    const wide = problems(
      deck(content("Wide", block("a line of code that is too wide"))),
    );
    expect(wide).toEqual([
      'a-deck slide 2: 31 columns, over 20: "a line of code that is too wide"',
    ]);
  });

  it("counts the blocks of the whole deck against maxBlocks, and not when there is none", () => {
    const three = deck(
      content("One", block("int a = 1;")),
      content("Two", block("int b = 2;")),
      content("Three", block("int c = 3;")),
    );
    expect(problems(three)).toEqual(["a-deck: 3 blocks of code, over 2"]);
    expect(problems(three, { maxLines: 3, maxColumns: 20 })).toEqual([]);
  });

  it("refuses inline code and Java punctuation in the words of a slide", () => {
    const inline = problems(
      deck(content("Inline", "<p>Call <code>x</code>.</p>")),
    );
    expect(inline).toEqual(["a-deck slide 2: inline code"]);
    const words = problems(
      deck(content("Words", "<p>Call acquire() now.</p>")),
    );
    expect(words).toEqual(["a-deck slide 2: Java in the words"]);
  });

  it("reads the check questions too, which no slide shows, and names them", () => {
    const checked: DeckSource = {
      ...deck(content("Rules · The rule", "<p>Words.</p>")),
      check: [
        {
          id: "c1",
          stem: "What does <code>run</code> do?",
          options: ["It calls release()", "Nothing"],
          answer: 1,
          why: "Because.",
          teaches: "Rules · The rule",
        },
      ],
    };
    expect(problems(checked)).toEqual([
      "a-deck check question 1: inline code",
      "a-deck check question 1: Java in the words",
    ]);
  });

  it("reads the stem, the options and the why of a question too", () => {
    const asked: SlideSource = {
      kind: "question",
      heading: "A question",
      figure: "",
      say: "Asked.",
      question: {
        id: "q1",
        stem: "What does it do?",
        options: ["It calls release()", "Nothing"],
        answer: 1,
        why: "Because.",
        layout: "stacked",
        beside: false,
      },
    };
    expect(problems(deck(asked))).toEqual([
      "a-deck slide 2: Java in the words",
    ]);
  });
});

describe("snippetProblems, for a course that allows short inline code", () => {
  const INLINE = { ...LIMITS, maxInline: 12 };
  const inline = (html: string) =>
    problems(deck(content("Inline", html)), INLINE);

  it("lets a name stand in a sentence", () => {
    expect(inline("<p>Set <code>tools=[]</code> here.</p>")).toEqual([]);
  });

  it("refuses inline code that is too long, and names it", () => {
    expect(inline("<p><code>permission_mode</code></p>")).toEqual([
      'a-deck slide 2: inline code of 15 characters, over 12: "permission_mode"',
    ]);
  });

  it("still refuses a call or braces in the words, and a block that is no region", () => {
    expect(inline("<p><code>pay()</code></p>")).toEqual([
      "a-deck slide 2: Java in the words",
    ]);
    expect(inline(block("int z = 9;"))).toEqual([
      "a-deck slide 2: code that is no snippet",
    ]);
  });

  it("holds the check questions to the same length", () => {
    const checked: DeckSource = {
      ...deck(content("Rules · The rule", "<p>Words.</p>")),
      check: [
        {
          id: "c1",
          stem: "What does <code>run</code> do?",
          options: ["<code>permission_mode</code>", "Nothing"],
          answer: 1,
          why: "Because.",
          teaches: "Rules · The rule",
        },
      ],
    };
    expect(problems(checked, INLINE)).toEqual([
      'a-deck check question 1: inline code of 15 characters, over 12: "permission_mode"',
    ]);
  });
});

describe("regionsOf", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "rule-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("answers the regions of the files that a course names, and only those", async () => {
    const path = join(dir, "desk.py");
    await writeFile(path, "# snippet:a\nx = 1\n# end-snippet:a\ny = 2\n");
    expect([...regionsOf([path])]).toEqual(["x = 1"]);
  });

  it("fails on a file that is not there, and does not answer an empty set", () => {
    expect(() => regionsOf([join(dir, "Missing.py")])).toThrow(
      /Missing\.py: the file could not be read/,
    );
  });
});
