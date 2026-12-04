import { SynthesizeSpeechCommand, type VoiceId } from "@aws-sdk/client-polly";
import { SpeechError, type Speech } from "./ports";

/** What speech reads of Polly's answer: its type and its audio. */
export interface SpokenOutput {
  readonly ContentType?: string | undefined;
  readonly AudioStream?:
    { transformToByteArray(): Promise<Uint8Array> } | undefined;
}

/**
 * The part of the Polly client that speech uses. The real `PollyClient` fits it, and so
 * does a fake in a test. The abort signal is how a call that is too slow is stopped.
 */
export interface PollyClient {
  send(
    command: SynthesizeSpeechCommand,
    options?: { abortSignal?: AbortSignal },
  ): Promise<SpokenOutput>;
}

/**
 * How long a call may take before it is stopped, in milliseconds. A call at the text cap
 * takes a few seconds; the Lambda's own timeout (infra/api.tf) leaves room for this and
 * for what comes before and after it.
 */
export const SPEECH_TIMEOUT_MS = 20_000;

/**
 * The most bytes of audio that are taken. The answer is sent as base64 in one Lambda
 * response, which may be 6 MB: 4 MB of audio is 5.3 MB as base64. The text cap gives
 * about 1.3 MB, so this is only a guard against an answer that makes no sense.
 */
export const SPEECH_AUDIO_MAX_BYTES = 4_000_000;

/** What a SpeechError says of a fault: its kind, never its own words, which can name the account. */
function fault(error: unknown): SpeechError {
  const kind = error instanceof Error ? error.name : "an error";
  return new SpeechError(`Polly did not answer: ${kind}`, { cause: error });
}

/**
 * Speech from Amazon Polly: the neural engine, an MP3, and the text as plain text, so
 * that a `<speak>` in it is read out and not taken as markup. The voice is one of the
 * voices of the schema, which the route has checked. Every fault is a SpeechError: the
 * service is down or throttling, the call is refused, it takes longer than the timeout,
 * or what comes back is not an MP3 of a sensible size. The text is never put in an error.
 */
export class PollySpeech implements Speech {
  constructor(
    private readonly client: PollyClient,
    private readonly timeoutMs: number = SPEECH_TIMEOUT_MS,
  ) {}

  async synthesize(text: string, voice: string): Promise<Uint8Array> {
    let out: SpokenOutput;
    let bytes: Uint8Array | undefined;
    try {
      out = await this.client.send(
        new SynthesizeSpeechCommand({
          Engine: "neural",
          OutputFormat: "mp3",
          TextType: "text",
          VoiceId: voice as VoiceId,
          Text: text,
        }),
        { abortSignal: AbortSignal.timeout(this.timeoutMs) },
      );
      bytes = await out.AudioStream?.transformToByteArray();
    } catch (error) {
      throw fault(error);
    }
    if (out.ContentType !== "audio/mpeg") {
      throw new SpeechError("Polly did not answer with an MP3");
    }
    if (bytes === undefined || bytes.length === 0) {
      throw new SpeechError("Polly answered with no audio");
    }
    if (bytes.length > SPEECH_AUDIO_MAX_BYTES) {
      throw new SpeechError("Polly answered with more audio than can be sent");
    }
    return bytes;
  }
}
