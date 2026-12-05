import { silentMp3 } from "../templates/silent-mp3";
import type { Speaker } from "../types";

/** The seconds of silence that a fake speaker makes for a text: a second for each 10 characters. */
export function secondsFor(text: string): number {
  return Math.max(1, text.length / 10);
}

/**
 * A speaker for tests. It records every call and answers silent MP3 sound whose length follows
 * the text. It can be made to fail, or to answer something that is not sound.
 */
export class FakeSpeaker implements Speaker {
  /** Every call, in order. */
  readonly calls: { text: string; voice: string }[] = [];
  /** While set, every call throws this. */
  failWith: unknown;
  /** What to answer, in place of silence. */
  make: (text: string, voice: string) => Uint8Array = (text) =>
    silentMp3(secondsFor(text));
  /** Runs at the start of each call, before it answers, so that a test can interfere. */
  onCall: (() => Promise<void> | void) | undefined;

  async speak(text: string, voice: string): Promise<Uint8Array> {
    this.calls.push({ text, voice });
    await this.onCall?.();
    if (this.failWith !== undefined) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- a fault that is not an Error is a case under test
      throw this.failWith;
    }
    return this.make(text, voice);
  }
}
