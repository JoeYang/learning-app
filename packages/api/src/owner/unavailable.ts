import { say } from "../respond";
import type { Answer } from "../types";
import { orUnavailable, type Log } from "../unavailable";
import { SpeechError, UploadError } from "./ports";

/** What a route says when S3 cannot be reached. It says nothing of the fault. */
const filesUnavailable: Answer = say(
  503,
  "the item files cannot be reached just now; try again in a moment",
);

/** What a route says when Polly cannot speak. It says nothing of the fault. */
const speechUnavailable: Answer = say(
  503,
  "speech is not available just now; try again in a moment",
);

/**
 * Runs an owner route. A fault of the study store, of S3 or of Polly becomes a 503 that
 * says only which of them it was, and is logged with the fault. Any other fault is a
 * bug, so it goes on up to be a plain 500.
 */
export function orOwnerUnavailable(
  work: () => Promise<Answer>,
  log: Log,
): Promise<Answer> {
  return orUnavailable(async () => {
    try {
      return await work();
    } catch (error) {
      if (error instanceof UploadError) {
        log("the item files on S3 failed", error);
        return filesUnavailable;
      }
      if (error instanceof SpeechError) {
        log("speech failed", error);
        return speechUnavailable;
      }
      throw error;
    }
  }, log);
}
