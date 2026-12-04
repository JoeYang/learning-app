import {
  SPEECH_VOICES,
  speechInputSchema,
  type SpeechAnswer,
} from "@joes-learning-app/schema";
import { reasonOf } from "../events";
import { say } from "../respond";
import type { Answer, Request } from "../types";
import type { Log } from "../unavailable";
import type { Speech } from "./ports";
import { orOwnerUnavailable } from "./unavailable";

/** What the speech route needs: Polly, and where a fault is written. */
export interface SpeechDeps {
  readonly speech: Speech;
  readonly log: Log;
}

/**
 * POST /api/owner/speech {text, voice?}: text to an MP3 through Amazon Polly (design 5.4).
 * The text is 1 to 3,000 characters and not blank, and the voice is one of the list in
 * the schema, the first by default. A request that fails that is a 400 and Polly is not
 * called, so a mistake costs nothing. The answer is `{format: "mp3", audio: <base64>}`.
 * A fault of Polly, or a call that takes too long, is a 503 that says nothing of it. The
 * text is never written to the log.
 */
export function postSpeech(
  request: Request,
  { speech, log }: SpeechDeps,
): Promise<Answer> {
  return orOwnerUnavailable(async () => {
    const input = speechInputSchema.safeParse(request.body ?? {});
    if (!input.success) {
      return say(
        400,
        `send {"text": <1 to 3000 characters>, "voice": <one of ${SPEECH_VOICES.join(", ")}>}; ${reasonOf(input.error)}`,
      );
    }
    const { text, voice = SPEECH_VOICES[0] } = input.data;
    const audio = await speech.synthesize(text, voice);
    const body: SpeechAnswer = {
      format: "mp3",
      audio: Buffer.from(audio).toString("base64"),
    };
    return { status: 200, body };
  }, log);
}
