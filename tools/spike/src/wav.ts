/**
 * Makes the sound for the spike, so that no audio file is committed. It is a PCM WAV
 * (8 kHz, 8 bits, one channel): small, and every browser plays it. The sound is made to
 * be heard on a phone: a beep at the start of every second, so that a gap or a cut shows,
 * and a tone that changes pitch every 10 seconds, so that the position shows.
 */

export const sampleRate = 8000;
/** The longest sound: a longer one would make a file that is too large to test with. */
export const maxSeconds = 20 * 60;

const headerSize = 44;
/** One note for each 10 seconds, in turn: a C major scale. */
const pitches = [262, 294, 330, 349, 392, 440, 494, 523];
const pitchSeconds = 10;
const beepHz = 1000;
const beepSeconds = 0.1;
const toneSize = 30;
const beepSize = 100;
/** In 8-bit PCM, silence is the middle of the range. */
const middle = 128;

/** Writes four letters at an offset. */
function tag(view: DataView, at: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(at + i, text.charCodeAt(i));
  }
}

/** The sample at one moment: a beep, or the tone of the block that the moment is in. */
function sample(index: number): number {
  const time = index / sampleRate;
  const inBeep = time % 1 < beepSeconds;
  const hz = inBeep
    ? beepHz
    : (pitches[Math.floor(time / pitchSeconds) % pitches.length] ?? beepHz);
  const size = inBeep ? beepSize : toneSize;
  return middle + Math.round(size * Math.sin(2 * Math.PI * hz * time));
}

/**
 * The bytes of a WAV file that lasts `seconds`. The same length gives the same bytes. It
 * refuses a length that is not more than 0, or is over 20 minutes.
 */
export function makeWav(seconds: number): Uint8Array {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > maxSeconds) {
    throw new Error(
      `the length of the sound must be more than 0 and at most ${String(maxSeconds)} seconds, got ${String(seconds)}`,
    );
  }
  const samples = Math.max(1, Math.round(seconds * sampleRate));
  // A RIFF chunk has an even size: an odd run of samples gets one pad byte, which the
  // size of the data does not count.
  const pad = samples % 2;
  const bytes = new Uint8Array(headerSize + samples + pad);
  const view = new DataView(bytes.buffer);
  tag(view, 0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  tag(view, 8, "WAVE");
  tag(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // bytes a second: 8 bits, one channel
  view.setUint16(32, 1, true); // bytes for each frame
  view.setUint16(34, 8, true); // bits for each sample
  tag(view, 36, "data");
  view.setUint32(40, samples, true);
  for (let i = 0; i < samples; i += 1) {
    bytes[headerSize + i] = sample(i);
  }
  return bytes;
}
