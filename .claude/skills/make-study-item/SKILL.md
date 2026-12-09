---
name: make-study-item
description: Use when making or changing a study item under content/ for the learning app (a deck, quiz, listen or html item). It tells you to read the content guide, start from a template with npm run new-item (or, for a narrated deck or listen, from a sample with npm run build-item), and run npm run check-item until it passes, and show its output, before you say the item is done.
---

# Make a study item

An item is a folder under `content/` that the app can use. The app accepts it only if `npm run check-item` passes on it, and publishing runs the same check.

## Steps

1. **Read the guide first**: `docs/content-format.md`. It has the manifest, the bridge, the one-file rule, the limits, the click rule and one worked example for each kind.
2. **Start from a template. Do not start from a blank page.** Run `npm run new-item -- --kind <deck|quiz|listen|html> --id <id>`. It writes `content/<id>`, and that folder already passes. To change an item that exists, edit its folder in place.
   - **To put the new item in a topic**, add `--topic <topic>`: `npm run new-item -- --kind <kind> --id <id> --topic <topic>`. It adds the id to the last phase of `content/topics/<topic>.json`, which must exist. An unknown topic is refused, and nothing is written. A topic is a file that lists items in phases: see the Topics part of the guide. To change a topic by hand, run `npm run check-topic content/topics/<topic>.json` until it passes: it checks the schema and that every item in it has a folder.
   - **A narrated deck (with a voice) or a listen is built, not written by hand.** Copy a sample, `packages/kits/src/samples/observer-deck.ts` or `observer-listen.ts`, to `content/src/<id>.ts`, and change it. Then run `npm run build-item content/src/<id>.ts`. It validates the source, speaks the narration (a clip that did not change is read from the cache), writes `content/<id>`, and runs the checker itself. It needs `STUDY_SITE_URL`, `STUDY_PASSCODE` and `STUDY_OWNER_TOKEN`. To look at a deck with no site, add `-- --silent --out <folder>`: that item has no voice, so it is not for publishing. It must exit 0. Never write the files of such an item by hand.
3. **Edit the files, and keep these rules:**
   - Keep the **bridge script**: the one inline `<script>` that defines `window.study`. Call `study.progress`, `study.answer` and `study.done`. Do not write the messages by hand.
   - Keep the **one-file rule**: the folder holds only `manifest.json` and the entry. No outside URLs. No link to another file. Put an image or a sound in as a `data:` URL.
   - Give every question a key (`answer`, the index of the right option) and a `why`.
   - Make the checker able to finish the item. On each screen it clicks the first visible, enabled `[data-study-choice]` once, then the first visible, enabled `[data-study-next]`. Every screen needs a `[data-study-next]` button, and the last one must call `study.done()`.
   - Stay under the limits: 25 MiB for the entry, 256 KiB for `manifest.json`.
   - Keep the time of an item (`minutes`) inside the limit of the topic that lists it: at most 10 minutes in a `phone` topic and at most 45 minutes in a `desktop` topic. An item that no topic lists has no such limit. `check-item` fails with a `screen` problem if it is longer. Shorten the item, or ask before you take it out of the topic. A deck is built in the look of the screen of its topic (a phone deck has short slides and large text, a desktop deck is 16:9), so put the deck in its topic before `build-item`, and build it again if the topic changes.
4. **Run `npm run check-item content/<id>`** and fix every `FAIL` line. The guide says how to fix each one. Run it again, until it passes: it must print `check-item: content/<id>: passed` and exit 0. If it exits 2 with a `browser` problem, run `npx playwright install chromium` and try again.
5. **Show its output** (the last run) before you say the item is done. Do not say done when the check failed, or when you did not run it.

## Do not

- Do not change the checker, the schema or the templates to make an item pass. If you think the checker is wrong, say so and stop.
- Do not delete a question, a `why` or the call to `study.done()` to get a pass.
