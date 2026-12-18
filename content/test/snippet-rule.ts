import {
  listSnippets,
  visibleText,
  type DeckSource,
} from "@joes-learning-app/kits";
import { beforeAll, describe, expect, it } from "vitest";
import { JAVA_ROOT } from "../src/course/java";
import { javaFiles } from "./javac";

/** How much code a course lets a deck show. */
export interface SnippetLimits {
  /** The most lines of one block of code. */
  readonly maxLines: number;
  /** The most columns of one line of code. */
  readonly maxColumns: number;
  /** The most blocks of code in a whole deck; left out, any number. */
  readonly maxBlocks?: number;
}

/** Every `<pre><code>` block of some markup, unescaped. */
function codeBlocks(markup: string): string[] {
  return [...markup.matchAll(/<pre><code>([\s\S]*?)<\/code><\/pre>/g)].map(
    ([, escaped]) =>
      (escaped ?? "")
        .replaceAll("&lt;", "<")
        .replaceAll("&gt;", ">")
        .replaceAll("&quot;", '"')
        .replaceAll("&#39;", "'")
        .replaceAll("&amp;", "&"),
  );
}

/** The markup of a slide, apart from the question: its heading, body and figure. */
function bodyOf(deck: DeckSource, index: number): string {
  const slide = deck.slides[index];
  if (slide === undefined) return "";
  if (slide.kind === "title") return slide.abstract;
  if (slide.kind === "content") return `${slide.heading} ${slide.html}`;
  return `${slide.heading} ${slide.figure}`;
}

/**
 * What breaks the snippet rule in a deck, one line for each problem, and none when it holds.
 * The rule: a block of code on a slide is a region of the Java (one of `regions`), inside the
 * limits; there is no `<code>` outside a block; and the words of a slide, a stem, an option or
 * a `why` hold no Java punctuation. So a slide cannot show code that does not compile.
 */
export function snippetProblems(
  deck: DeckSource,
  regions: ReadonlySet<string>,
  limits: SnippetLimits,
): string[] {
  const problems: string[] = [];
  let blocks = 0;
  for (const [i, slide] of deck.slides.entries()) {
    const where = `${deck.id} slide ${String(i + 1)}`;
    const markup = bodyOf(deck, i);
    for (const block of codeBlocks(markup)) {
      blocks += 1;
      if (!regions.has(block)) {
        problems.push(`${where}: code that is no snippet`);
        continue;
      }
      const lines = block.split("\n");
      if (lines.length > limits.maxLines) {
        problems.push(
          `${where}: ${String(lines.length)} lines of code, over ${String(limits.maxLines)}`,
        );
      }
      for (const line of lines) {
        if (line.length > limits.maxColumns) {
          problems.push(
            `${where}: ${String(line.length)} columns, over ${String(limits.maxColumns)}: "${line}"`,
          );
        }
      }
    }
    // No inline Java: no <code> outside a block, and no Java punctuation in the words.
    const outside = markup.replace(/<pre><code>[\s\S]*?<\/code><\/pre>/g, " ");
    if (/<code[\s>]/.test(outside)) problems.push(`${where}: inline code`);
    const asked = slide.kind === "question" ? slide.question : undefined;
    const words = [
      visibleText(outside),
      ...(asked === undefined
        ? []
        : [asked.stem, ...asked.options, asked.why].map(visibleText)),
    ].join(" ");
    if (/[{}]|\);|=>|\w\(\)/.test(words)) {
      problems.push(`${where}: Java in the words`);
    }
  }
  // The check questions: no slide shows them, but the app does, so the same words rule holds.
  for (const [i, asked] of (deck.check ?? []).entries()) {
    const where = `${deck.id} check question ${String(i + 1)}`;
    const texts = [asked.stem, ...asked.options, asked.why];
    if (texts.some((text) => /<code[\s>]/.test(text))) {
      problems.push(`${where}: inline code`);
    }
    if (/[{}]|\);|=>|\w\(\)/.test(texts.map(visibleText).join(" "))) {
      problems.push(`${where}: Java in the words`);
    }
  }
  if (limits.maxBlocks !== undefined && blocks > limits.maxBlocks) {
    problems.push(
      `${deck.id}: ${String(blocks)} blocks of code, over ${String(limits.maxBlocks)}`,
    );
  }
  return problems;
}

/** Every region of every `.java` file under content/src/java: the only code a slide may show. */
async function allRegions(): Promise<Set<string>> {
  const out = new Set<string>();
  for (const file of await javaFiles(JAVA_ROOT)) {
    for (const region of listSnippets(file)) out.add(region.code);
  }
  return out;
}

/** The tests of the snippet rule for some decks (docs/content.md, "The snippet rule"). */
export function describeSnippets(
  decks: readonly DeckSource[],
  limits: SnippetLimits,
): void {
  describe("the snippet rule", () => {
    let regions: Set<string>;
    beforeAll(async () => {
      regions = await allRegions();
    });

    it.each(decks.map((deck) => [deck.id, deck] as const))(
      "%s shows code only as snippet() regions of the Java, inside the limits",
      (_id, deck) => {
        expect(snippetProblems(deck, regions, limits)).toEqual([]);
      },
    );
  });
}
