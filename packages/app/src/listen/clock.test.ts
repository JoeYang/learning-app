import { describe, expect, it } from "vitest";
import { clock } from "./clock";

describe("clock", () => {
  it.each([
    [0, "0:00"],
    [0.9, "0:00"],
    [9, "0:09"],
    [59.99, "0:59"],
    [60, "1:00"],
    [93.5, "1:33"],
    [3600, "60:00"],
  ])("shows %j seconds as %s", (seconds, text) => {
    expect(clock(seconds)).toBe(text);
  });

  it.each([-5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "shows %j as 0:00",
    (seconds) => {
      expect(clock(seconds)).toBe("0:00");
    },
  );
});
