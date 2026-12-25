import { join } from "node:path";
import { QUIZ } from "../src/buy-side-desk-quiz";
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
  extras: [
    { id: "buy-side-desk-lab-ticket", after: "buy-side-desk-06-exposure" },
    { id: "buy-side-desk-lab-close", after: "buy-side-desk-09-reconcile" },
    { id: QUIZ.id, after: "buy-side-desk-15-exercises" },
  ],
});

describeGuideRules(PARTS);

describeLedger(
  PARTS,
  join(import.meta.dirname, "../src/buy-side-desk/sources.md"),
);
