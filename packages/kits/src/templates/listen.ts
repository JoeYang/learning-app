import { manifestText, type ItemFiles } from "./common";
import { silentMp3 } from "./silent-mp3";

/** A listen item is an audio file. This one is silent: replace `audio.mp3` with your recording. */
export function listenTemplate(id: string): ItemFiles {
  return {
    "manifest.json": manifestText(id, { kind: "listen", entry: "audio.mp3" }),
    "audio.mp3": silentMp3(),
  };
}
