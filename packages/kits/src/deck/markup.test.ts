import { describe, expect, it } from "vitest";
import {
  MarkupError,
  cols,
  code,
  env,
  figure,
  hl,
  questionSlide,
  slide,
  steps,
  table,
  titleSlide,
  visibleText,
} from "./markup";

const asked = {
  id: "obs-1",
  heading: "Try it",
  stem: "Which is the claim?",
  options: ["cat", "dog", "emu", "fox"],
  answer: 1,
  why: "Because of the rule.",
  say: "Have a go.",
};

describe("titleSlide, slide and questionSlide", () => {
  it("makes a title slide", () => {
    expect(titleSlide("A short abstract.", "Hello.")).toEqual({
      kind: "title",
      abstract: "A short abstract.",
      say: "Hello.",
    });
  });

  it("makes a content slide", () => {
    expect(slide("An idea", "<p>Words.</p>", "Here is an idea.")).toEqual({
      kind: "content",
      heading: "An idea",
      html: "<p>Words.</p>",
      say: "Here is an idea.",
    });
  });

  it("makes a question slide with the layout stacked, no figure, and no beside", () => {
    expect(questionSlide(asked)).toEqual({
      kind: "question",
      heading: "Try it",
      figure: "",
      say: "Have a go.",
      question: {
        id: "obs-1",
        stem: "Which is the claim?",
        options: ["cat", "dog", "emu", "fox"],
        answer: 1,
        why: "Because of the rule.",
        layout: "stacked",
        beside: false,
      },
    });
  });

  it("takes a figure, a layout and beside", () => {
    const made = questionSlide({
      ...asked,
      figure: "<svg></svg>",
      layout: "grid",
      beside: "wide",
    });
    expect(made.figure).toBe("<svg></svg>");
    expect(made.question.layout).toBe("grid");
    expect(made.question.beside).toBe("wide");
    expect(questionSlide({ ...asked, beside: true }).question.beside).toBe(
      true,
    );
  });

  it.each(["stacked", "inline", "grid"] as const)(
    "accepts the layout %s",
    (layout) => {
      expect(questionSlide({ ...asked, layout }).question.layout).toBe(layout);
    },
  );

  it.each(["narrow", "yes", 1, null])(
    "refuses beside=%j, and says how it can be set",
    (beside) => {
      expect(() =>
        questionSlide({ ...asked, beside: beside as never }),
      ).toThrow(MarkupError);
      expect(() =>
        questionSlide({ ...asked, beside: beside as never }),
      ).toThrow(/true or "wide"/);
    },
  );

  it.each(["row", "", null])("refuses the layout %j", (layout) => {
    expect(() => questionSlide({ ...asked, layout: layout as never })).toThrow(
      /stacked, inline or grid/,
    );
  });

  it("lays the choices out stacked when no layout is given", () => {
    expect(questionSlide(asked).question.layout).toBe("stacked");
  });

  it("copies the options, so that a later change to the list does not change the slide", () => {
    const options = ["a", "b", "c"];
    const made = questionSlide({ ...asked, options, answer: 0 });
    options.push("d");
    expect(made.question.options).toEqual(["a", "b", "c"]);
  });
});

describe("env", () => {
  it("carries its label, number and title", () => {
    const html = env("definition", "A claim is a statement.", {
      number: 1,
      title: "Claim",
    });
    expect(html).toContain('class="pp pp-env pp-env--definition"');
    expect(html).toContain(
      '<span class="pp-env__label">Definition 1<span class="pp-env__title">Claim</span>.</span>',
    );
    expect(html).toContain(
      '<div class="pp-env__body"><p>A claim is a statement.</p></div>',
    );
  });

  it.each([
    ["definition", "Definition"],
    ["theorem", "Theorem"],
    ["example", "Example"],
    ["note", "Note"],
    ["warning", "Warning"],
    ["solution", "Solution"],
  ] as const)("names the kind %s as %s", (kind, name) => {
    const html = env(kind, "Text.");
    expect(html).toContain(`pp-env--${kind}`);
    expect(html).toContain(`<span class="pp-env__label">${name}.</span>`);
  });

  it("leaves out the number when there is none, and keeps the number 0", () => {
    expect(env("note", "x")).toContain(">Note.<");
    expect(env("note", "x", { number: 0 })).toContain(">Note 0.<");
  });

  it("renames the kind with a label", () => {
    expect(env("theorem", "x", { label: "Rule", number: 2 })).toContain(
      ">Rule 2.<",
    );
  });

  it("keeps markup that begins with a tag, and wraps plain text in a paragraph", () => {
    expect(env("note", "<ul><li>a</li></ul>")).toContain(
      '<div class="pp-env__body"><ul><li>a</li></ul></div>',
    );
    expect(env("note", "  <p>x</p>")).toContain(
      '<div class="pp-env__body">  <p>x</p></div>',
    );
    expect(env("note", "Plain.")).toContain("<p>Plain.</p>");
  });

  it("can be hidden, as a Solution is until its question is answered", () => {
    expect(env("solution", "x", { hidden: true })).toContain(
      'class="pp pp-env pp-env--solution" hidden>',
    );
    expect(env("solution", "x")).not.toContain("hidden");
  });

  it("refuses a kind that does not exist, and names the kinds", () => {
    expect(() => env("sidebar" as never, "x")).toThrow(MarkupError);
    expect(() => env("sidebar" as never, "x")).toThrow(
      /definition.*example.*note.*solution/s,
    );
  });

  it("refuses a kind that is a property name of an object", () => {
    expect(() => env("constructor" as never, "x")).toThrow(MarkupError);
  });
});

describe("figure and table", () => {
  it("gives a figure a numbered caption", () => {
    const html = figure("<svg></svg>", 2, "Three eighths.");
    expect(html).toBe(
      '<figure class="pp pp-fig"><svg></svg><figcaption class="pp-fig__cap"><b>Figure 2</b> Three eighths.</figcaption></figure>',
    );
  });

  it("gives a table a numbered caption, a head and a body", () => {
    const html = table(
      1,
      "Three piles.",
      ["Pile", "Meaning"],
      [["Supports", "more likely"]],
    );
    expect(html).toContain("<b>Table 1</b> Three piles.");
    expect(html).toContain(
      '<th scope="col">Pile</th><th scope="col">Meaning</th>',
    );
    expect(html.match(/<td>/g)).toHaveLength(2);
    expect(html).toContain('<div class="pp pp-table">');
  });

  it("refuses a ragged row and names the table", () => {
    expect(() =>
      table(1, "Three piles.", ["Pile", "Meaning"], [["Supports"]]),
    ).toThrow(MarkupError);
    expect(() =>
      table(1, "Three piles.", ["Pile", "Meaning"], [["Supports"]]),
    ).toThrow(/Table 1.*2 cells/);
    expect(() => table(2, "x", ["a"], [["1"], ["1", "2"]])).toThrow(/Table 2/);
  });

  it("makes a table with no rows", () => {
    expect(table(1, "Empty.", ["A"], [])).toContain("<tbody></tbody>");
  });
});

describe("hl, steps, cols and code", () => {
  it("marks a key term", () => {
    expect(hl("claim")).toBe('<span class="pp-hl">claim</span>');
  });

  it("numbers steps in the order given", () => {
    expect(steps(["Read it.", "Draw it."])).toBe(
      "<ol><li>Read it.</li><li>Draw it.</li></ol>",
    );
    expect(steps([])).toBe("<ol></ol>");
  });

  it("sets two columns, and can make the left one narrow", () => {
    expect(cols("a", "b")).toBe(
      '<div class="cols"><div>a</div><div>b</div></div>',
    );
    expect(cols("a", "b", { narrow: true })).toBe(
      '<div class="cols cols--narrow"><div>a</div><div>b</div></div>',
    );
    expect(cols("a", "b", { narrow: false })).toBe(cols("a", "b"));
  });

  it("escapes code into a pre", () => {
    const html = code(
      "if (a < b && c > \"d\") { x = 'y'; } // <script>alert(1)</script>",
    );
    expect(html.startsWith("<pre><code>")).toBe(true);
    expect(html.endsWith("</code></pre>")).toBe(true);
    expect(html).not.toContain("<script>");
    expect(html).toContain("a &lt; b &amp;&amp; c &gt; &quot;d&quot;");
    expect(html).toContain("&#39;y&#39;");
  });

  it("keeps the lines and the indent of code", () => {
    expect(code("a\n  b")).toBe("<pre><code>a\n  b</code></pre>");
  });

  it("does not escape the markup of the other helpers: that markup is the author's", () => {
    expect(env("note", "<b>bold</b> and <em>em</em>")).toContain("<b>bold</b>");
    expect(slide("A <i>head</i>", "<p>x</p>", "Say.").heading).toBe(
      "A <i>head</i>",
    );
    expect(hl("<b>x</b>")).toBe('<span class="pp-hl"><b>x</b></span>');
  });
});

describe("visibleText", () => {
  it("leaves out tags and drawings", () => {
    expect(
      visibleText("<p>Half <em>of</em> it.</p><svg><text>1/2</text></svg>"),
    ).toBe("Half of it.");
  });

  it("leaves out a drawing that has attributes and runs over lines", () => {
    const html =
      '<p>Before</p><svg viewBox="0 0 1 1"\n width="3">\n<text>no</text>\n</svg><p>After</p>';
    expect(visibleText(html)).toBe("Before After");
  });

  it("leaves out each of two drawings and keeps the words between", () => {
    expect(visibleText("a<svg>1</svg>b<svg>2</svg>c")).toBe("a b c");
  });

  it("collapses runs of space and new lines, and trims", () => {
    expect(visibleText("  <p>one   two\n\n three</p>  ")).toBe("one two three");
  });

  it("decodes entities, named and numbered", () => {
    expect(
      visibleText(
        "a &amp; b &lt;c&gt; &quot;d&quot; &#39;e&#39; &#x41; &#65; &nbsp;f",
      ),
    ).toBe("a & b <c> \"d\" 'e' A A f");
  });

  it("keeps an entity that it does not know", () => {
    expect(visibleText("&notanentity;")).toBe("&notanentity;");
  });

  it("is empty for markup with no words", () => {
    expect(visibleText("<svg></svg><div></div>")).toBe("");
    expect(visibleText("")).toBe("");
  });

  it("counts the words of a slide the way the limit does", () => {
    const words = visibleText(table(1, "Two rows.", ["A", "B"], [["x", "y"]]));
    expect(words.split(" ")).toEqual([
      "Table",
      "1",
      "Two",
      "rows.",
      "A",
      "B",
      "x",
      "y",
    ]);
  });
});
