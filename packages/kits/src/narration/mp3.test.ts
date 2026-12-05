import { describe, expect, it } from "vitest";
import { silentMp3 } from "../templates/silent-mp3";
import { frames, id3v2, join } from "../testing/mp3";
import { isMp3 } from "./mp3";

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
