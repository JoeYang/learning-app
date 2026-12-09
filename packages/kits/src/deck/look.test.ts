import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { scanHtml } from "../check/html-scan";
import { checkItem } from "../check/check-item";
import { BuildError } from "../errors";
import { clipsFor, smallDeck } from "../testing/deck";
import type { DeckLook } from "../types";
import { renderDeck } from "./render";

const read = (name: string) =>
  readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

const deck = smallDeck();
const clips = clipsFor(deck);
const LOOKS: DeckLook[] = ["phone", "desktop"];

/** The text of the one style element of a page. */
function styleOf(html: string): string {
  return /<style>\n([\s\S]*?)<\/style>/.exec(html)?.[1] ?? "";
}

/** The slides of a page: everything that the look must not touch. */
function slidesOf(html: string): string {
  return /<main[\s\S]*<\/main>/.exec(html)?.[0] ?? "";
}

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((f) => rm(f, { recursive: true, force: true })),
  );
});

describe("renderDeck, a deck with no look", () => {
  const plain = renderDeck(deck, clips);

  it("has no look on its page, and no rule of a look in its style", () => {
    expect(plain.html).not.toContain("data-look");
    expect(styleOf(plain.html)).not.toContain("look");
  });

  it("holds Preprint and deck.css in its style, and nothing after them", () => {
    expect(styleOf(plain.html).endsWith(read("deck.css"))).toBe(true);
  });

  it("is the same page when the look is left out and when it is undefined", () => {
    expect(renderDeck(deck, clips, "silent", undefined).html).toBe(plain.html);
  });
});

describe.each(LOOKS)("renderDeck, the %s look", (look) => {
  const plain = renderDeck(deck, clips);
  const built = renderDeck(deck, clips, "silent", look);
  const other = LOOKS.find((l) => l !== look) ?? look;

  it("names the look on the page", () => {
    expect(built.html).toContain(
      `<html lang="en" data-theme="paper" data-look="${look}">`,
    );
  });

  it("adds the rules of its look after deck.css, and not those of the other look", () => {
    const style = styleOf(built.html);
    expect(
      style.endsWith(`${read("deck.css")}${read(`look-${look}.css`)}`),
    ).toBe(true);
    expect(style).not.toContain(read(`look-${other}.css`));
  });

  it("changes nothing but the page: the slides, the manifest and the narration are the same", () => {
    expect(slidesOf(built.html)).toBe(slidesOf(plain.html));
    expect(built.manifest).toEqual(plain.manifest);
    const data = (html: string) =>
      /<script type="application\/json" id="deck-data">.*?<\/script>/s.exec(
        html,
      )?.[0];
    expect(data(built.html)).toBe(data(plain.html));
  });

  it("has no outside address", () => {
    expect(scanHtml(built.html, "index.html")).toEqual([]);
  });

  it("passes the checker, in a browser", async () => {
    const root = await mkdtemp(join(tmpdir(), "deck-look-"));
    roots.push(root);
    const folder = join(root, "deck");
    await mkdir(folder);
    await writeFile(
      join(folder, "manifest.json"),
      JSON.stringify(built.manifest),
    );
    await writeFile(join(folder, "index.html"), built.html);
    expect(await checkItem(folder)).toEqual({ ok: true, problems: [] });
  }, 60_000);

  it("keeps the query of the upright phone: its page rules stand aside for it", () => {
    const query = /var UPRIGHT = "([^"]+)"/.exec(read("deck.js"))?.[1];
    expect(query).toBe("(max-width: 600px) and (orientation: portrait)");
    expect(read("deck.css")).toContain(`@media ${query ?? ""} {`);
    expect(read(`look-${look}.css`)).toContain(
      `@media not all and ${query ?? ""} {`,
    );
  });
});

describe("renderDeck, a look that is not one", () => {
  it.each(["tablet", "Phone", "DESKTOP", "", " phone", "../deck", "phone\n"])(
    "refuses %j, and names the two looks",
    (look) => {
      let error: unknown;
      try {
        renderDeck(deck, clips, "silent", look as DeckLook);
      } catch (e) {
        error = e;
      }
      expect(error).toBeInstanceOf(BuildError);
      const [problem, ...rest] = (error as BuildError).problems;
      expect(rest).toEqual([]);
      expect(problem?.where).toBe("deck");
      expect(problem?.message).toContain(
        `the look ${JSON.stringify(look)} is not one of phone, desktop`,
      );
    },
  );

  it.each([null, 7, {}, ["phone"], true].map((look) => ({ look })))(
    "refuses $look, which is not text",
    ({ look }) => {
      const run = () =>
        renderDeck(deck, clips, "silent", look as unknown as DeckLook);
      expect(run).toThrow(BuildError);
      expect(run).toThrow(/is not one of phone, desktop/);
    },
  );

  it("lists the problems of the deck, and not the look, when both are wrong", () => {
    const bad = smallDeck({ title: "" });
    let error: unknown;
    try {
      renderDeck(bad, clipsFor(bad), "silent", "../x" as DeckLook);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(BuildError);
    expect(
      (error as BuildError).problems.every((p) => !p.message.includes("look")),
    ).toBe(true);
  });
});

describe("the style of a look", () => {
  it.each(LOOKS)(
    "%s: has no import and no address, and no colour of its own",
    (look) => {
      const css = read(`look-${look}.css`);
      expect(css).not.toMatch(/@import|url\(|https?:|\/\/[a-z]/i);
      expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
      expect(css.toLowerCase()).not.toContain("</style");
    },
  );
});
