import { listsItem, readTopics } from "../check/item-screen";
import { SCREEN_MINUTES } from "../check/screen-limit";
import type { DeckLook } from "../types";

/**
 * The look of the deck `id` that is built into the folder `outDir`: the screen of the topic that
 * lists it. The topics are the ones that `checkItem` reads for that folder, the `.json` files in
 * the `topics` folder next to it, so the build and the check agree on which topic an item is in.
 *
 * A deck in no topic has no look (`undefined`), and is built as it always was. A deck in more than
 * one topic is held to the shortest limit of their screens by the check, so it takes the look of
 * that screen: the phone, which has the shorter limit. A topic file that cannot be used, or a
 * topics folder that cannot be read, gives no look, and the check then refuses the deck and says
 * why, so that nothing is written.
 */
export async function deckLook(
  outDir: string,
  id: string,
): Promise<DeckLook | undefined> {
  const { files } = await readTopics(outDir);
  let look: DeckLook | undefined;
  for (const { read } of files) {
    const { topic } = read;
    if (topic === undefined || !listsItem(topic, id)) continue;
    if (
      look === undefined ||
      SCREEN_MINUTES[topic.screen] < SCREEN_MINUTES[look]
    ) {
      look = topic.screen;
    }
  }
  return look;
}
