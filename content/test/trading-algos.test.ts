import { TRACK } from "../src/trading-algos/common";
import { PARTS } from "../src/trading-algos/parts";
import { describeCourse } from "./course-shape";

describeCourse({
  topic: "trading-algos",
  track: TRACK,
  id: /^trading-algos-\d\d-[a-z0-9-]+$/,
  parts: PARTS,
});
