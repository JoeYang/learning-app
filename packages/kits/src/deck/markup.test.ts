import { describe, expect, it } from "vitest";
import { MarkupError, questionSlide, slide, titleSlide } from "./markup";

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
