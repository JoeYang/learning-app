import { TRACK } from "../src/java-low-latency/common";
import { PARTS } from "../src/java-low-latency/parts";
import { describeCourse } from "./course-shape";
import { describeSnippets } from "./snippet-rule";

describeCourse({
  topic: "java-low-latency",
  track: TRACK,
  id: /^java-low-latency-\d\d-[a-z0-9-]+$/,
  parts: PARTS,
});

/** A phone course: a block of code is 12 lines of 36 columns at most, and a deck shows two at most. */
describeSnippets(PARTS, { maxLines: 12, maxColumns: 36, maxBlocks: 2 });
