import type { SessionState } from "./types";

/**
 * How many check questions the step strip says a session has, or null for "not known yet". The
 * check is chosen when the main step ends, from what the main step asked, so while the main step
 * runs the strip can say nothing of it (null). A quiz and an item with no questions have no check
 * at all, and the strip says so from the start (0). After the main step it is the number of
 * questions that were chosen, which is not the most the check holds and may be 0.
 */
export function stripChecks(state: SessionState): number | null {
  const { manifest } = state;
  if (manifest.kind === "quiz" || (manifest.questions?.length ?? 0) === 0) {
    return 0;
  }
  return state.step === "main" ? null : state.check.length;
}
