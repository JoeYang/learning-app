import { describe, expect, it } from "vitest";
import { MANDATE } from "../src/buy-side-desk/book";
import {
  overLimits,
  verdict,
  type After,
} from "../src/buy-side-desk/lab-tables";

const { capital } = MANDATE;

/** An order that is well inside every limit, to move one value of. */
const INSIDE: After = { position: 100_000, gross: 1.5, betaNet: 0, days: 0.5 };
const LONG_MAX = MANDATE.longMax * capital;
const SHORT_MAX = MANDATE.shortMax * capital;

describe("pass or block", () => {
  it.each<[string, Partial<After>, string]>([
    ["a long under", { position: LONG_MAX - 1 }, "Pass"],
    ["a long at", { position: LONG_MAX }, "Pass"],
    ["a long over", { position: LONG_MAX + 1 }, "Block: position"],
    ["a short under", { position: -(SHORT_MAX - 1) }, "Pass"],
    ["a short at", { position: -SHORT_MAX }, "Pass"],
    ["a short over", { position: -(SHORT_MAX + 1) }, "Block: position"],
    ["gross under", { gross: MANDATE.grossMax - 0.001 }, "Pass"],
    ["gross at", { gross: MANDATE.grossMax }, "Pass"],
    ["gross over", { gross: MANDATE.grossMax + 0.001 }, "Block: gross"],
    ["net long under", { betaNet: MANDATE.netMax - 0.001 }, "Pass"],
    ["net long at", { betaNet: 0.07 + 0.03 }, "Pass"],
    ["net long over", { betaNet: MANDATE.netMax + 0.001 }, "Block: net"],
    ["net short under", { betaNet: -MANDATE.netMax + 0.001 }, "Pass"],
    ["net short at", { betaNet: -0.07 - 0.03 }, "Pass"],
    ["net short over", { betaNet: -MANDATE.netMax - 0.001 }, "Block: net"],
    ["days under", { days: MANDATE.sellDays - 0.01 }, "Pass"],
    ["days at", { days: MANDATE.sellDays }, "Pass"],
    ["days over", { days: MANDATE.sellDays + 0.01 }, "Block: days"],
  ])("judges %s its limit", (_, change, result) => {
    expect(verdict({ ...INSIDE, ...change })).toBe(result);
  });

  it("names the first row over, and lists them all in the table's order", () => {
    const all = { position: -900_000, gross: 3, betaNet: -0.5, days: 9 };
    expect(overLimits(all)).toEqual(["position", "gross", "net", "days"]);
    expect(verdict(all)).toBe("Block: position");
    expect(verdict({ ...all, position: 0 })).toBe("Block: gross");
    expect(verdict({ ...all, position: 0, gross: 1 })).toBe("Block: net");
  });

  it.each<[string, Partial<After>]>([
    ["position", { position: NaN }],
    ["gross", { gross: Infinity }],
    ["gross", { gross: -1 }],
    ["betaNet", { betaNet: NaN }],
    ["days", { days: NaN }],
    ["days", { days: -0.1 }],
  ])("refuses a bad %s", (name, change) => {
    expect(() => verdict({ ...INSIDE, ...change })).toThrow(RangeError);
    expect(() => verdict({ ...INSIDE, ...change })).toThrow(name);
  });
});
