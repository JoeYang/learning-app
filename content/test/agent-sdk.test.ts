import { TRACK } from "../src/agent-sdk/common";
import { PARTS } from "../src/agent-sdk/parts";
import { describeCourse } from "./course-shape";

describeCourse({
  topic: "agent-sdk",
  track: TRACK,
  id: /^agent-sdk-\d\d-[a-z0-9-]+$/,
  parts: PARTS,
});
