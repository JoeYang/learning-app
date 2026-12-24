import { join } from "node:path";
import { TRACK } from "../src/buy-side-desk/common";
import { PARTS } from "../src/buy-side-desk/parts";
import { describeCourse } from "./course-shape";
import { describeGuideRules } from "./guide-rules";
import { describeLedger } from "./ledger";

describeCourse({
  topic: "buy-side-desk",
  track: TRACK,
  id: /^buy-side-desk-\d\d-[a-z0-9-]+$/,
  parts: PARTS,
});

describeGuideRules(PARTS);

describeLedger(
  PARTS,
  join(import.meta.dirname, "../src/buy-side-desk/sources.md"),
);
