import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { ITEM_MAX_BYTES, manifestSchema } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { SESSIONS } from "../src/sessions";

const CONTENT = join(import.meta.dirname, "..");

/** The five ids of the outline, in order. */
const OUTLINE = [
  "java-ll-1-object-pool",
  "java-ll-2-flyweight-codec",
  "java-ll-3-ring-buffer",
  "java-ll-4-jit-dispatch",
  "java-ll-5-event-sourcing",
];

describe("the sessions", () => {
  it("are the five of the outline, in order", () => {
    expect(SESSIONS.map((s) => s.source.id)).toEqual(OUTLINE);
  });
});

/**
 * The built folders are made by `npm run build-item` with the edge-tts engine, which needs
 * the network. A folder that is not built yet is skipped by name, so that a clone without
 * the audio still tests; once it is built, every check below applies, and a folder that
 * no longer matches its source fails as stale.
 */
describe.each(SESSIONS.map((s) => [s.source.id, s.source] as const))(
  "the built folder of %s",
  (id, source) => {
    const folder = join(CONTENT, id);
    const built = existsSync(join(folder, "manifest.json"));
    const run = built ? it : it.skip;

    const manifest = async () =>
      manifestSchema.parse(
        JSON.parse(await readFile(join(folder, "manifest.json"), "utf8")),
      );

    run(
      "has a manifest that matches its source, so it is not stale",
      async () => {
        const m = await manifest();
        const questions = source.slides.flatMap((slide) =>
          slide.kind === "question" ? [slide.question] : [],
        );
        expect(m.id).toBe(source.id);
        expect(m.version).toBe(source.version);
        expect(m.questions?.map((q) => q.id)).toEqual(
          questions.map((q) => q.id),
        );
        expect(m.questions?.map((q) => q.prompt)).toEqual(
          questions.map((q) => q.stem),
        );
      },
    );

    run("has at least 4 questions, each with a key and a why", async () => {
      const m = await manifest();
      expect(m.questions?.length ?? 0).toBeGreaterThanOrEqual(4);
      for (const q of m.questions ?? []) {
        expect(q.answer, q.id).toBeLessThan(q.options.length);
        expect(q.why.trim().length, q.id).toBeGreaterThan(0);
      }
    });

    run("gives 8 to 12 minutes", async () => {
      const m = await manifest();
      expect(m.minutes).toBeGreaterThanOrEqual(8);
      expect(m.minutes).toBeLessThanOrEqual(12);
    });

    run(
      "has an entry under ITEM_MAX_BYTES with narration by edge-tts",
      async () => {
        const m = await manifest();
        const entry = join(folder, "entry" in m ? m.entry : "index.html");
        expect((await stat(entry)).size).toBeLessThan(ITEM_MAX_BYTES);
        const html = await readFile(entry, "utf8");
        expect(html).toContain(
          '"narration":{"engine":"edge-tts","voice":"en-GB-RyanNeural"}',
        );
        expect(html.match(/data:audio\/mpeg;base64,/g)?.length ?? 0).toBe(
          source.slides.length,
        );
      },
    );
  },
);
