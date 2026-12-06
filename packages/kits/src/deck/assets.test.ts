import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { describe, expect, it } from "vitest";
import { scanHtml } from "../check/html-scan";

const read = (name: string) =>
  readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

describe("deck.js", () => {
  const js = read("deck.js");

  it("is a script that a browser can compile", () => {
    expect(() => new Script(js, { filename: "deck.js" })).not.toThrow();
  });

  it("calls the three calls of the bridge and takes the app's start, and no others", () => {
    expect(js).toContain("study.progress(");
    expect(js).toContain("study.answer(");
    expect(js).toContain("study.done(");
    expect(js).toContain("study.onStart(");
    expect([...new Set(js.match(/study\.(\w+)\(/g))].sort()).toEqual(
      [
        "study.answer(",
        "study.done(",
        "study.onStart(",
        "study.progress(",
      ].sort(),
    );
  });

  it("reaches no address, and keeps storage inside a try", () => {
    expect(scanHtml(`<script>${js}</script>`, "deck.js")).toEqual([]);
    expect(js).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|import\()\b/);
    const calls = js.match(/localStorage\.\w+\(/g) ?? [];
    const tries = js.match(/try \{\s*(?:return )?localStorage/g) ?? [];
    expect(calls.length).toBeGreaterThan(0);
    expect(tries).toHaveLength(calls.length);
  });

  it("does not close its own script element", () => {
    expect(js.toLowerCase()).not.toContain("</script");
  });
});

describe("deck.css", () => {
  const css = read("deck.css");

  it("has no import and no address, so that the deck stays one file", () => {
    expect(css).not.toMatch(/@import|url\(|https?:|\/\/[a-z]/i);
  });

  it("takes its colours from the Preprint tokens, not from its own values", () => {
    const colours = css.match(/#[0-9a-f]{3,8}\b/gi) ?? [];
    // the only plain colour is the white of a printed page
    expect(colours.every((c) => c.toLowerCase() === "#fff")).toBe(true);
  });

  it("can be read as the text of a style element", () => {
    expect(css.toLowerCase()).not.toContain("</style");
  });
});
