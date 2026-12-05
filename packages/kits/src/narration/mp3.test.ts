import { describe, expect, it } from "vitest";
import { silentMp3 } from "../templates/silent-mp3";
import {
  frame,
  frames,
  id3v1,
  id3v2,
  infoFrame,
  join,
  type FrameSpec,
} from "../testing/mp3";
import { isMp3, mp3Info } from "./mp3";

/** The length of one frame, in seconds, for a format. */
function frameSeconds(version: 1 | 2 | 2.5, hz: number): number {
  return (version === 1 ? 1152 : 576) / hz;
}

describe("isMp3", () => {
  it("accepts sound that starts with an MPEG frame", () => {
    expect(isMp3(silentMp3(1))).toBe(true);
  });

  it("accepts sound that starts with an ID3 tag", () => {
    expect(isMp3(join([id3v2(100), frames(10)]))).toBe(true);
  });

  it("refuses fewer than 1000 bytes, as lesson_tts.is_mp3 does", () => {
    expect(isMp3(frames(2))).toBe(false); // 834 bytes
    expect(isMp3(frames(3))).toBe(true); // 1251 bytes
  });

  it("refuses 999 bytes and accepts exactly 1000", () => {
    const sound = (n: number) => {
      const out = new Uint8Array(n);
      out.set([0xff, 0xfb]);
      return out;
    };
    expect(isMp3(sound(999))).toBe(false);
    expect(isMp3(sound(1000))).toBe(true);
  });

  it.each([
    ["nothing", new Uint8Array()],
    ["zeros", new Uint8Array(2000)],
    ["text", new TextEncoder().encode("<html>".repeat(300))],
    ["a WAV file", new Uint8Array(2000).fill(0x52)],
    [
      "a frame sync with too few bits",
      Uint8Array.from([0xff, 0xc0, ...new Array<number>(1998).fill(0)]),
    ],
  ])("refuses %s", (_name, bytes) => {
    expect(isMp3(bytes)).toBe(false);
  });
});

describe("mp3Info", () => {
  it("counts the frames of silentMp3 and gives its length", () => {
    const info = mp3Info(silentMp3());
    expect(info.frames).toBe(39);
    expect(info.sampleRate).toBe(44100);
    expect(info.seconds).toBeCloseTo((39 * 1152) / 44100, 9);
  });

  it.each<[string, FrameSpec]>([
    ["MPEG 1, 44.1 kHz, stereo", { version: 1, hz: 44100, kbps: 128 }],
    [
      "MPEG 1, 48 kHz, joint stereo",
      { version: 1, hz: 48000, kbps: 192, mode: 1 },
    ],
    ["MPEG 1, 32 kHz, mono", { version: 1, hz: 32000, kbps: 64, mode: 3 }],
    [
      "MPEG 2, 24 kHz, mono (Polly)",
      { version: 2, hz: 24000, kbps: 48, mode: 3 },
    ],
    ["MPEG 2, 22.05 kHz, stereo", { version: 2, hz: 22050, kbps: 64 }],
    ["MPEG 2, 16 kHz, mono", { version: 2, hz: 16000, kbps: 32, mode: 3 }],
    [
      "MPEG 2.5, 11.025 kHz, mono",
      { version: 2.5, hz: 11025, kbps: 16, mode: 3 },
    ],
    ["MPEG 2.5, 8 kHz, mono", { version: 2.5, hz: 8000, kbps: 16, mode: 3 }],
  ])("reads %s", (_name, spec) => {
    const info = mp3Info(frames(50, spec));
    expect(info.frames).toBe(50);
    expect(info.sampleRate).toBe(spec.hz);
    expect(info.channelMode).toBe(spec.mode ?? 0);
    expect(info.seconds).toBeCloseTo(
      50 * frameSeconds(spec.version ?? 1, spec.hz ?? 44100),
      9,
    );
  });

  it("walks frames of different sizes: padding, and a CRC", () => {
    const sound = join([
      frame({ padding: true }),
      frame(),
      frame({ crc: true }),
      frame({ padding: true, crc: true }),
    ]);
    expect(mp3Info(sound).frames).toBe(4);
  });

  it("skips an ID3v2 tag, with or without a footer", () => {
    const plain = mp3Info(join([id3v2(500), frames(10)]));
    const footed = mp3Info(join([id3v2(500, true), frames(10)]));
    expect(plain.frames).toBe(10);
    expect(footed.frames).toBe(10);
  });

  it("skips two ID3v2 tags, one after the other", () => {
    expect(mp3Info(join([id3v2(30), id3v2(200), frames(5)])).frames).toBe(5);
  });

  it("reads a tag size that needs all four of its bytes", () => {
    expect(mp3Info(join([id3v2(20_000), frames(5)])).frames).toBe(5);
  });

  it.each(["Xing", "Info", "VBRI"] as const)(
    "does not count a %s frame, which holds no sound",
    (tag) => {
      const info = mp3Info(join([infoFrame(tag), frames(20)]));
      expect(info.frames).toBe(20);
      expect(info.seconds).toBeCloseTo((20 * 1152) / 44100, 9);
    },
  );

  it("finds a Xing tag in a mono MPEG 2 frame, where it sits earlier", () => {
    const spec: FrameSpec = { version: 2, hz: 24000, kbps: 48, mode: 3 };
    expect(
      mp3Info(join([infoFrame("Xing", spec), frames(10, spec)])).frames,
    ).toBe(10);
  });

  it("accepts an ID3v1 tag at the end", () => {
    expect(mp3Info(join([frames(10), id3v1()])).frames).toBe(10);
  });

  it("reads a frame of the format that Polly sends", () => {
    const spec: FrameSpec = { version: 2, hz: 24000, kbps: 48, mode: 3 };
    const info = mp3Info(frames(100, spec));
    expect(info.sampleRate).toBe(24000);
    expect(info.seconds).toBeCloseTo(2.4, 9);
  });
});
