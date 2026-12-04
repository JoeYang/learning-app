import { describe, expect, it } from "vitest";
import { makeWav, maxSeconds, sampleRate } from "./wav";

const ascii = (bytes: Uint8Array, from: number, length: number) =>
  String.fromCharCode(...bytes.subarray(from, from + length));

function header(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    riff: ascii(bytes, 0, 4),
    riffSize: view.getUint32(4, true),
    wave: ascii(bytes, 8, 4),
    fmt: ascii(bytes, 12, 4),
    fmtSize: view.getUint32(16, true),
    format: view.getUint16(20, true),
    channels: view.getUint16(22, true),
    rate: view.getUint32(24, true),
    byteRate: view.getUint32(28, true),
    blockAlign: view.getUint16(32, true),
    bits: view.getUint16(34, true),
    data: ascii(bytes, 36, 4),
    dataSize: view.getUint32(40, true),
  };
}

/** The sample at a time, as its distance from the middle of the 8-bit range. */
const level = (bytes: Uint8Array, seconds: number) =>
  (bytes[44 + Math.round(seconds * sampleRate)] ?? 128) - 128;

/** The loudest sample between two times. */
function loudest(bytes: Uint8Array, from: number, to: number): number {
  let top = 0;
  for (let t = from; t < to; t += 1 / sampleRate) {
    top = Math.max(top, Math.abs(level(bytes, t)));
  }
  return top;
}

/** How many times the sound crosses the middle between two times. */
function crossings(bytes: Uint8Array, from: number, to: number): number {
  let count = 0;
  let before = level(bytes, from) >= 0;
  for (let t = from; t < to; t += 1 / sampleRate) {
    const now = level(bytes, t) >= 0;
    if (now !== before) {
      count += 1;
    }
    before = now;
  }
  return count;
}

describe("makeWav: the file", () => {
  it("is a PCM WAV: 8 kHz, 8 bits, one channel", () => {
    const found = header(makeWav(3));
    expect(found).toEqual({
      riff: "RIFF",
      riffSize: 36 + 24_000,
      wave: "WAVE",
      fmt: "fmt ",
      fmtSize: 16,
      format: 1,
      channels: 1,
      rate: 8000,
      byteRate: 8000,
      blockAlign: 1,
      bits: 8,
      data: "data",
      dataSize: 24_000,
    });
  });

  it("is 44 bytes of header and one byte for each sample", () => {
    expect(makeWav(3)).toHaveLength(44 + 3 * 8000);
    expect(makeWav(180)).toHaveLength(44 + 180 * 8000);
  });

  it("gives the same bytes on every run", () => {
    expect(makeWav(12)).toEqual(makeWav(12));
  });

  it("rounds a length that is not a whole number of samples, and keeps one sample at least", () => {
    expect(header(makeWav(0.5)).dataSize).toBe(4000);
    expect(header(makeWav(0.00001)).dataSize).toBe(1);
  });

  it("pads an odd number of samples to an even size, as RIFF needs, without counting the pad", () => {
    const bytes = makeWav(0.000125);
    const found = header(bytes);
    expect(found.dataSize).toBe(1);
    expect(bytes).toHaveLength(46);
    expect(found.riffSize).toBe(bytes.length - 8);
    expect(bytes[45]).toBe(0);
  });

  it("accepts the longest length, 20 minutes", () => {
    const bytes = makeWav(maxSeconds);
    expect(maxSeconds).toBe(1200);
    expect(bytes).toHaveLength(44 + 1200 * 8000);
    expect(header(bytes).dataSize).toBe(9_600_000);
  });
});

describe("makeWav: refuses a length that cannot be used", () => {
  it.each([
    ["zero", 0],
    ["negative", -1],
    ["not a number", Number.NaN],
    ["infinite", Number.POSITIVE_INFINITY],
    ["negative infinity", Number.NEGATIVE_INFINITY],
    ["over 20 minutes", 1200.5],
    ["far over 20 minutes", 100_000],
  ])("%s", (_name, seconds) => {
    expect(() => makeWav(seconds)).toThrow(/length/);
  });

  it("says what the length may be", () => {
    expect(() => makeWav(2000)).toThrow(/more than 0 and at most 1200/);
  });
});

describe("makeWav: the sound", () => {
  const bytes = makeWav(30);

  it("has a beep in the first moments of every second, louder than the tone", () => {
    for (const second of [0, 1, 2, 7, 19, 29]) {
      expect(loudest(bytes, second, second + 0.08)).toBeGreaterThan(80);
      expect(loudest(bytes, second + 0.15, second + 0.95)).toBeLessThan(50);
    }
  });

  it("holds one pitch for 10 seconds, then changes it", () => {
    const here = (second: number) =>
      crossings(bytes, second + 0.2, second + 0.9);
    // Two seconds of the same 10-second block have the same pitch (within a crossing).
    expect(Math.abs(here(2) - here(6))).toBeLessThanOrEqual(1);
    expect(Math.abs(here(12) - here(16))).toBeLessThanOrEqual(1);
    // A later block is higher or lower by many crossings.
    expect(Math.abs(here(12) - here(2))).toBeGreaterThan(10);
    expect(Math.abs(here(22) - here(12))).toBeGreaterThan(10);
  });

  it("stays inside the 8-bit range and is not silent", () => {
    expect(loudest(bytes, 0, 30)).toBeGreaterThan(0);
    expect(Math.min(...bytes.subarray(44, 44 + 8000))).toBeGreaterThanOrEqual(
      0,
    );
    expect(Math.max(...bytes.subarray(44, 44 + 8000))).toBeLessThanOrEqual(255);
  });
});
