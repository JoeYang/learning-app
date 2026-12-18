import { TRACK } from "../src/nfl/common";
import { PARTS } from "../src/nfl/parts";
import { describeCourse } from "./course-shape";

describeCourse({
  topic: "nfl",
  track: TRACK,
  id: /^nfl-\d\d-[a-z0-9-]+$/,
  parts: PARTS,
});
