import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type {
  CheckQuestionSource,
  DeckSource,
  QuestionSource,
} from "@joes-learning-app/kits";
import {
  SCREEN_MINUTES,
  validateDeck,
  visibleText,
} from "@joes-learning-app/kits";
import {
  ITEM_MAX_BYTES,
  manifestSchema,
  topicSchema,
  type Screen,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { ENGINE, STEP_MARK, STEPS, VOICE } from "../src/course/steps";

const CONTENT = join(import.meta.dirname, "..");

/** Every part asks exactly this many questions, after its teaching. */
const QUESTIONS = 5;

/** A course: a topic of narrated decks that all have the same shape. */
export interface Course {
  /** The id of its topic: the file `content/topics/<topic>.json`. */
  readonly topic: string;
  /** The screen of its topic, which also sets how long a session may be: the phone if left out. */
  readonly screen?: Screen;
  /** The track that every part names. */
  readonly track: string;
  /** What the id of a part looks like. */
  readonly id: RegExp;
  /** The parts that are written so far, in the order of the topic. */
  readonly parts: readonly DeckSource[];
  /** Items of the topic that are not parts, such as a lab: each comes right after the part it names. */
  readonly extras?: readonly { readonly id: string; readonly after: string }[];
}

/** The step of a teaching slide, from its heading: "Rules · The ladder" is 1. */
function stepOf(heading: string): number {
  return STEPS.findIndex((step) => heading.startsWith(`${step}${STEP_MARK}`));
}

/**
 * The questions that the manifest of a built deck holds, in its order: the questions of the
 * slides, then the check questions that no slide shows. A built folder is stale when its
 * manifest has others.
 */
export function manifestQuestionsOf(
  source: DeckSource,
): (QuestionSource | CheckQuestionSource)[] {
  const asked = source.slides.flatMap((s) =>
    s.kind === "question" ? [s.question] : [],
  );
  return [...asked, ...(source.check ?? [])];
}

/** The screen of a course, and the most minutes of one session of it. */
export function limitsOf({ screen = "phone" }: Pick<Course, "screen">): {
  screen: Screen;
  minutes: number;
} {
  return { screen, minutes: SCREEN_MINUTES[screen] };
}

/** The tests of the shape of a course (docs/content.md, "Courses"). */
export function describeCourse(course: Course): void {
  const parts = course.parts.map((p) => [p.id, p] as const);
  const limits = limitsOf(course);

  describe("the topic of the course", () => {
    it(`lists the written parts and its extras, in order, as a ${limits.screen} topic`, async () => {
      const topic = topicSchema.parse(
        JSON.parse(
          await readFile(
            join(CONTENT, "topics", `${course.topic}.json`),
            "utf8",
          ),
        ),
      );
      expect(topic.screen).toBe(limits.screen);
      const extras = course.extras ?? [];
      expect(extras.map((e) => e.after)).toEqual(
        extras.map((e) => course.parts.find((p) => p.id === e.after)?.id),
      );
      expect(topic.phases.flatMap((p) => p.items)).toEqual(
        course.parts.flatMap((p) => [
          p.id,
          ...extras.filter((e) => e.after === p.id).map((e) => e.id),
        ]),
      );
    });
  });

  describe.each(parts)("%s", (_id, source) => {
    const slides = source.slides;
    const lastTeaching = slides.findLastIndex((s) => s.kind === "content");

    it("is sound, as the build checks it", () => {
      expect(validateDeck(source)).toEqual([]);
    });

    it("has the id, track and voice of the course", () => {
      expect(source.id).toMatch(course.id);
      expect(source.track).toBe(course.track);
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
   * network. A part that is not built yet is skipped by name; once built, a folder that no
   * longer matches its source fails as stale.
   */
  describe.each(parts)("the built folder of %s", (id, source: DeckSource) => {
    const folder = join(CONTENT, id);
    const run = existsSync(join(folder, "manifest.json")) ? it : it.skip;
    const manifest = async () =>
      manifestSchema.parse(
        JSON.parse(await readFile(join(folder, "manifest.json"), "utf8")),
      );

    run("matches its source, so it is not stale", async () => {
      const m = await manifest();
      const asked = manifestQuestionsOf(source);
      expect(m.id).toBe(source.id);
      expect(m.version).toBe(source.version);
      expect(m.questions?.map((q) => q.id)).toEqual(asked.map((q) => q.id));
      expect(m.questions?.map((q) => q.prompt)).toEqual(
        asked.map((q) => visibleText(q.stem)),
      );
    });

    run(
      "is narrated on every slide that has a say, and not too large",
      async () => {
        const m = await manifest();
        const entry = join(folder, "entry" in m ? m.entry : "index.html");
        expect((await stat(entry)).size).toBeLessThan(ITEM_MAX_BYTES);
        const html = await readFile(entry, "utf8");
        expect(html).toContain(
          `"narration":{"engine":"${ENGINE}","voice":"${VOICE}"}`,
        );
        // A question slide is not spoken. One that still carries a say is from before question
        // slides went quiet, and its built folder still has a clip for it.
        expect(html.match(/data:audio\/mpeg;base64,/g)?.length ?? 0).toBe(
          source.slides.filter((s) => s.say !== undefined).length,
        );
      },
    );

    run(
      `links every question to its slide, and fits a ${limits.screen} topic`,
      async () => {
        const m = await manifest();
        for (const q of m.questions ?? []) {
          expect(q.slide, q.id).toBeGreaterThan(1);
        }
        expect(m.minutes).toBeLessThanOrEqual(limits.minutes);
      },
    );
  });
}
