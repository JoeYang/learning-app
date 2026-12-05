/**
 * MP3 sound, read and joined without a decoder. A narration clip is MPEG audio, Layer III:
 * a run of frames, each with a 4-byte header that gives its size. Walking the headers gives the
 * exact length of a clip, and tells a whole file from one that was cut short. A listen is the
 * clips of its chapters joined into one stream, so each clip loses the tags that only make
 * sense at the start of a file.
 */

/** Sound that is shorter than this is not a spoken sentence. Same limit as amanda-study. */
const MIN_BYTES = 1000;
/** A Layer III frame holds 1152 samples in MPEG 1 and 576 in MPEG 2 and 2.5. */
const SAMPLES = { 1: 1152, 2: 576, 2.5: 576 } as const;
/** In kbit/s, for Layer III. Index 0 is "free format" and 15 is not allowed. */
const KBPS = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  2.5: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
} as const;
const HZ = {
  1: [44100, 48000, 32000],
  2: [22050, 24000, 16000],
  2.5: [11025, 12000, 8000],
} as const;
const ID3V1_BYTES = 128;
const MONO = 3;

/** Sound that cannot be read as MP3, or cannot be joined. The message says where and why. */
export class Mp3Error extends Error {
  override name = "Mp3Error";
}

/** What a stream of MP3 frames is. `frames` counts frames of sound only. */
export interface Mp3Info {
  /** Frames that hold sound. A Xing, Info or VBRI frame holds none and is not counted. */
  frames: number;
  /** Samples a second: 44100, 24000 and so on. */
  sampleRate: number;
  /** The channel mode of the frames: 0 stereo, 1 joint stereo, 2 dual channel, 3 mono. */
  channelMode: number;
  /** The length of the sound, from its frames. */
  seconds: number;
}

/**
 * Whether bytes look like an MP3 clip: 1000 bytes or more, and they start with an ID3 tag or
 * with an MPEG frame sync. This is the quick check that decides a clip is worth reading
 * (`lesson_tts.is_mp3` in amanda-study). `mp3Info` is the careful one.
 */
export function isMp3(bytes: Uint8Array): boolean {
  if (bytes.length < MIN_BYTES) return false;
  return startsWithId3(bytes, 0) || isSync(bytes, 0);
}

/**
 * Reads every frame of an MP3 stream and answers its length. An ID3v2 tag in front, a Xing,
 * Info or VBRI frame before the sound and an ID3v1 tag at the end are skipped. It refuses bytes
 * with no valid frame, a stream that is cut short inside a frame, anything between or after the
 * frames that is not a frame, and a stream that changes its sample rate or channel mode.
 */
export function mp3Info(bytes: Uint8Array): Mp3Info {
  const { frames, sampleRate, channelMode, samples } = scan(bytes);
  return { frames, sampleRate, channelMode, seconds: samples / sampleRate };
}

/**
 * Joins MP3 clips into one stream. Each clip keeps only its frames of sound: its ID3v2 tag, its
 * Xing, Info or VBRI frame and its ID3v1 tag are dropped. It refuses clips that are not
 * whole MP3 sound, and clips that differ in sample rate or channel mode, because a player cannot
 * play a stream that changes its format. The message names the clip by its place (`piece 2`).
 */
export function joinMp3(pieces: readonly Uint8Array[]): Uint8Array {
  if (pieces.length === 0) throw new Mp3Error("there is no sound to join");
  const sound: Uint8Array[] = [];
  let first: Scan | undefined;
  pieces.forEach((piece, i) => {
    const place = `piece ${String(i + 1)}`;
    let read: Scan;
    try {
      read = scan(piece);
    } catch (error) {
      throw new Mp3Error(`${place}: ${messageOf(error)}`, { cause: error });
    }
    if (first === undefined) {
      first = read;
    } else if (read.sampleRate !== first.sampleRate) {
      throw new Mp3Error(
        `${place} has a sample rate of ${String(read.sampleRate)} Hz, but piece 1 has ${String(first.sampleRate)} Hz. Sound of two formats cannot be joined.`,
      );
    } else if (read.channelMode !== first.channelMode) {
      throw new Mp3Error(
        `${place} has channel mode ${String(read.channelMode)}, but piece 1 has ${String(first.channelMode)}. Sound of two formats cannot be joined.`,
      );
    }
    sound.push(piece.subarray(read.soundStart, read.soundEnd));
  });
  const out = new Uint8Array(sound.reduce((n, s) => n + s.length, 0));
  let at = 0;
  for (const part of sound) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

interface Scan extends Omit<Mp3Info, "seconds"> {
  /** The samples in all the frames of sound. */
  samples: number;
  /** Where the first frame of sound starts, and where the last one ends. */
  soundStart: number;
  soundEnd: number;
}

interface Header {
  /** The size of the whole frame, in bytes. */
  length: number;
  version: 1 | 2 | 2.5;
  sampleRate: number;
  channelMode: number;
  /** Where in the frame a Xing or Info tag would start. */
  xingAt: number;
}

function scan(bytes: Uint8Array): Scan {
  let at = 0;
  while (startsWithId3(bytes, at)) at = afterId3v2(bytes, at);

  let frames = 0;
  let samples = 0;
  let sampleRate = 0;
  let channelMode = 0;
  let soundStart = at;
  let soundEnd = at;
  let seen: Header | undefined;
  while (at < bytes.length) {
    if (bytes.length - at === ID3V1_BYTES && startsWithTag(bytes, at)) break;
    if (bytes.length - at < 4) {
      throw new Mp3Error(
        `the sound is cut short: ${String(bytes.length - at)} byte${bytes.length - at === 1 ? "" : "s"} are left at byte ${String(at)}, which is less than the header of a frame.`,
      );
    }
    const header = readHeader(bytes, at);
    if (typeof header === "string") {
      throw new Mp3Error(
        `not a valid MP3 frame at byte ${String(at)}: ${header}.`,
      );
    }
    if (at + header.length > bytes.length) {
      throw new Mp3Error(
        `the sound is cut short inside the frame at byte ${String(at)}: it needs ${String(header.length)} bytes, and ${String(bytes.length - at)} are left.`,
      );
    }
    if (seen !== undefined) {
      if (header.sampleRate !== seen.sampleRate) {
        throw new Mp3Error(
          `the sample rate changes from ${String(seen.sampleRate)} Hz to ${String(header.sampleRate)} Hz at byte ${String(at)}.`,
        );
      }
      if (header.channelMode !== seen.channelMode) {
        throw new Mp3Error(
          `the channel mode changes from ${String(seen.channelMode)} to ${String(header.channelMode)} at byte ${String(at)}.`,
        );
      }
    }
    seen = header;
    const holdsSound = frames > 0 || !isInfoFrame(bytes, at, header);
    if (holdsSound) {
      if (frames === 0) {
        soundStart = at;
        sampleRate = header.sampleRate;
        channelMode = header.channelMode;
      }
      frames += 1;
      samples += SAMPLES[header.version];
      soundEnd = at + header.length;
    }
    at += header.length;
  }
  if (frames === 0) {
    throw new Mp3Error("there is no MP3 frame of sound in it.");
  }
  return { frames, sampleRate, channelMode, samples, soundStart, soundEnd };
}

/** The first four bytes of a frame, read; or the reason that they are not a frame we can use. */
function readHeader(bytes: Uint8Array, at: number): Header | string {
  if (!isSync(bytes, at)) return "it does not start with the frame sync";
  const b1 = bytes[at + 1] ?? 0;
  const b2 = bytes[at + 2] ?? 0;
  const b3 = bytes[at + 3] ?? 0;
  const versionBits = (b1 >> 3) & 3;
  if (versionBits === 1) return "it has the reserved MPEG version";
  const version = versionBits === 3 ? 1 : versionBits === 2 ? 2 : 2.5;
  const layer = (b1 >> 1) & 3;
  if (layer !== 1) {
    const what =
      layer === 0 ? "a reserved layer" : layer === 2 ? "Layer II" : "Layer I";
    return `it uses ${what}, and only Layer III (MP3) is supported`;
  }
  const bitrateIndex = b2 >> 4;
  if (bitrateIndex === 15) return "it has the bad bitrate index 15";
  if (bitrateIndex === 0) {
    return "it is free-format, and the size of such a frame cannot be known";
  }
  const sampleRateIndex = (b2 >> 2) & 3;
  if (sampleRateIndex === 3) return "it has the reserved sample rate index";
  const kbps = KBPS[version][bitrateIndex] ?? 0;
  const sampleRate = HZ[version][sampleRateIndex] ?? 0;
  const padding = (b2 >> 1) & 1;
  const channelMode = b3 >> 6;
  const size = version === 1 ? 144 : 72;
  const sideInfo =
    version === 1
      ? channelMode === MONO
        ? 17
        : 32
      : channelMode === MONO
        ? 9
        : 17;
  const crc = (b1 & 1) === 0 ? 2 : 0;
  return {
    length: Math.floor((size * kbps * 1000) / sampleRate) + padding,
    version,
    sampleRate,
    channelMode,
    xingAt: 4 + crc + sideInfo,
  };
}

/** A frame that holds a Xing, Info or VBRI tag in place of sound. */
function isInfoFrame(bytes: Uint8Array, at: number, header: Header): boolean {
  const tagAt = (offset: number, tags: readonly string[]) => {
    if (offset + 4 > header.length) return false;
    const text = String.fromCharCode(
      ...bytes.subarray(at + offset, at + offset + 4),
    );
    return tags.includes(text);
  };
  return tagAt(header.xingAt, ["Xing", "Info"]) || tagAt(36, ["VBRI"]);
}

function isSync(bytes: Uint8Array, at: number): boolean {
  return bytes[at] === 0xff && ((bytes[at + 1] ?? 0) & 0xe0) === 0xe0;
}

function startsWithId3(bytes: Uint8Array, at: number): boolean {
  return bytes[at] === 0x49 && bytes[at + 1] === 0x44 && bytes[at + 2] === 0x33;
}

function startsWithTag(bytes: Uint8Array, at: number): boolean {
  return bytes[at] === 0x54 && bytes[at + 1] === 0x41 && bytes[at + 2] === 0x47;
}

/** Where the bytes after the ID3v2 tag that starts at `at` begin. */
function afterId3v2(bytes: Uint8Array, at: number): number {
  if (bytes.length - at < 10) {
    throw new Mp3Error(
      `the ID3 tag at byte ${String(at)} is cut short: its header needs 10 bytes.`,
    );
  }
  const sizeBytes = bytes.subarray(at + 6, at + 10);
  if (sizeBytes.some((b) => b > 0x7f)) {
    throw new Mp3Error(`the ID3 tag at byte ${String(at)} has a bad size.`);
  }
  const body =
    ((sizeBytes[0] ?? 0) << 21) |
    ((sizeBytes[1] ?? 0) << 14) |
    ((sizeBytes[2] ?? 0) << 7) |
    (sizeBytes[3] ?? 0);
  const footer = ((bytes[at + 5] ?? 0) & 0x10) !== 0 ? 10 : 0;
  const end = at + 10 + body + footer;
  if (end > bytes.length) {
    throw new Mp3Error(
      `the ID3 tag at byte ${String(at)} is cut short: it is ${String(end - at)} bytes, and ${String(bytes.length - at)} are left.`,
    );
  }
  return end;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
