# Content format

This guide is for anyone, person or agent, who makes study content for the app. It follows decision 5.2 on the design page. The app accepts an item only if `npm run check-item` passes on it, and publishing runs the same check. The code that the guide describes is in [kits.md](kits.md). The schemas are in [schema.md](schema.md).

## Make an item

1. Start from a template: `npm run new-item -- --kind deck --id my-deck`. The kinds are `deck`, `quiz`, `listen` and `html`. The folder is `content/<id>`. It already passes the checker.
2. Edit the files. Keep the bridge script and the one-file rule (below).
3. Check it: `npm run check-item content/my-deck`. Fix every `FAIL` line and run it again. It must print `check-item: content/my-deck: passed` and exit with 0.

To put the new item in a topic at the same time, add `--topic <id>`: `npm run new-item -- --kind deck --id my-deck --topic java-design-patterns`. It adds the id to the last phase of `content/topics/java-design-patterns.json` (see [Topics](#topics)). A topic that does not exist is refused, and so is one that is not good, one that lists the id already, and one whose last phase has 50 items, the most allowed. A refusal writes nothing.

For a deck with a voice or a listen, do not start from a template. Write a source and build it with `npm run build-item` (see [Narrated decks and listens](#narrated-decks-and-listens)).

A Claude Code session in this repository gets these steps from the project skill `make-study-item` (`.claude/skills/make-study-item/SKILL.md`). It tells the session to read this guide, start from a template (or from a sample, for a narrated deck or listen), and run the checker or the builder, and show its output, before it says the item is done.

## An item is a folder with one or two files

```text
content/my-deck/
  manifest.json   what the item is
  index.html      the entry: the page, the audio file, or no entry at all for a quiz
```

| Kind     | Entry                | What it is                                                         |
| -------- | -------------------- | ------------------------------------------------------------------ |
| `deck`   | one `.html` file     | slides, drawn by the page. May have questions.                     |
| `html`   | one `.html` file     | any page of your own. May have questions.                          |
| `listen` | one `.mp3` or `.m4a` | audio to listen to. May have questions.                            |
| `quiz`   | none                 | questions only. The app asks them. It needs at least one question. |

The folder holds `manifest.json` and the entry and nothing else: no other file, no subfolder, no symbolic link, no `.DS_Store`. Both are regular files. By convention the folder is named after the item's `id`.

### Why one file

The app runs a deck or an html item in an `<iframe sandbox="allow-scripts">` that loads the file from a `blob:` URL. The frame has no address of its own, so it cannot find another file, and it must work offline. Everything the page needs is inside the one file: its styles, its script, and its images and sounds as `data:` URLs.

## The manifest

`manifest.json` is one JSON object. These are all its fields, and every limit is checked by the schema in `packages/schema`. Text lengths count characters as JavaScript does (UTF-16 code units).

| Field       | Needed for                         | Rule                                                                                                                                                        |
| ----------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`        | all                                | a slug: lowercase letters and digits, joined by single hyphens, at most 64 characters                                                                       |
| `version`   | all                                | a whole number, 1 or more. Raise it when you change a published item                                                                                        |
| `title`     | all                                | text, not blank, at most 120 characters                                                                                                                     |
| `track`     | all                                | text, not blank, at most 60 characters. The learning track the item belongs to                                                                              |
| `kind`      | all                                | `deck`, `quiz`, `listen` or `html`                                                                                                                          |
| `minutes`   | all                                | a whole number from 1 to 60                                                                                                                                 |
| `entry`     | deck, html, listen                 | a bare file name, at most 100 characters: `.html` for deck and html, `.mp3` or `.m4a` for listen. Lowercase letters, digits, `_` and `-`. No folder, no URL |
| `questions` | quiz (required), others (optional) | 1 to 30 questions, with unique ids                                                                                                                          |

A field that is not in the table is refused. A quiz has no `entry`.

## A question needs a key and a why

| Field     | Rule                                                                                       |
| --------- | ------------------------------------------------------------------------------------------ |
| `id`      | a slug, as above. Unique in the item. A deck or html item uses it in `study.answer`        |
| `prompt`  | the question, not blank, at most 500 characters                                            |
| `options` | 2 to 6 answers, each not blank and at most 200 characters                                  |
| `answer`  | **the key**: the index, from 0, of the right option. It must be less than the option count |
| `why`     | **the reason** that is shown after the answer. Not blank, at most 500 characters           |
| `slide`   | optional: the slide of a deck that teaches the question, a whole number, 1 or more         |

Give `slide` to a question that a deck teaches. When the learner misses it, the done screen of the app links to that slide: "Look again: slide 4". A question with no `slide` shows its `why` only. In a narrated deck, which is built, give the question slide `teaches`, the heading of the slide that teaches it; the build writes the number ([kits.md](kits.md)).

**The order of the questions.** In a narrated deck the `questions` of the manifest are the questions of the slides, in the order of the slides, and then the **check questions**: the optional `check` list of the source, in its order. A check question is asked by no slide, only by the check at the end of the session (see [app.md](app.md)), so it is the way to ask a deck's learner a new question after the deck. The check asks at most 3 questions, slide questions the learner skipped first, so write at most 3. It has `id`, `stem`, `options`, `answer`, `why` and `teaches` (required: the heading of the teaching slide that it tests, which gives its `slide`), and the same rules as a slide question ([kits.md](kits.md)).

The checker words a missing or wrong key and a missing or blank `why` for an author, and names the question by its place and id: `manifest.json: question 2 ("obs-4") has no why. Add a "why": the reason that is shown after the answer.`

## Topics

A topic puts items in order. It is its own record, not a file in an item folder, and it is published on its own: an item does not change when a topic does. The app does not show one yet. A topic is a file, `content/topics/<id>.json`, next to the item folders it lists. The file is named after the `id` inside it, and a file with another name is refused. Make an item in it with `npm run new-item -- --kind <kind> --id <item> --topic <id>`, which adds the item to the last phase. It does not raise the `version` of the topic: do that by hand before you publish the changed topic. Check the file with `npm run check-topic content/topics/<id>.json` (see [The output of the check of a topic](#the-output-of-the-check-of-a-topic)). Publish it with the `publish_topic` tool of the MCP server ([mcp.md](mcp.md#how-publish_topic-works)), which reads the same file: every item it lists must be live, and in no other live topic.

A topic is one JSON object. `topicSchema` checks it, and every limit is in [schema.md](schema.md).

| Field     | Rule                                                                                         |
| --------- | -------------------------------------------------------------------------------------------- |
| `id`      | a slug, as for an item                                                                       |
| `version` | a whole number, 1 or more. Raise it when you change a published topic                        |
| `title`   | text, not blank, at most 120 characters                                                      |
| `summary` | text, not blank, at most 500 characters                                                      |
| `screen`  | `phone` or `desktop`: where the topic is shown first, and how long its items may be (below)  |
| `phases`  | 1 to 20 phases, in order. Each is `{ title, items }`: a title and 1 to 50 item ids, in order |

The `screen` sets the time limit of each item in the topic. A phone topic is short and punchy: an item takes at most 10 minutes (`minutes` in its manifest). A desktop topic is longer and academic: an item takes at most 45. The limit is inclusive, and `npm run check-item` applies it to each item that a topic lists (see the `screen` check, above). An item that is in no topic has no such limit.

An item id may appear once in the whole topic. A phase with no item, a repeated id, a `screen` that is not `phone` or `desktop` and a `version` of 0 are refused. A field that is not in the table is refused.

```json
{
  "id": "java-design-patterns",
  "version": 1,
  "title": "Java design patterns",
  "summary": "The patterns that show up in most Java code, one at a time.",
  "screen": "phone",
  "phases": [
    { "title": "Behaviour", "items": ["java-observer-1", "java-strategy-1"] },
    { "title": "Structure", "items": ["java-decorator-1"] }
  ]
}
```

## The bridge

An item tells the app what the learner does by posting messages to its parent window. The script that does this is `bridgeClientScript()` in `packages/kits`. It is one inline `<script>`, and every template already has it. Keep it in your item, unchanged, and do not write the messages by hand. It defines `window.study` with four calls:

| Call                                             | Use it                                                                                                                                                                |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `study.progress({ at, of })`                     | when the learner reaches step `at` of `of` (both whole numbers, 1 or more, `at` at most `of`)                                                                         |
| `study.answer({ q, choice, correct, firstTry })` | when the learner answers. `q` is the `id` of a question in `manifest.json`. `choice` is the index chosen, from 0 to 5. `correct` and `firstTry` are `true` or `false` |
| `study.done()`                                   | once, when the item is finished                                                                                                                                       |
| `study.onStart(fn)`                              | to learn where to open. `fn({ at, theme })` runs when the app starts the item: `at` is the step to show (1 or more), `theme` is `"day"` or `"night"`                  |

The first three calls post `{ bridge: 1, type, ...fields }`. The **bridge version** is 1, and the known bridge versions are 1. The version is in every message, not in the manifest. A message with another version, a missing field or an extra field is refused. An answer for a question that is not in the manifest is refused too.

**The start message.** The bridge has one message that goes the other way. When the frame has loaded, the app posts `{ bridge: 1, type: "start", at, theme }` to it. `at` is the step to open: 1 for a new session, and the step the learner stopped at when a session resumes. `theme` is the theme the app uses. The app takes nothing from an item until it has sent `start`, so an item must not rely on a message it posts before then. A `progress` posted before `start` is dropped. Register `study.onStart` and open the step it names: a deck shows that slide, wears the theme, and posts `study.progress` for it. `study.onStart` takes a start only from the parent window and only when it has exactly these fields. It keeps the last start, so a handler that is registered late still gets it. A page that is not in a frame has no app: its handler gets `{ at: 1, theme: "day" }` at once, so the item can be opened on its own. The checker sends the start `{ at: 1, theme: "day" }` when it runs an item. `at` may be larger than the item has steps: open the last one.

A `listen` item has no page, so it has no bridge: the app plays the file. A `quiz` has none either.

## No outside URLs

An item works offline, so it must not name or ask for anything on the network. The check reads the text of the page, and then it runs the page and blocks every request.

- A network address anywhere in the file is refused: `http://`, `https://`, `ws://`, `wss://`, `ftp://`, and a protocol-relative `//host.example/a.js`. It is found in an attribute, in a style and in a script. Each problem has the file name and the line.
- The namespace addresses of inline svg and xhtml are allowed (`http://www.w3.org/2000/svg` and the like). They load nothing.
- At run time, a request, a web socket or a service worker is blocked and reported with its address. A script that builds an address is caught this way. `data:` and `blob:` URLs are not requests, so they are fine.

## The one-file rule in the page

A value that points at another file is refused, because there is no other file to find. These places are read: the attributes `src`, `href`, `poster`, `action`, `formaction` and `srcset` on any tag, `data` on `<object>`, and CSS `url()` and `@import` in a `<style>` and in a `style` attribute. Only a value that starts with `data:`, `blob:` or `#` is allowed. An empty value, a `mailto:` link and a relative path such as `a.png` are refused.

Put an image in as `<img src="data:image/png;base64,...">`. Put a font in a `@font-face` with a `data:` URL. Link inside the page with `href="#section"`.

## Size limits

| What            | Limit                   |
| --------------- | ----------------------- |
| the entry file  | 26214400 bytes (25 MiB) |
| `manifest.json` | 262144 bytes (256 KiB)  |

The limit is exact: a file of exactly that size passes, and one byte more is refused. The size is read before the file is, so a file that is too big is never opened, parsed or scanned. Base64 makes data about a third bigger, so a `data:` audio file of 18 MB is already near the limit.

## How the checker runs the item

For a deck or an html item whose other checks pass, the checker loads the page in headless Chromium at phone size (390 x 844), in the same kind of frame as the app. It then clicks through it with a fixed rule, the **click rule**. On each screen:

1. It clicks the **first visible, enabled `[data-study-choice]`**, once. (Put `data-study-choice` on each answer button of a question.)
2. It clicks the **first visible, enabled `[data-study-next]`**. (Put `data-study-next` on the button that moves on, and on the button that finishes.)

It repeats this until the item calls `study.done()`. "Enabled" means no `disabled` attribute and no `aria-disabled="true"`. The rule has these caps, and it reports the one that stopped it:

- 300 clicks;
- 2 seconds in which nothing could be clicked, once the page has loaded;
- 30 seconds in all. This also stops a page that loops forever.

So every screen must have a visible, enabled `[data-study-next]` once the learner has answered, and the last one must lead to `study.done()`. The checker does not type, scroll, drag or use the keyboard. A `quiz` and a `listen` are not run.

## The output of check-item

`npm run check-item <folder>` prints one line for each problem, `FAIL <check>: <message>`, or `check-item: <folder>: passed`. The exit code is **0** for a pass, **1** when the item is refused, and **2** for a usage or environment error (no folder given, or Chromium would not start).

It runs the static checks and the screen check first. It runs the page only when they find nothing. Each problem has a `check` name. This is what each one means and how to fix it.

### `folder`

The path does not exist, or is not a folder (`... does not exist. Give the path of an item folder, such as content/java-observer-1.`). Fix the path.

### `manifest`

`manifest.json is missing`, `is not valid JSON`, or `manifest.json: <field>: <reason>` for each field that the schema refuses. The field is named, for example `kind`, `entry` or `questions.0.options`. Fix the field. `(whole file)` means the file is not an object.

### `questions`

`manifest.json: question 1 ("obs-3") has no key`, `has the key 5, but it has 2 options`, `has no why`, `has a blank why`. Add the `answer` (the index of the right option) or the `why`.

### `files`

`<name> is not part of the item`, or `<name> is a folder` or `a symbolic link`. Remove everything but `manifest.json` and the entry.

### `entry`

`<name> is missing`: put the file the manifest names in the folder, or fix `entry`. `<name> is not audio`: a listen entry must start like an MP3 (an ID3 tag or an MPEG frame) or an M4A (an `ftyp` box).

### `size`

`<name> is N bytes. The most allowed is 26214400 bytes (25 MiB).` Make the file smaller: compress images, shorten audio. The same message with 262144 bytes is for `manifest.json`.

### `urls`

`index.html:12: "https://cdn.example.com/a.js" is an outside URL`, or `... points at another file`. Put the content inside the file, as a `data:` URL, or remove the link.

### `bridge`

`a "done" message has bridge version 2` (use the bridge script from a template), `a message is malformed: {...}. at: must not be greater than of` (fix the call), `study.answer was called for "nope", which is not a question in manifest.json` (use an id from `questions`).

### `done`

`study.done() was not called after 300 clicks`, `... found nothing to click for 2 s`, or `... was not called within 30 s`. Read the click rule above. Give each screen a `[data-study-next]` button, and call `study.done()` on the last one.

### `runtime`

`the item threw an uncaught error: ...` (fix the error: it also covers an unhandled promise rejection and an error right after `study.done()`), `the item asked for https://... while it ran` (remove the request), `the item sent more than 1000 messages`, or `the page crashed`.

### `browser`

`Chromium would not start: ...`. Run `npx playwright install chromium`, then check again. This is an environment error, so the exit code is 2.

### `screen`

`the item takes 11 minutes, but the topic java-design-patterns (content/topics/java-design-patterns.json) is for a phone, and an item in it takes at most 10 minutes.` An item in a topic must fit the screen of the topic: at most 10 minutes for a `phone` topic, and at most 45 for a `desktop` topic. Exactly 10 and exactly 45 pass. Shorten the item and lower `minutes` in `manifest.json`, or take the item out of the topic. An item that is in no topic has no such limit. An item in two topics must fit both, so the shorter limit decides. The check reads the `.json` files of the `topics` folder next to the item folder, and a topic file that cannot be used is reported as a `topic` problem (below), because the item might be in it.

## The output of the check of a topic

`npm run check-topic <file>` checks a topic file (see [Topics](#topics)). It prints one line for each problem, `FAIL <check>: <message>`, or `check-topic: <file>: passed`. The exit code is **0** for a pass, **1** when the topic is refused, and **2** for a usage or environment error (no file given). It has two check names of its own.

### `topic`

`<file> does not exist`, `<file> is not a file`, `<file> is not valid JSON`, `<file> is N bytes. The most allowed is 262144 bytes.`, or `<file>: <field>: <reason>` for each field that the schema refuses. The field is named, for example `screen` or `phases.1.items.0`. `(whole file)` means the file is not an object. `<file>: id: the id is "x", so the file must be named x.json, not y.json`: a topic file is named after the `id` inside it, so rename the file or change the id. Fix the file or the field. `npm run check-item` reads the topic files too, to find the screen of an item, and reports a bad one with this name. It reports every fault of the schema, and it does not look for the item folders until the schema passes.

### `items`

`phase 2 ("Structure"): the item java-decorator-1 has no folder: content/java-decorator-1 does not exist.` Every item of a topic has a folder next to the `topics` folder that holds the file: for `content/topics/x.json` it is `content/<id>`. Make the item with `npm run new-item`, or take the id out of the topic.

## Code on a slide comes from `snippet()`

A narrated deck that shows code never writes the code inline. The code lives in a real source file (for Java, a `.java` file under `content/src/java`), and the slide takes it with `snippet(file, name)` from `@joes-learning-app/kits`, which answers the lines between `// snippet:<name>` and `// end-snippet:<name>` (in a Python file, `# snippet:<name>` and `# end-snippet:<name>`). So the file that a test compiles is the file that the slide shows. A region that is unknown, opened twice, never closed, ended with no start, or empty is refused with a message that names the file and the region. See [content.md](content.md) for how the content tests compile the files.

## Narrated decks and listens

A deck with a voice, or a listen, is **built**, not written by hand. You write a source in TypeScript, and the `build-item` command makes the item folder from it: the narration is spoken (or read from a cache), the page or the audio file is made, and the folder must pass the checker before it is put in place. The code is described in [kits.md](kits.md).

1. Copy a sample to `content/src/<id>.ts`: `packages/kits/src/samples/observer-deck.ts` for a deck, or `packages/kits/src/samples/observer-listen.ts` for a listen. Change the `id`, the text and the questions.
2. Build it: `npm run build-item content/src/<id>.ts`. The item is written to `content/<id>`. Use `-- --out <folder>` to put it somewhere else, and `-- --cache <folder>` to keep the spoken clips somewhere else (the default is `.cache/narration`, which version control ignores).
3. The build checks the source first, and **stops before any speech call** on a problem, so a fault costs nothing. Each problem is one line, `FAIL <where>: <message>`, and `<where>` names the slide, chapter or question. Fix every line and run it again.

**The speech engine.** A source may say `engine: "polly"` (the default: with no `engine`, the build is what it always was) or `engine: "edge-tts"`. The voice must be one of the engine's own: a Polly voice (`SPEECH_VOICES`) for `polly`, and `en-GB-RyanNeural` or `en-GB-ThomasNeural` (`EDGE_TTS_VOICES`) for `edge-tts`. A voice of the other engine is refused before any speech. The `edge-tts` engine makes no owner API request and needs no `STUDY_*` variable: it runs the `edge-tts` tool through `uvx`, so [uv](https://docs.astral.sh/uv/) must be installed (a missing `uvx` is exit 2, with a message that says so). **The narration text is sent to Microsoft**, because `edge-tts` is an unofficial client of the Edge read-aloud service. The built deck says who spoke it in its data block: `"narration": {"engine": "edge-tts", "voice": "en-GB-RyanNeural"}`, or `"silent"` for a `--silent` build.

With the `polly` engine, speech comes from the owner API of the site, so the command needs three environment variables: `STUDY_SITE_URL` (an https address), `STUDY_PASSCODE` and `STUDY_OWNER_TOKEN`. It names each one that is missing. It logs in only when a clip must be spoken, so a rebuild in which no text changed makes no request at all: a clip is kept in the cache by the SHA-256 of its voice, its format and its text, and only a changed text is spoken again. No message or log holds the passcode, the token or a cookie.

`--silent --out <folder>` makes silence in place of speech. It needs no site, no passcode and no cost, and it is for looking at the layout and the controls. It needs `--out`, so that an item with no narration is never written to `content/`, and it warns that the item is not for publishing.

The exit code is **0** when the item is built and passes the checker, **1** for a source with problems or a checker refusal, and **2** for a usage or environment error: no source, a module that has no deck or listen as its default export, a missing variable, a site that did not answer after three tries, or Chromium that would not start.

### The rules of a deck

A deck is a `DeckSource`: `{ id, version, title, track, engine?, voice?, slides, check? }`. A slide is a title slide, a teaching slide or a question slide, made with the helpers `titleSlide`, `slide` and `questionSlide`. The helpers `env`, `figure`, `table`, `hl`, `steps`, `cols` and `code` make the markup of a slide. The markup is yours: only `code` escapes its text. Each title slide and teaching slide has `say`, the text that the voice reads, which is not the text on the slide. **A question slide has no `say` and no voice**: the learner reads it, so its stem, options and figure must hold every fact the question needs. (A `say` still left on a question slide is ignored, and not checked, while the sources are converted.) A deck's `minutes` is the length of its narration plus 12 seconds for each question slide, rounded up to a whole minute. The build refuses a deck in which:

- there are no slides, or a title or teaching slide has blank `say`;
- `say` is over 3000 characters, or has a symbol that a voice reads badly: use letters, numbers, spaces and `. , ; : ? ! ' ’ " “ ” ( ) - – —` only;
- a slide has more than 90 visible words;
- a question, on a slide or in `check`, has no text, or no unique id (a slug; an id is unique across both), or fewer than 3 or more than 5 different options, or an `answer` that is not one of them, or no `why`;
- a question that names the slide that teaches it (`teaches`) names none or several teaching slides before it, or a check question names none or several teaching slides of the deck (a check question must name one);
- with 3 or more questions, counting the slide questions and the check questions together, the right answer is always in one place, or is the longest option in most questions;
- the figures are not numbered 1, 2, 3 in order;
- the `engine` is not `polly` or `edge-tts`, or the `voice` is not one of the voices of that engine.

### The rules a deck keeps with the app

The deck reports to the app through the bridge ([The bridge](#the-bridge)), in a frame with no storage:

- `study.progress({ at, of })` for each slide that is shown, from 1;
- `study.answer({ q, choice, correct, firstTry })` for each tap on a choice that is not marked yet. `firstTry` is true only for the first tap on a question, right or wrong. A wrong tap shows a cross and the learner tries again. A right tap shows a tick and the Solution, and ends the question: a tap after that posts nothing;
- `study.done()` once, when the learner taps Finish on the last slide. Next carries `[data-study-next]`, and the choices carry `[data-study-choice]`, so the checker can finish the item;
- in a frame, the deck posts nothing until the app's start (`study.onStart`). It then opens the slide that the start names (a resume, or Look again) and takes the app's theme. A deck opened on its own, outside a frame, opens the slide in its address (`#3` opens slide 3).

The controls are Back, Listen, Read the words, 1.2× speed, Night and Next, as in the decks of amanda-study. The last slide of a deck with questions shows how many were right at the first try.

A deck has two layouts, and an author writes one source for both. On a screen that is wide, or a phone turned sideways, each slide is a fixed page, scaled to fit. On a phone held upright (600 px wide or less, portrait), the slide is laid out at the width of the screen instead, with its text at full size: two columns stack, a figure or a table shrinks to the width, code scrolls sideways in its box, and a slide taller than the screen scrolls.

The page, and the text on it, follow the **look** of the topic that lists the deck. The build reads the topic files in the `topics` folder next to the deck's folder (`content/topics`), and takes the screen of the topic that lists the deck id, so list the deck in its topic before you build it, and build it again if you move it to another topic. A deck in a **phone** topic is built for a phone held upright: short slides, with large text (21 px, and a tap target of at least 44 px for each choice). Its page, on a wider screen, is a portrait page of 400 by 720. A deck in a **desktop** topic is built for a 16:9 page of 960 by 540, with room for figures, and it is laid out for a phone as above. A deck in more than one topic gets the phone look, and a deck in no topic gets the page of 800 by 500, as a deck always had. So keep a slide to what fits its page, and let the phone layout take care of itself.

### The rules of a listen

A listen is a `ListenSource`: `{ id, version, title, track, engine?, voice?, chapters: [{ title, text }], questions? }`. It has at least one chapter, and each chapter has a title and text. A long chapter is cut at the ends of sentences into pieces that the voice takes, and the pieces are joined into **one MP3**, `listen.mp3`. The manifest has `chapters: [{ title, at }]`, in which `at` is the second where the chapter starts: the first is at 0, and each later one starts where the clips before it end. The schema refuses chapters that are out of order, and refuses `chapters` on any other kind. A listen of more than 60 minutes is refused. The `questions` are plain text and follow the rules of a deck's questions.

## Worked examples

Each example is what `npm run new-item -- --kind <kind> --id my-<kind>` writes. The tests keep them equal to the templates.

### A quiz

`manifest.json` only. The app asks the questions.

```json manifest quiz
{
  "id": "my-quiz",
  "version": 1,
  "title": "My quiz",
  "track": "My track",
  "minutes": 5,
  "kind": "quiz",
  "questions": [
    {
      "id": "q-1",
      "prompt": "Who is told when the subject changes?",
      "options": ["The observers", "The subject", "Nobody"],
      "answer": 0,
      "why": "The subject keeps a list of observers and tells each one when it changes."
    },
    {
      "id": "q-2",
      "prompt": "What does an observer do when it is told?",
      "options": [
        "It asks the subject for the new state",
        "It deletes the subject"
      ],
      "answer": 0,
      "why": "The observer reads the new state from the subject, or from the message it was sent."
    }
  ]
}
```

### A listen item

`manifest.json` and `audio.mp3` (the template's file is one second of silence: replace it with your recording, and keep the name or change `entry`).

```json manifest listen
{
  "id": "my-listen",
  "version": 1,
  "title": "My listen",
  "track": "My track",
  "minutes": 5,
  "kind": "listen",
  "entry": "audio.mp3"
}
```

### An html item

`manifest.json` and `index.html`. The page has the bridge script, one step of progress (sent when the app starts the page, with `study.onStart`), and a Finish button that has `data-study-next` and calls `study.done()`.

```json manifest html
{
  "id": "my-html",
  "version": 1,
  "title": "My html",
  "track": "My track",
  "minutes": 5,
  "kind": "html",
  "entry": "index.html"
}
```

The whole `index.html`. The comment stands for the bridge script, which is one inline `<script>` that the template writes in for you:

```text entry html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>My html</title>
<style>
  body { font: 18px/1.5 system-ui, sans-serif; margin: 0; padding: 24px; }
  button { font: inherit; padding: 12px 20px; }
</style>
</head>
<body>
<main>
  <h1>My html</h1>
  <p>Replace this page with your lesson. Keep everything in this one file.</p>
  <button type="button" id="finish" data-study-next>Finish</button>
</main>
<!-- the bridge script: bridgeClientScript() -->
<script>
  study.onStart(function () {
    study.progress({ at: 1, of: 1 });
  });
  document.getElementById("finish").addEventListener("click", function () {
    study.done();
  });
</script>
</body>
</html>
```

### A deck

`manifest.json` and `index.html`: three slides, made by hand. Its manifest has one question, `q-1`, which the page asks on slide 2.

```json manifest deck
{
  "id": "my-deck",
  "version": 1,
  "title": "My deck",
  "track": "My track",
  "minutes": 5,
  "kind": "deck",
  "entry": "index.html",
  "questions": [
    {
      "id": "q-1",
      "prompt": "Who is told when the subject changes?",
      "options": ["The observers", "The subject", "Nobody"],
      "answer": 0,
      "why": "The subject keeps a list of observers and tells each one when it changes."
    }
  ]
}
```

Slide 2 has one `[data-study-choice]` button for each option, and a next button that stays disabled until the learner has answered. Every slide has a `[data-study-next]` button:

```text excerpt deck
  <section data-slide hidden>
    <h2>Who is told when the subject changes?</h2>
    <div id="choices">
      <button type="button" data-study-choice data-index="0">The observers</button>
      <button type="button" data-study-choice data-index="1">The subject</button>
      <button type="button" data-study-choice data-index="2">Nobody</button>
    </div>
    <p id="feedback" hidden></p>
    <button type="button" id="after-answer" data-study-next disabled>Next</button>
  </section>
```

The script reports progress when a slide is shown, and calls `study.done()` from the next button of the last slide:

```text excerpt deck
  function show(index) {
    current = index;
    slides.forEach(function (slide, i) {
      slide.hidden = i !== index;
    });
    study.progress({ at: index + 1, of: slides.length });
  }

  document.querySelectorAll("[data-study-next]").forEach(function (button) {
    button.addEventListener("click", function () {
      if (current === slides.length - 1) {
        study.done();
      } else {
        show(current + 1);
      }
    });
  });
```

A click on a choice answers the question that is in the manifest:

```text excerpt deck
      study.answer({ q: QUESTION.id, choice: choice, correct: correct, firstTry: true });
```

The deck waits for the app to say where to open. Until `study.onStart` runs, it posts nothing:

```text excerpt deck
  study.onStart(function (start) {
    document.documentElement.setAttribute("data-theme", start.theme);
    show(Math.min(start.at, slides.length) - 1);
  });
```
