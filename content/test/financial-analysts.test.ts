import { describe, expect, it } from "vitest";
import { LAB } from "../src/financial-analysts-lab";
import { TRACK } from "../src/financial-analysts/common";
import { PARTS } from "../src/financial-analysts/parts";
import { describeCourse } from "./course-shape";

describeCourse({
  topic: "financial-analysts",
  screen: "desktop",
  track: TRACK,
  id: /^financial-analysts-\d\d-[a-z0-9-]+$/,
  parts: PARTS,
  extras: [{ id: LAB.id, after: "financial-analysts-09-toolkit" }],
});

describe("the tables of a session", () => {
  it.each(PARTS.map((p) => [p.id, p] as const))(
    "are numbered 1, 2, 3 in order: %s",
    (_id, { slides }) => {
      const numbers = slides.flatMap((s) =>
        s.kind === "content"
          ? [...s.html.matchAll(/<b>Table (\d+)<\/b>/g)].map((m) =>
              Number(m[1]),
            )
          : [],
      );
      expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    },
  );
});
