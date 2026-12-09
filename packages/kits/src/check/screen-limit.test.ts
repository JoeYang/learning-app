import { LIMITS, SCREENS } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { SCREEN_MINUTES } from "./screen-limit";

describe("SCREEN_MINUTES", () => {
  it("is 10 minutes for a phone topic and 45 for a desktop topic", () => {
    expect(SCREEN_MINUTES).toEqual({ phone: 10, desktop: 45 });
  });

  it("has a limit for every screen of the schema, and for nothing else", () => {
    expect(Object.keys(SCREEN_MINUTES).sort()).toEqual([...SCREENS].sort());
  });

  it("keeps each limit inside what a manifest allows, so that a limit can be met", () => {
    for (const minutes of Object.values(SCREEN_MINUTES)) {
      expect(minutes).toBeGreaterThanOrEqual(LIMITS.minutesMin);
      expect(minutes).toBeLessThanOrEqual(LIMITS.minutesMax);
    }
  });

  it("is longer for a desktop topic than for a phone topic", () => {
    expect(SCREEN_MINUTES.desktop).toBeGreaterThan(SCREEN_MINUTES.phone);
  });
});
