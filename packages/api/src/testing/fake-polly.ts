import {
  SynthesizeSpeechCommand,
  type SynthesizeSpeechCommandInput,
} from "@aws-sdk/client-polly";
import type { PollyClient, SpokenOutput } from "../owner/polly";

/** What a throttled or failed call of Polly looks like to the caller: an Error with Polly's name. */
function pollyError(name: string, status: number, message: string): Error {
  return Object.assign(new Error(message), {
    name,
    $metadata: { httpStatusCode: status },
  });
}

/**
 * Amazon Polly in memory: it records each call and answers an MP3 made of the text, so
 * that a test can tell what was spoken. It can be throttled, down, slow (a call that
 * never answers, until its signal aborts it) or damaged (an answer with no audio, no
 * bytes, another type, or too many). For tests only.
 */
export class FakePolly implements PollyClient {
  /** The input of every call, in order. */
  readonly calls: SynthesizeSpeechCommandInput[] = [];
  /** While set, every call fails with this. */
  failWith: unknown;
  /** While true, every call never answers, and fails when its signal aborts it. */
  hang = false;
  /** The audio to answer, in place of an MP3 made of the text. */
  audio: Uint8Array | undefined;
  /** What the answer says its type is. */
  contentType: string | undefined = "audio/mpeg";
  /** While true, the answer has no audio stream at all. */
  noStream = false;

  throttle(): void {
    this.failWith = pollyError(
      "ThrottlingException",
      400,
      "Rate exceeded for arn:aws:polly:ap-southeast-2:123456789012",
    );
  }

  goDown(): void {
    this.failWith = pollyError(
      "ServiceFailureException",
      500,
      "An unknown condition has caused a service failure",
    );
  }

  async send(
    command: SynthesizeSpeechCommand,
    options?: { abortSignal?: AbortSignal },
  ): Promise<SpokenOutput> {
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    this.calls.push(command.input);
    if (this.failWith !== undefined) {
      // A fault that is not an Error object is one of the cases under test.
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw this.failWith;
    }
    if (this.hang) {
      const signal = options?.abortSignal;
      await new Promise<never>((_resolve, reject) => {
        signal?.addEventListener("abort", () => {
          reject(pollyError("TimeoutError", 0, "the call was aborted"));
        });
      });
    }
    const text = command.input.Text ?? "";
    const bytes = this.audio ?? new TextEncoder().encode(`ID3:${text}`);
    return {
      ...(this.contentType === undefined
        ? {}
        : { ContentType: this.contentType }),
      ...(this.noStream
        ? {}
        : {
            AudioStream: {
              transformToByteArray: () => Promise.resolve(bytes),
            },
          }),
    };
  }
}
