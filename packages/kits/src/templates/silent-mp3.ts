/** The bytes of an MPEG-1 Layer III frame header at 128 kbit/s, 44.1 kHz, stereo, with no CRC. */
const FRAME_HEADER = [0xff, 0xfb, 0x90, 0x00] as const;
/** floor(144 * 128000 / 44100): the size of one such frame, with no padding. */
const FRAME_BYTES = 417;
/** Each frame is 1152 samples at 44100 Hz, which is about 26 ms. */
const FRAMES_PER_SECOND = 44100 / 1152;
/** The length of the default clip: 39 frames, which is about one second. */
const DEFAULT_FRAMES = 39;

/**
 * A silent MP3. Each frame is a header and zeros, which a decoder plays as silence. It is made
 * in code, so that no binary file is kept in the repository.
 *
 * With no argument it is the clip of the `listen` template: 39 frames, about one second. With
 * `seconds` it lasts that long, to within one frame (26 ms), and it is never shorter than one
 * frame.
 */
export function silentMp3(seconds?: number): Buffer {
  if (seconds !== undefined && !(Number.isFinite(seconds) && seconds > 0)) {
    throw new RangeError(
      `a silent clip needs a length in seconds above 0, not ${String(seconds)}.`,
    );
  }
  const frames =
    seconds === undefined
      ? DEFAULT_FRAMES
      : Math.max(1, Math.round(seconds * FRAMES_PER_SECOND));
  const mp3 = Buffer.alloc(frames * FRAME_BYTES);
  for (let frame = 0; frame < frames; frame++) {
    mp3.set(FRAME_HEADER, frame * FRAME_BYTES);
  }
  return mp3;
}
