/**
 * MP3 bytes for tests: frames of any MPEG audio format, with or without padding, and the
 * tags that real files carry (an ID3v2 tag in front, a Xing or Info frame first, an ID3v1 tag
 * at the end). The tables are written out here, apart from the reader, so that a test
 * checks the reader against the format and not against itself.
 */

export type MpegVersion = 1 | 2 | 2.5;

export interface FrameSpec {
  version?: MpegVersion;
  /** In kbit/s. Default: 128 for MPEG 1, 48 for MPEG 2 and 2.5. */
  kbps?: number;
  /** In Hz. Default: 44100 for MPEG 1, 24000 for MPEG 2, 8000 for MPEG 2.5. */
  hz?: number;
  /** 0 stereo, 1 joint stereo, 2 dual channel, 3 mono. Default: 0. */
  mode?: 0 | 1 | 2 | 3;
  padding?: boolean;
  /** A frame with a CRC has `protection` 0 and two more bytes after its header. */
  crc?: boolean;
  /** Layer bits: 1 is Layer III (the default), 2 is Layer II, 3 is Layer I. */
  layer?: 1 | 2 | 3;
  /** Bitrate index to write as it is, to make a bad header. */
  bitrateIndex?: number;
  /** Sample rate index to write as it is, to make a bad header. */
  rateIndex?: number;
}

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
const VERSION_BITS = { 1: 3, 2: 2, 2.5: 0 } as const;

/** The first four bytes of a frame, and the size of the frame, for a spec. */
export function header(spec: FrameSpec = {}): {
  bytes: number[];
  length: number;
} {
  const version = spec.version ?? 1;
  const kbps = spec.kbps ?? (version === 1 ? 128 : 48);
  const hz = spec.hz ?? (version === 1 ? 44100 : version === 2 ? 24000 : 8000);
  const bitrateIndex =
    spec.bitrateIndex ?? (KBPS[version] as readonly number[]).indexOf(kbps);
  const rateIndex =
    spec.rateIndex ?? (HZ[version] as readonly number[]).indexOf(hz);
  if (bitrateIndex < 0 || rateIndex < 0) {
    throw new Error(
      `no MPEG ${String(version)} frame at ${String(kbps)} kbit/s, ${String(hz)} Hz`,
    );
  }
  const layer = spec.layer ?? 1;
  const padding = spec.padding === true ? 1 : 0;
  const bytes = [
    0xff,
    0xe0 |
      (VERSION_BITS[version] << 3) |
      (layer << 1) |
      (spec.crc === true ? 0 : 1),
    (bitrateIndex << 4) | (rateIndex << 2) | (padding << 1),
    (spec.mode ?? 0) << 6,
  ];
  const size = version === 1 ? 144 : 72;
  return {
    bytes,
    length: Math.floor((size * kbps * 1000) / hz) + padding,
  };
}

/** One frame: its header, and zeros. */
export function frame(spec: FrameSpec = {}): Uint8Array {
  const { bytes, length } = header(spec);
  const out = new Uint8Array(length);
  out.set(bytes);
  return out;
}

/** `count` frames of one format, one after another. */
export function frames(count: number, spec: FrameSpec = {}): Uint8Array {
  return join(Array.from({ length: count }, () => frame(spec)));
}

/** The pieces of bytes, end to end. */
export function join(pieces: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(pieces.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const piece of pieces) {
    out.set(piece, at);
    at += piece.length;
  }
  return out;
}

/** An ID3v2 tag with `body` bytes of text, and a footer when `footer` is true. */
export function id3v2(body: number, footer = false): Uint8Array {
  const size = [
    (body >> 21) & 0x7f,
    (body >> 14) & 0x7f,
    (body >> 7) & 0x7f,
    body & 0x7f,
  ];
  const head = [0x49, 0x44, 0x33, 4, 0, footer ? 0x10 : 0, ...size];
  const out = new Uint8Array(10 + body + (footer ? 10 : 0));
  out.set(head);
  out.fill(0x41, 10, 10 + body);
  return out;
}

/** A Xing, Info or VBRI frame: a frame that holds a tag in place of sound. */
export function infoFrame(
  tag: "Xing" | "Info" | "VBRI",
  spec: FrameSpec = {},
): Uint8Array {
  const out = frame(spec);
  const version = spec.version ?? 1;
  const mono = (spec.mode ?? 0) === 3;
  const sideInfo = version === 1 ? (mono ? 17 : 32) : mono ? 9 : 17;
  const at = tag === "VBRI" ? 36 : 4 + (spec.crc === true ? 2 : 0) + sideInfo;
  out.set(Buffer.from(tag, "latin1"), at);
  return out;
}

/** An ID3v1 tag: 128 bytes that start with `TAG`. */
export function id3v1(): Uint8Array {
  const out = new Uint8Array(128);
  out.set([0x54, 0x41, 0x47]);
  return out;
}
