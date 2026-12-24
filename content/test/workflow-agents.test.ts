import { join } from "node:path";
import { TRACK } from "../src/workflow-agents/common";
import { PARTS } from "../src/workflow-agents/parts";
import { describeCourse } from "./course-shape";
import { describeGuideRules } from "./guide-rules";
import { describeLedger } from "./ledger";
import { describeSnippets } from "./snippet-rule";

describeCourse({
  topic: "workflow-agents",
  track: TRACK,
  id: /^workflow-agents-\d\d-[a-z0-9-]+$/,
  parts: PARTS,
});

describeGuideRules(PARTS);

describeLedger(
  PARTS,
  join(import.meta.dirname, "../src/workflow-agents/sources.md"),
);

/** A phone course about a Python program: names may stand in a sentence, code is a region. */
describeSnippets(
  PARTS,
  { maxLines: 12, maxColumns: 36, maxBlocks: 6, maxInline: 20 },
  [join(import.meta.dirname, "../src/workflow-agents/refund_desk_phone.py")],
);
