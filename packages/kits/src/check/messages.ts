import {
  KNOWN_BRIDGE_VERSIONS,
  bridgeMessageSchema,
} from "@joes-learning-app/schema";
import type { CheckName } from "./types";

/** Where a fault goes. */
export type Report = (check: CheckName, message: string) => void;

const USE =
  "Call study.progress({ at, of }), study.answer({ q, choice, correct, firstTry }) or study.done(), and send nothing else.";

/**
 * Checks one message that an item posted, given as JSON text (or `null` when the message could
 * not be written as JSON). The schema decides what is valid. This words each fault for the
 * author: an unknown or missing bridge version (naming the known ones), a malformed message
 * (naming the field), and an answer for a question that is not in the manifest.
 */
export function checkMessage(
  text: string | null,
  questionIds: readonly string[],
  report: Report,
): void {
  if (text === null) {
    report(
      "bridge",
      `a message is malformed: it cannot be written as JSON. ${USE}`,
    );
    return;
  }
  const value: unknown = JSON.parse(text);
  const parsed = bridgeMessageSchema.safeParse(value);
  if (parsed.success) {
    const message = parsed.data;
    if (message.type === "answer" && !questionIds.includes(message.q)) {
      const known =
        questionIds.length === 0
          ? "The manifest has no questions."
          : `Its questions are: ${questionIds.join(", ")}.`;
      report(
        "bridge",
        `study.answer was called for ${JSON.stringify(message.q)}, which is not a question in manifest.json. ${known}`,
      );
    }
    return;
  }
  if (!isRecord(value)) {
    report(
      "bridge",
      `a message is malformed: ${show(text, 100)}. It must be an object. ${USE}`,
    );
    return;
  }
  const version = value.bridge;
  if (typeof version !== "number" || !KNOWN_BRIDGE_VERSIONS.includes(version)) {
    const what =
      typeof value.type === "string"
        ? `a ${JSON.stringify(value.type)} message`
        : "a message";
    const has =
      version === undefined
        ? "has no bridge version"
        : `has bridge version ${show(JSON.stringify(version), 40)}`;
    report(
      "bridge",
      `${what} ${has}. The known versions are ${KNOWN_BRIDGE_VERSIONS.join(", ")}. Embed the bridge script from a template (npm run new-item) and do not write the message by hand.`,
    );
    return;
  }
  const issues = parsed.error.issues
    .map((issue) => {
      const path = issue.path.map(String).join(".");
      if (issue.code === "invalid_union" && path === "type") {
        return 'type: must be "progress", "answer" or "done"';
      }
      return `${path === "" ? "(whole message)" : path}: ${issue.message}`;
    })
    .join("; ");
  report(
    "bridge",
    `a message is malformed: ${show(text, 100)}. ${issues}. ${USE}`,
  );
}

/** True when the JSON text is an object whose type is `done`, whatever else is wrong with it. */
export function isDone(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return isRecord(value) && value.type === "done";
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The text cut to `max` characters, with `...` when it was longer. */
export function show(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}...`;
}
