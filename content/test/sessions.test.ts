import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildItem,
  checkItem,
  listSnippets,
  validateDeck,
  visibleText,
  type DeckSource,
  type QuestionSlideSource,
} from "@joes-learning-app/kits";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { silentSpeaker } from "../../packages/kits/src/narration/silent";
import { JAVA_ROOT } from "../src/java-ll/common";
import { SESSIONS } from "../src/sessions";
import { compileTree, javaFiles, runMain, type Compiled } from "./javac";

/** The most lines and the most columns of code on one slide. */
const MAX_LINES = 16;
const MAX_COLUMNS = 60;

const questionSlides = (deck: DeckSource): QuestionSlideSource[] =>
  deck.slides.filter(
    (slide): slide is QuestionSlideSource => slide.kind === "question",
  );

/** The markup of a slide, apart from the question: its heading, body and figure. */
function bodyOf(deck: DeckSource, index: number): string {
  const slide = deck.slides[index];
  if (slide === undefined) return "";
  if (slide.kind === "title") return slide.abstract;
  if (slide.kind === "content") return `${slide.heading} ${slide.html}`;
  return `${slide.heading} ${slide.figure}`;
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

/** Every region of every `.java` file under content/src/java: the only code a slide may show. */
async function allSnippets(): Promise<Set<string>> {
  const out = new Set<string>();
  for (const file of await javaFiles(JAVA_ROOT)) {
    for (const region of listSnippets(file)) out.add(region.code);
  }
  return out;
}

let work: string;
let snippets: Set<string>;
beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), "content-sessions-"));
  snippets = await allSnippets();
});
afterAll(async () => {
  await rm(work, { recursive: true, force: true });
});

describe.each(SESSIONS.map((s) => [s.source.id, s.source] as const))(
  "session %s",
  (_id, deck) => {
    it("has no problem that validateDeck can find", () => {
      expect(validateDeck(deck)).toEqual([]);
    });

    it("is spoken by edge-tts, in en-GB-RyanNeural", () => {
      expect(deck.engine).toBe("edge-tts");
      expect(deck.voice).toBe("en-GB-RyanNeural");
    });

    it("has at least 4 question slides, each with a key and a why", () => {
      const asked = questionSlides(deck);
      expect(asked.length).toBeGreaterThanOrEqual(4);
      for (const { question } of asked) {
        expect(Number.isInteger(question.answer)).toBe(true);
        expect(question.answer).toBeGreaterThanOrEqual(0);
        expect(question.answer).toBeLessThan(question.options.length);
        expect(visibleText(question.why)).not.toBe("");
      }
    });

    it("shows code only as snippet() regions of the Java under content/src/java", () => {
      for (const [i, slide] of deck.slides.entries()) {
        const where = `${deck.id} slide ${String(i + 1)}`;
        const markup = bodyOf(deck, i);
        const asked = slide.kind === "question" ? slide.question : undefined;
        for (const block of codeBlocks(markup)) {
          expect(snippets.has(block), `${where}: code that is no snippet`).toBe(
            true,
          );
          const lines = block.split("\n");
          expect(lines.length, `${where}: lines of code`).toBeLessThanOrEqual(
            MAX_LINES,
          );
          for (const line of lines) {
            expect(line.length, `${where}: "${line}"`).toBeLessThanOrEqual(
              MAX_COLUMNS,
            );
          }
        }
        // No inline Java: no <code> outside a block, and no Java punctuation in the words.
        const outside = markup.replace(
          /<pre><code>[\s\S]*?<\/code><\/pre>/g,
          " ",
        );
        expect(outside, `${where}: inline code`).not.toMatch(/<code[\s>]/);
        const words = [
          visibleText(outside),
          ...(asked === undefined
            ? []
            : [asked.stem, ...asked.options, asked.why].map(visibleText)),
        ].join(" ");
        expect(words, `${where}: Java in the words`).not.toMatch(
          /[{}]|\);|=>|\w\(\)/,
        );
      }
    });

    it("builds with silent clips into a temp folder, and passes checkItem", async () => {
      const out = join(work, deck.id);
      const result = await buildItem(deck, {
        outDir: out,
        speaker: silentSpeaker,
        cacheDir: join(work, "cache"),
        silent: true,
      });
      expect(result.count).toBe(deck.slides.length);
      const checked = await checkItem(out);
      expect(checked.problems).toEqual([]);
      expect(checked.ok).toBe(true);
      const manifest = JSON.parse(
        await readFile(join(out, "manifest.json"), "utf8"),
      ) as { questions: unknown[] };
      expect(manifest.questions.length).toBe(questionSlides(deck).length);
    });
  },
);

describe("the Java of the sessions", () => {
  let compiled: Compiled;
  beforeAll(async () => {
    compiled = await compileTree(JAVA_ROOT);
  });
  afterAll(async () => {
    await compiled.dispose();
  });

  it("compiles with javac --release 21 -Xlint:all -Werror", () => {
    expect(compiled.files.length).toBeGreaterThan(0);
  });

  it.each(SESSIONS.map((s) => [s.check] as const))(
    "%s runs and passes",
    async (check) => {
      const ran = await runMain(compiled.classes, check);
      expect(ran.stdout).toMatch(/: ok/);
    },
  );
});
