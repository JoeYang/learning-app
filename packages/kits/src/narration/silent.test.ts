import { describe, expect, it } from "vitest";
import { isMp3, mp3Info } from "./mp3";
import { silentSpeaker } from "./silent";

describe("silentSpeaker", () => {
  it("makes silent MP3 sound that the narration cache accepts", async () => {
    const sound = await silentSpeaker.speak("Hello there.", "Olivia");
    expect(isMp3(sound)).toBe(true);
    expect(mp3Info(sound).frames).toBeGreaterThan(0);
  });

  it("lasts about as long as a voice takes to read the text", async () => {
    const words = Array.from({ length: 50 }, () => "word").join(" ");
    const sound = await silentSpeaker.speak(words, "Olivia");
    // 50 words at 2.5 words a second last 20 seconds, to within one frame
    expect(Math.abs(mp3Info(sound).seconds - 20)).toBeLessThanOrEqual(0.03);
  });

  it("makes at least a second, so that a short text is still a clip", async () => {
    const sound = await silentSpeaker.speak("Yes.", "Olivia");
    expect(mp3Info(sound).seconds).toBeGreaterThan(0.95);
  });

  it("does not care about the voice", async () => {
    const a = await silentSpeaker.speak("One two three.", "Olivia");
    const b = await silentSpeaker.speak("One two three.", "Matthew");
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });
});
