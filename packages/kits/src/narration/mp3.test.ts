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
import { Mp3Error, isMp3, mp3Info } from "./mp3";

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

  describe("refuses", () => {
    const refused = (bytes: Uint8Array) => {
      expect(() => mp3Info(bytes)).toThrow(Mp3Error);
      try {
        mp3Info(bytes);
      } catch (error) {
        return (error as Error).message;
      }
      return "";
    };

    it("nothing", () => {
      expect(refused(new Uint8Array())).toMatch(/no MP3 frame|empty/i);
    });

    it("bytes with no frame in them", () => {
      expect(refused(new Uint8Array(2000))).toMatch(
        /not a valid MP3 frame at byte 0/,
      );
    });

    it("text", () => {
      expect(refused(new TextEncoder().encode("<html>hello</html>"))).toMatch(
        /not a valid MP3 frame/,
      );
    });

    it("an ID3 tag with no frame after it", () => {
      expect(refused(id3v2(100))).toMatch(/no MP3 frame/);
    });

    it("an ID3 tag that is longer than the file", () => {
      expect(refused(id3v2(100).subarray(0, 50))).toMatch(/ID3 tag/);
    });

    it("sound that is cut short inside a frame", () => {
      const sound = frames(10);
      expect(refused(sound.subarray(0, sound.length - 10))).toMatch(
        /cut short inside the frame at byte 3753/,
      );
    });

    it("sound that is cut short inside a frame header", () => {
      const sound = frames(3);
      expect(refused(sound.subarray(0, sound.length - 414))).toMatch(
        /cut short/,
      );
    });

    it("sound that is cut at 1 byte of a frame", () => {
      expect(refused(join([frames(3), Uint8Array.from([0xff])]))).toMatch(
        /cut short/,
      );
    });

    it("garbage between frames", () => {
      const bad = join([frames(3), Uint8Array.from([1, 2, 3, 4]), frames(3)]);
      expect(refused(bad)).toMatch(/not a valid MP3 frame at byte 1251/);
    });

    it("zeros after the last frame", () => {
      expect(refused(join([frames(3), new Uint8Array(40)]))).toMatch(
        /not a valid MP3 frame at byte 1251/,
      );
    });

    it.each<[string, FrameSpec]>([
      ["Layer I", { layer: 3 }],
      ["Layer II", { layer: 2 }],
      ["the reserved layer", { layer: 0 as never }],
    ])("%s, which is not Layer III", (_name, spec) => {
      expect(refused(join([frame({ ...spec, kbps: 128 }), frames(3)]))).toMatch(
        /Layer III/,
      );
    });

    it("a free-format frame, whose size cannot be known", () => {
      const sound = join([frames(3, { bitrateIndex: 0 })]);
      expect(refused(sound)).toMatch(/free-format/);
    });

    it("the bad bitrate index 15", () => {
      expect(refused(join([frame({ bitrateIndex: 15 }), frames(3)]))).toMatch(
        /bitrate/,
      );
    });

    it("the reserved sample rate", () => {
      expect(refused(join([frame({ rateIndex: 3 }), frames(3)]))).toMatch(
        /sample rate/,
      );
    });

    it("the reserved version", () => {
      const sound = frames(5);
      sound[1] = 0xe0 | (1 << 3) | (1 << 1) | 1;
      expect(refused(sound)).toMatch(/version/);
    });

    it("a stream that changes its sample rate", () => {
      const sound = join([frames(5), frames(5, { hz: 48000 })]);
      expect(refused(sound)).toMatch(/changes from 44100 Hz to 48000 Hz/);
    });

    it("a stream that changes its channel mode", () => {
      const sound = join([frames(5), frames(5, { mode: 3 })]);
      expect(refused(sound)).toMatch(/channel mode/);
    });
  });
});
