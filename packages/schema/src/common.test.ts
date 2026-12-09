import { randomUUID } from "node:crypto";
import type { ZodType } from "zod";
import { describe, expect, it } from "vitest";
import {
  ITEM_MAX_BYTES,
  LIMITS,
  MANIFEST_MAX_BYTES,
  TOPIC_MAX_BYTES,
  boundedText,
  slugId,
  utcTimestamp,
  uuid,
} from "./common";

const accepts = (schema: ZodType, input: unknown) =>
  schema.safeParse(input).success;

describe("slugId", () => {
  it.each(["a", "0", "obs-3", "java-observer-1", "a".repeat(LIMITS.slug)])(
    "accepts %j",
    (id) => {
      expect(accepts(slugId, id)).toBe(true);
    },
  );

  it.each([
    "",
    "Has Space",
    "UPPER",
    "-lead",
    "trail-",
    "a--b",
    "a_b",
    "a/b",
    "..",
    "é",
    "a".repeat(LIMITS.slug + 1),
    5,
    null,
    undefined,
  ])("refuses %j", (id) => {
    expect(accepts(slugId, id)).toBe(false);
  });
});

describe("uuid", () => {
  it("accepts a generated UUID", () => {
    expect(accepts(uuid, randomUUID())).toBe(true);
  });

  it.each([
    "",
    "not-a-uuid",
    "7705b746-1548-422f-bdb5-05fc8b1b72b",
    "7705b746-1548-422f-bdb5-05fc8b1b72baa",
    "7705b746-1548-422f-0db5-05fc8b1b72ba",
    5,
    null,
  ])("refuses %j", (id) => {
    expect(accepts(uuid, id)).toBe(false);
  });
});

describe("utcTimestamp", () => {
  it.each(["2026-12-04T09:30:00Z", "2026-12-04T09:30:00.123Z"])(
    "accepts %s",
    (at) => {
      expect(accepts(utcTimestamp, at)).toBe(true);
    },
  );

  it.each([
    ["an offset", "2026-12-04T09:30:00+10:00"],
    ["no Z", "2026-12-04T09:30:00"],
    ["a date only", "2026-12-04"],
    ["a day that does not exist", "2026-02-30T00:00:00Z"],
    ["an hour that does not exist", "2026-12-04T25:00:00Z"],
    ["a space for the T", "2026-12-04 09:30:00Z"],
    ["words", "yesterday"],
    ["a number of milliseconds", 1796376600000],
    ["null", null],
  ])("refuses %s", (_name, at) => {
    expect(accepts(utcTimestamp, at)).toBe(false);
  });
});

describe("boundedText", () => {
  const five = boundedText(5);

  it("accepts a text at the limit and keeps it unchanged", () => {
    expect(five.parse("abcde")).toBe("abcde");
    expect(five.parse(" a ")).toBe(" a ");
  });

  it.each([
    ["one over the limit", "abcdef"],
    ["empty", ""],
    ["spaces only", "   "],
    ["whitespace only", "\n\t"],
    ["a number", 5],
  ])("refuses %s", (_name, text) => {
    expect(accepts(five, text)).toBe(false);
  });
});

describe("LIMITS", () => {
  it("holds whole numbers, and each range is in order", () => {
    expect(Object.values(LIMITS).every(Number.isInteger)).toBe(true);
    expect(LIMITS.optionsMin).toBeLessThanOrEqual(LIMITS.optionsMax);
    expect(LIMITS.minutesMin).toBeLessThanOrEqual(LIMITS.minutesMax);
  });
});

describe("the byte limit for a topic file", () => {
  it("is 256 KiB, a whole number, and not above the manifest limit", () => {
    expect(TOPIC_MAX_BYTES).toBe(256 * 1024);
    expect(Number.isInteger(TOPIC_MAX_BYTES)).toBe(true);
    expect(TOPIC_MAX_BYTES).toBeLessThanOrEqual(MANIFEST_MAX_BYTES);
  });
});

describe("the byte limits for an item's files", () => {
  it("are 25 MiB for a file of an item and 256 KiB for the manifest", () => {
    expect(ITEM_MAX_BYTES).toBe(25 * 1024 * 1024);
    expect(MANIFEST_MAX_BYTES).toBe(256 * 1024);
  });

  it("are whole numbers, and the manifest limit is the smaller", () => {
    expect(Number.isInteger(ITEM_MAX_BYTES)).toBe(true);
    expect(Number.isInteger(MANIFEST_MAX_BYTES)).toBe(true);
    expect(MANIFEST_MAX_BYTES).toBeLessThan(ITEM_MAX_BYTES);
  });
});
