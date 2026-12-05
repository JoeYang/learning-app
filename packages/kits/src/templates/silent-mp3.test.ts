import { describe, expect, it } from "vitest";
import { isMp3, mp3Info } from "../narration/mp3";
import { silentMp3 } from "./silent-mp3";

describe("silentMp3", () => {
  it("keeps its default: 39 frames of 417 bytes, with the same header", () => {
    const sound = silentMp3();
    expect(sound.length).toBe(39 * 417);
    expect([...sound.subarray(0, 4)]).toEqual([0xff, 0xfb, 0x90, 0x00]);
  });

  it.each([0.5, 1, 2.5, 10, 30, 60, 600])(
    "lasts %s seconds, within one frame",
    (seconds) => {
      const info = mp3Info(silentMp3(seconds));
      expect(Math.abs(info.seconds - seconds)).toBeLessThanOrEqual(
        1152 / 44100,
      );
    },
  );

  it("is sound that a decoder and the checker take for MP3", () => {
    expect(isMp3(silentMp3(0.5))).toBe(true);
  });

  it("makes at least one frame", () => {
    expect(mp3Info(silentMp3(0.001)).frames).toBe(1);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "refuses %s seconds",
    (seconds) => {
      expect(() => silentMp3(seconds)).toThrow(RangeError);
    },
  );
});
