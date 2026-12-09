import { describe, expect, it } from "vitest";
import { deckManifest } from "../testing/fixtures";
import { itemTag, linkOf } from "./item-link";
import type { CatalogItem } from "./types";

const item = (over: Partial<CatalogItem> = {}): CatalogItem => ({
  manifest: deckManifest({ id: "obs-1" }),
  publishedAt: "2026-12-01T00:00:00.000Z",
  done: false,
  resetAt: null,
  halfFinished: false,
  ...over,
});

describe("linkOf", () => {
  it("starts a new session of an item that is not half-finished, a done one too", () => {
    for (const done of [false, true]) {
      expect(linkOf(item({ done }))).toMatchObject({
        action: "Start",
        href: "#/start/obs-1",
      });
    }
  });

  it("resumes the session of the half-finished item, which a new start would replace", () => {
    for (const done of [false, true]) {
      expect(linkOf(item({ done, halfFinished: true }))).toMatchObject({
        action: "Resume",
        href: "#/session",
      });
    }
  });
});

describe("itemTag", () => {
  it("tags an item new, done or in progress", () => {
    expect(itemTag(item())).toBe("new");
    expect(itemTag(item({ done: true }))).toBe("done");
    expect(itemTag(item({ halfFinished: true }))).toBe("in progress");
  });

  it("tags a done item that is being studied again in progress", () => {
    expect(itemTag(item({ done: true, halfFinished: true }))).toBe(
      "in progress",
    );
  });
});
