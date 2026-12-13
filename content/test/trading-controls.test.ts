import { TRACK } from "../src/trading-controls/common";
import { PARTS } from "../src/trading-controls/parts";
import { describeCourse } from "./course-shape";

describeCourse({
  topic: "trading-controls",
  track: TRACK,
  id: /^trading-controls-\d\d-[a-z0-9-]+$/,
  parts: PARTS,
});
