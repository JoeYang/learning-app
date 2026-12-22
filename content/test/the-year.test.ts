import { describe, expect, it } from "vitest";
import { cafeCase, firstStep } from "../src/financial-analysts/the-case";
import {
  KIM,
  LEE,
  SIX_MONTHS_ON,
  STOP_BELOW,
  goesOn,
  scorecard,
} from "../src/financial-analysts/the-year";

describe("two analysts' years", () => {
  it("has four quarters of forecast errors each", () => {
    expect(KIM.errors).toHaveLength(4);
    expect(LEE.errors).toHaveLength(4);
  });

  it("makes Kim more accurate than Lee, and neither biased", () => {
    const kim = scorecard(KIM);
    const lee = scorecard(LEE);
    expect(kim.size).toBe(1);
    expect(lee.size).toBe(1.5);
    expect(kim.bias).toBe(0);
    expect(lee.bias).toBe(0);
    expect(kim.size).toBeLessThan(lee.size);
  });

  it("sends every pack but is asked into no decision, where Lee is asked into six", () => {
    expect(scorecard(KIM)).toMatchObject({
      onTime: 12,
      asked: 0,
      changed: 0,
    });
    expect(scorecard(LEE)).toMatchObject({
      onTime: 11,
      asked: 6,
      changed: 2,
    });
  });

  it("refuses a year whose counts cannot be true", () => {
    expect(() => scorecard({ ...KIM, onTime: 13 })).toThrow(RangeError);
    expect(() => scorecard({ ...KIM, asked: -1 })).toThrow(RangeError);
    expect(() => scorecard({ ...LEE, changed: 7 })).toThrow(RangeError);
    expect(() => scorecard({ ...KIM, onTime: 2.5 })).toThrow(RangeError);
    expect(() => scorecard({ ...KIM, errors: [] })).toThrow(RangeError);
  });
});

describe("six months after the first step", () => {
  it("finds the first 15 cafés at 440 orders a day, above the stop line of 430", () => {
    expect(firstStep.cafes).toBe(15);
    expect(STOP_BELOW).toBe(430);
    expect(SIX_MONTHS_ON).toBe(440);
    expect(goesOn(SIX_MONTHS_ON)).toBe(true);
  });

  it("stops below 430, and goes on at 430 or more", () => {
    expect(goesOn(429)).toBe(false);
    expect(goesOn(430)).toBe(true);
  });

  it("puts a café at 440 between the average café and one at a site with no rival", () => {
    const at = cafeCase(SIX_MONTHS_ON).npv;
    expect(at).toBeGreaterThan(cafeCase(430).npv);
    expect(at).toBeLessThan(cafeCase(445).npv);
  });

  it("refuses orders that are not a number of zero or more", () => {
    expect(() => goesOn(Number.NaN)).toThrow(RangeError);
    expect(() => goesOn(-5)).toThrow(RangeError);
  });
});
