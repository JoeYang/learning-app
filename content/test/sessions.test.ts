import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildItem,
  checkItem,
  validateDeck,
  visibleText,
  type DeckSource,
  type QuestionSlideSource,
} from "@joes-learning-app/kits";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { silentSpeaker } from "../../packages/kits/src/narration/silent";
import { SESSIONS } from "../src/sessions";
import { describeSnippets } from "./snippet-rule";

const questionSlides = (deck: DeckSource): QuestionSlideSource[] =>
  deck.slides.filter(
    (slide): slide is QuestionSlideSource => slide.kind === "question",
  );

let work: string;
beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), "content-sessions-"));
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

/** The example decks were written for a wider slide: 16 lines of 60 columns, and any number of blocks. */
describeSnippets(
  SESSIONS.map((s) => s.source),
  { maxLines: 16, maxColumns: 60 },
);
