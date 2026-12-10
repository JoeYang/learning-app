import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { DeckSource } from "@joes-learning-app/kits";
import { validateDeck } from "@joes-learning-app/kits";
import { manifestSchema, topicSchema } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import {
  ENGINE,
  STEP_MARK,
  STEPS,
  TRACK,
  VOICE,
} from "../src/agent-sdk/common";
import { PARTS } from "../src/agent-sdk/parts";

const CONTENT = join(import.meta.dirname, "..");

/** Every part asks exactly this many questions, after its teaching. */
const QUESTIONS = 5;

/** The step of a teaching slide, from its heading: "Rules · The ladder" is 1. */
function stepOf(heading: string): number {
  return STEPS.findIndex((step) => heading.startsWith(`${step}${STEP_MARK}`));
}

describe("the topic of the course", () => {
  it("lists the written parts, in order, as a phone topic", async () => {
    const topic = topicSchema.parse(
      JSON.parse(
        await readFile(join(CONTENT, "topics", "agent-sdk.json"), "utf8"),
      ),
    );
    expect(topic.screen).toBe("phone");
    expect(topic.phases.flatMap((p) => p.items)).toEqual(
      PARTS.map((p) => p.id),
    );
  });
});

describe.each(PARTS.map((p) => [p.id, p] as const))("%s", (_id, source) => {
  const slides = source.slides;
  const lastTeaching = slides.findLastIndex((s) => s.kind === "content");

  it("is sound, as the build checks it", () => {
    expect(validateDeck(source)).toEqual([]);
  });

  it("has the id, track and voice of the course", () => {
    expect(source.id).toMatch(/^agent-sdk-\d\d-[a-z0-9-]+$/);
    expect(source.track).toBe(TRACK);
    expect(source.engine).toBe(ENGINE);
    expect(source.voice).toBe(VOICE);
  });

  it("opens with its title slide, and asks nothing before it teaches", () => {
    expect(slides[0]?.kind).toBe("title");
    const firstQuestion = slides.findIndex((s) => s.kind === "question");
    expect(firstQuestion).toBeGreaterThan(lastTeaching);
  });

  it("teaches in the order principle, rules, cases, with each step present", () => {
    const steps = slides
      .slice(1, lastTeaching + 1)
      .map((s) => (s.kind === "content" ? stepOf(s.heading) : -1));
    expect(steps).not.toContain(-1);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(new Set(steps)).toEqual(new Set([0, 1, 2]));
  });

  it(`ends with exactly ${String(QUESTIONS)} questions, each naming the slide that teaches it`, () => {
    const after = slides.slice(lastTeaching + 1);
    expect(after.map((s) => s.kind)).toEqual(
      Array<string>(QUESTIONS).fill("question"),
    );
    for (const s of after) {
      if (s.kind !== "question") continue;
      expect(s.question.teaches, s.question.id).toBeDefined();
    }
  });
});

/**
 * The built folder is made by `npm run build-item` with the edge-tts engine, which needs the
 * network. A part that is not built yet is skipped by name; once built, a folder that no longer
 * matches its source fails as stale.
 */
describe.each(PARTS.map((p) => [p.id, p] as const))(
  "the built folder of %s",
  (id, source: DeckSource) => {
    const folder = join(CONTENT, id);
    const run = existsSync(join(folder, "manifest.json")) ? it : it.skip;
    const manifest = async () =>
      manifestSchema.parse(
        JSON.parse(await readFile(join(folder, "manifest.json"), "utf8")),
      );

    run("matches its source, so it is not stale", async () => {
      const m = await manifest();
      const asked = source.slides.flatMap((s) =>
        s.kind === "question" ? [s.question.id] : [],
      );
      expect(m.version).toBe(source.version);
      expect(m.questions?.map((q) => q.id)).toEqual(asked);
    });

    run(
      "links every question to its slide, and fits a phone topic",
      async () => {
        const m = await manifest();
        for (const q of m.questions ?? []) {
          expect(q.slide, q.id).toBeGreaterThan(1);
        }
        expect(m.minutes).toBeLessThanOrEqual(10);
      },
    );
  },
);
