import { manifestSchema, type Manifest } from "@joes-learning-app/schema";
import type { CheckProblem } from "./types";

const FILE = "manifest.json";

export interface ManifestCheck {
  /** Every fault found. Empty when the manifest is good. */
  problems: CheckProblem[];
  /** The manifest, parsed by the schema. It is set only when there is no problem. */
  manifest: Manifest | undefined;
}

/**
 * Checks the parsed JSON of `manifest.json`. The schema decides what is valid. This turns each
 * issue into a message that names the file and the field, and says in plain words what a
 * question needs: a key (`answer`) and a `why`. It lists every fault, not only the first.
 */
export function checkManifest(raw: unknown): ManifestCheck {
  const questions = checkQuestions(raw);
  const parsed = manifestSchema.safeParse(raw);
  const problems: CheckProblem[] = [];
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      if (questions.covers(issue.path)) continue;
      const where =
        issue.path.length === 0 ? "(whole file)" : issue.path.join(".");
      problems.push({
        check: "manifest",
        message: `${FILE}: ${where}: ${issue.message}`,
      });
    }
  }
  problems.push(...questions.problems);
  return {
    problems,
    manifest: parsed.success && problems.length === 0 ? parsed.data : undefined,
  };
}

/**
 * The faults in the questions that the schema words as a type error. The schema would say
 * "expected string, received undefined", which does not tell an author what to add.
 */
function checkQuestions(raw: unknown): {
  problems: CheckProblem[];
  covers: (path: PropertyKey[]) => boolean;
} {
  const problems: CheckProblem[] = [];
  const covered = new Set<string>();
  const list = isRecord(raw) ? raw.questions : undefined;
  if (Array.isArray(list)) {
    list.forEach((q: unknown, i) => {
      if (!isRecord(q)) return;
      const id = typeof q.id === "string" && q.id !== "" ? q.id : undefined;
      const label = `question ${String(i + 1)}${id === undefined ? "" : ` ("${id.slice(0, 40)}")`}`;
      const add = (field: "answer" | "why", text: string) => {
        covered.add(`${String(i)}.${field}`);
        problems.push({
          check: "questions",
          message: `${FILE}: ${label} ${text}`,
        });
      };

      const answer = q.answer;
      const optionCount = Array.isArray(q.options) ? q.options.length : 0;
      if (answer === undefined || answer === null) {
        add(
          "answer",
          'has no key. Add an "answer": the index, from 0, of the right option.',
        );
      } else if (
        typeof answer !== "number" ||
        !Number.isInteger(answer) ||
        answer < 0
      ) {
        add(
          "answer",
          'has a key that is not a whole number. "answer" is the index, from 0, of the right option.',
        );
      } else if (optionCount > 0 && answer >= optionCount) {
        add(
          "answer",
          `has the key ${String(answer)}, but it has ${String(optionCount)} options, so the key must be from 0 to ${String(optionCount - 1)}. "answer" is the index of the right option.`,
        );
      }

      const why = q.why;
      if (why === undefined || why === null) {
        add(
          "why",
          'has no why. Add a "why": the reason that is shown after the answer.',
        );
      } else if (typeof why !== "string") {
        add("why", 'has a why that is not text. Make "why" a string.');
      } else if (why.trim() === "") {
        add("why", "has a blank why. Say why the right answer is right.");
      }
    });
  }
  return {
    problems,
    covers: (path) =>
      path.length === 3 &&
      path[0] === "questions" &&
      covered.has(`${String(path[1])}.${String(path[2])}`),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
