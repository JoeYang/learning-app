import { describe, expect, it } from "vitest";
import { scanHtml } from "../check/html-scan";
import { BuildError } from "../errors";
import { clipsFor, smallDeck } from "../testing/deck";
import { slide, titleSlide } from "./markup";
import { renderDeck } from "./render";

const deck = smallDeck();
const clips = clipsFor(deck);
const { html } = renderDeck(deck, clips);

describe("renderDeck: what it refuses", () => {
  it("refuses a deck with problems, and answers them all", () => {
    const bad = smallDeck({
      slides: [titleSlide("x", ""), slide("A", "<p>x</p>", "50%")],
    });
    let error: unknown;
    try {
      renderDeck(bad, clipsFor(bad));
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(BuildError);
    expect((error as BuildError).problems.map((p) => p.where)).toEqual([
      "slide 1",
      "slide 2",
    ]);
  });

  it.each([-1, 1, 5])(
    "refuses %s clips too many or too few, and says how many",
    (delta) => {
      const wrong =
        delta < 0
          ? clips.slice(0, deck.slides.length + delta)
          : [...clips, ...clips.slice(0, delta)];
      const run = () => renderDeck(deck, wrong);
      expect(run).toThrow(BuildError);
      expect(run).toThrow(/7 slides, but \d+ clips/);
    },
  );

  it("refuses a deck whose narration would last more than an hour", () => {
    const long = clipsFor(deck).map((clip) => ({ ...clip, seconds: 600 }));
    let error: unknown;
    try {
      renderDeck(deck, long);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(BuildError);
    const problems = (error as BuildError).problems;
    expect(problems).toHaveLength(1);
    expect(problems[0]?.where).toBe("deck");
    expect(problems[0]?.message).toMatch(/70\.0 minutes.*at most 60/);
  });
});

describe("renderDeck: the page is one file with no address", () => {
  it("has no outside URL and no link to another file", () => {
    expect(scanHtml(html, "index.html")).toEqual([]);
  });

  it("holds Preprint's five font faces as data: URIs", () => {
    expect(html.match(/@font-face/g)).toHaveLength(5);
    expect(html.match(/src: url\(data:font\/woff2;base64,/g)).toHaveLength(5);
    for (const face of ["Latin Modern Roman", "Latin Modern Sans"]) {
      expect(html).toContain(`font-family: "${face}"`);
    }
  });

  it("has both themes: paper by default, and night", () => {
    expect(html).toContain('<html lang="en" data-theme="paper">');
    expect(html).toContain(':root[data-theme="night"]');
    expect(html).toContain("--paper: #fdfdfb");
    expect(html).toContain("--paper: #161616");
  });

  it("holds the deck's own style and script, and the bridge client before the script", () => {
    expect(html).toContain(".stage {");
    const bridge = html.indexOf("window.study = Object.freeze");
    const script = html.indexOf('document.getElementById("deck-data")');
    expect(bridge).toBeGreaterThan(0);
    expect(script).toBeGreaterThan(bridge);
  });

  it("is a page for a phone", () => {
    expect(html).toContain('<meta name="viewport" content="width=device-width');
    expect(html).toContain("<title>A small deck</title>");
  });

  it("escapes the title and the track, which are plain text", () => {
    const odd = smallDeck({ title: 'A <b>&"deck"', track: "<i>x</i>" });
    const page = renderDeck(odd, clipsFor(odd)).html;
    expect(page).toContain("<title>A &lt;b&gt;&amp;&quot;deck&quot;</title>");
    expect(page).not.toContain("<i>x</i>");
  });
});
