import { TRACK } from "../src/financial-analysts/common";
import { PARTS } from "../src/financial-analysts/parts";
import { describeCourse } from "./course-shape";

describeCourse({
  topic: "financial-analysts",
  screen: "desktop",
  track: TRACK,
  id: /^financial-analysts-\d\d-[a-z0-9-]+$/,
  parts: PARTS,
});
