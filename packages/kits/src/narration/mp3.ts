/**
 * MP3 sound, read and joined without a decoder. A narration clip is MPEG audio, Layer III:
 * a run of frames, each with a 4-byte header that gives its size.
 */

/** Sound that is shorter than this is not a spoken sentence. Same limit as amanda-study. */
const MIN_BYTES = 1000;

/**
 * Whether bytes look like an MP3 clip: 1000 bytes or more, and they start with an ID3 tag or
 * with an MPEG frame sync. This is the quick check that decides a clip is worth reading
 * (`lesson_tts.is_mp3` in amanda-study). `mp3Info` is the careful one.
 */
export function isMp3(bytes: Uint8Array): boolean {
  if (bytes.length < MIN_BYTES) return false;
  return startsWithId3(bytes, 0) || isSync(bytes, 0);
}

function isSync(bytes: Uint8Array, at: number): boolean {
  return bytes[at] === 0xff && ((bytes[at + 1] ?? 0) & 0xe0) === 0xe0;
}

function startsWithId3(bytes: Uint8Array, at: number): boolean {
  return bytes[at] === 0x49 && bytes[at + 1] === 0x44 && bytes[at + 2] === 0x33;
}
