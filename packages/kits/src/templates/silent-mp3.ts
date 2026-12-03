/** The bytes of an MPEG-1 Layer III frame header at 128 kbit/s, 44.1 kHz, stereo, with no CRC. */
const FRAME_HEADER = [0xff, 0xfb, 0x90, 0x00] as const;
/** floor(144 * 128000 / 44100): the size of one such frame, with no padding. */
const FRAME_BYTES = 417;
/** Each frame is 1152 samples, which is about 26 ms. */
const FRAMES_PER_SECOND = 39;

/**
 * A silent MP3 of about one second. Each frame is a header and zeros, which a decoder plays as
 * silence. It is made in code, so that no binary file is kept in git.
 */
export function silentMp3(seconds = 1): Buffer {
  const frames = Math.max(1, Math.round(seconds * FRAMES_PER_SECOND));
  const mp3 = Buffer.alloc(frames * FRAME_BYTES);
  for (let frame = 0; frame < frames; frame++) {
    mp3.set(FRAME_HEADER, frame * FRAME_BYTES);
  }
  return mp3;
}
