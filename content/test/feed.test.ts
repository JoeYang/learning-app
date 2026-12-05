import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { feedSchema } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { SESSIONS } from "../src/sessions";

const FEED = join(import.meta.dirname, "..", "src", "java-ll.feed.json");

const questionIds = (index: number): string[] =>
  SESSIONS[index]?.source.slides.flatMap((slide) =>
    slide.kind === "question" ? [slide.question.id] : [],
  ) ?? [];

describe("java-ll.feed.json", () => {
  it("is a feed that the schema accepts, with one entry for each session in order", async () => {
    const feed = feedSchema.parse(JSON.parse(await readFile(FEED, "utf8")));
    expect(feed.lastFetchedAt).toBeNull();
    expect(feed.entries.map((e) => e.item)).toEqual(
      SESSIONS.map((s) => s.source.id),
    );
    expect(feed.entries.map((e) => e.rank)).toEqual([1, 2, 3, 4, 5]);
  });

  it("opens session 1 with no warm-up, and sessions 2 to 5 with 2 or 3", async () => {
    const feed = feedSchema.parse(JSON.parse(await readFile(FEED, "utf8")));
    expect(feed.entries[0]?.warmup).toEqual([]);
    for (const entry of feed.entries.slice(1)) {
      expect(entry.warmup.length, entry.item).toBeGreaterThanOrEqual(2);
      expect(entry.warmup.length, entry.item).toBeLessThanOrEqual(3);
    }
  });

  it("draws every warm-up from a question of an earlier session", async () => {
    const feed = feedSchema.parse(JSON.parse(await readFile(FEED, "utf8")));
    feed.entries.forEach((entry, index) => {
      const earlier = SESSIONS.slice(0, index).map((s) => s.source.id);
      for (const { item, q } of entry.warmup) {
        expect(earlier, `${entry.item} warm-up ${q}`).toContain(item);
        const at = SESSIONS.findIndex((s) => s.source.id === item);
        expect(questionIds(at), `${item} has ${q}`).toContain(q);
      }
    });
  });
});
