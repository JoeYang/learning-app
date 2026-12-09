import { runHeadless } from "./headless";
import { checkScreen } from "./item-screen";
import { checkStatic } from "./static";
import type { CheckOptions, CheckResult } from "./types";

/**
 * Decides whether an item folder is one that the app can use. It runs the static checks (the
 * folder, the manifest, the questions, the files, the size, the scan of an `.html` entry), and
 * the screen check: an item in a topic takes at most the minutes of the screen of the topic.
 * Only when they all pass, and the entry is an `.html` file (a deck or an html item), does it
 * also run the item in headless Chromium. A quiz and a listen have no page to run.
 *
 * It lists every problem that it finds in the part it ran, not only the first. `ok` is true
 * exactly when there is none. It is the one function that the `check-item` command and
 * `publish_item` call.
 */
export async function checkItem(
  folder: string,
  options: CheckOptions = {},
): Promise<CheckResult> {
  const { problems, manifest, entryHtml } = await checkStatic(folder, options);
  if (manifest !== undefined) {
    problems.push(...(await checkScreen(folder, manifest)));
  }
  if (
    problems.length === 0 &&
    manifest !== undefined &&
    entryHtml !== undefined
  ) {
    problems.push(...(await runHeadless(entryHtml, manifest, options)));
  }
  return { ok: problems.length === 0, problems };
}
