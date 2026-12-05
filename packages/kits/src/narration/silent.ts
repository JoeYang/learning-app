import { silentMp3 } from "../templates/silent-mp3";
import type { Speaker } from "../types";

/** About how many words a voice says in a second: 150 a minute. */
const WORDS_PER_SECOND = 2.5;

/**
 * A speaker that makes silence in place of speech, as long as a voice would take to read the
 * text. It is for `build-item --silent`: it makes no call, so a deck can be built and looked at
 * with no site, no passcode and no cost. An item built with it has no narration, so it is not
 * for publishing.
 */
export const silentSpeaker: Speaker = {
  speak(text) {
    const words = text.split(/\s+/).filter(Boolean).length;
    return Promise.resolve(
      new Uint8Array(silentMp3(Math.max(1, words / WORDS_PER_SECOND))),
    );
  },
};
