# Kits

`packages/kits` holds the tools that make and check study content. This follows decision 5.2 on the design page. The guide for the people and agents who write content is [content-format.md](content-format.md). This file describes the code.

## The checker (`src/check`)

`checkItem(folder)` decides whether an item folder is one that the app can use. It answers a `CheckResult`: `{ ok, problems }`. `ok` is true exactly when `problems` is empty. Each problem is a `CheckProblem`: `{ check, message }`. The checker reports every problem it finds in the part it ran, not only the first. It runs the static check first, then the screen check (see below). Only when those find nothing, and the entry is an `.html` file (a `deck` or an `html` item), does it run the item in headless Chromium. A `quiz` and a `listen` have no page to run. `checkItem(folder, options)` is exported from `@joes-learning-app/kits`: the `check-item` command and `publish_item` call it.

`check` says which part found the problem:

| `check`     | The part                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------- |
| `folder`    | the folder is missing, or is not a folder                                                                |
| `manifest`  | `manifest.json` is missing, too big, not JSON, or fails the schema                                       |
| `questions` | a question has no key (`answer`) or no reason (`why`)                                                    |
| `files`     | the folder holds something other than the manifest and the entry                                         |
| `entry`     | the entry file is missing, or a `listen` entry is not audio                                              |
| `size`      | a file is over its byte limit                                                                            |
| `urls`      | the entry points at something outside itself                                                             |
| `bridge`    | a message has an unknown bridge version, is malformed, or answers a question that is not in the manifest |
| `done`      | the item never called `study.done()` when the checker drove it                                           |
| `runtime`   | the item threw an error, or asked for an outside URL, when it ran                                        |
| `browser`   | Chromium would not start                                                                                 |
| `screen`    | the item takes more minutes than the screen of a topic that lists it allows                              |
| `topic`     | a topic file is missing, too big, not JSON, or fails the schema (the check of a topic file only)         |
| `items`     | an item of a topic has no folder (the check of a topic file only)                                        |

`CheckOptions` are all optional. `maxBytes` (default `ITEM_MAX_BYTES`, 25 MiB), `timeoutMs` (default 30 000) and `maxClicks` (default 300) set the caps. `executablePath` points at another Chromium binary. Tests use them to set small caps and to make Chromium go missing.

## The outside-URL scan (`src/check/html-scan.ts`)

`scanHtml(source, fileName)` reads the text of an `.html` entry and returns a `urls` problem for each outside URL. It does not run the page, so it cannot see an address that a script builds at run time. The headless run catches those.

An outside URL is a network address anywhere in the file: in an attribute, a style or a script. These are found:

- `http://`, `https://`, `ws://`, `wss://` and `ftp://` addresses, in any letter case;
- a protocol-relative address (`//cdn.example.com/a.js`) straight after a quote, a bracket or `=`, with a host that has a dot or is `localhost`. Base64 text holds `//` too, but never a dot, so it is not taken for a host.

These are allowed: the namespace addresses that inline svg and xhtml use (`http://www.w3.org/2000/svg`, `.../1999/xlink`, `.../1999/xhtml`, `.../1998/Math/MathML`, `.../XML/1998/namespace`, `.../2000/xmlns`). They name a vocabulary and load nothing. HTML comments are not read.

Each problem names the file and the line: `index.html:12: "https://cdn.example.com/a.js" is an outside URL. ...`. An address longer than 80 characters is cut in the message. The scan lists at most 20 problems and then says how many more there are.

## The one-file rule (`src/check/one-file.ts`)

An item runs from a `blob:` URL, so a link to another file is a link to nothing. `scanHtml` also refuses a value that points at another file. These places are read:

- the attributes `src`, `href`, `poster`, `action`, `formaction`, `srcset` and `imagesrcset`, on any tag, with or without a prefix (`xlink:href` counts as `href`);
- `data` on `<object>`;
- CSS `url()` and `@import`, in a `<style>` and in a `style` attribute.

Only a value that starts with `data:`, `blob:` or `#` is allowed. An empty value, a `mailto:` link and a relative path are refused. A network address in these places is reported once, by the outside-URL scan, not twice. The text of a `<script>` is code, not markup, so it is not read; a script that loads a file is caught by the headless run.

The reader goes through the text once, with no backtracking. It handles quoted values that hold `>`, unquoted values, any letter case, a `srcset` with a `data:` address that holds commas, and a tag, quote, comment or script that is never closed. A 10 MB `data:` value is scanned in well under a second.

## The manifest check (`src/check/manifest-check.ts`)

`checkManifest(raw)` takes the parsed JSON of `manifest.json` and answers `{ problems, manifest }`. `manifest` is set only when there is no problem. The schema in `packages/schema` decides what is valid. This turns its issues into messages. It does no file work.

- A schema issue becomes a `manifest` problem: `manifest.json: <path>: <message>`. The path is the field (`title`, `questions.0.options`), or `(whole file)`. Every issue is listed, not only the first.
- A question needs a key and a `why`. The key is `answer`: the index, from 0, of the right option. The schema words a missing one as a type error. The checker words it for an author and names the question by its place and its id: `question 2 ("obs-4") has no why. Add a "why": the reason that is shown after the answer.` These are `questions` problems. They are made for a missing or null value, a value of the wrong type, a blank `why`, and a key that is not a whole number from 0 or is past the last option. The same fault is not reported a second time from the schema. A `why` that is too long is left to the schema.
- The question check reads the raw JSON, so it still runs when another part of the manifest is wrong.

## The topic file (`src/check/topic-file.ts`)

A topic is a JSON file, `content/topics/<id>.json`. Its format is in [content-format.md](content-format.md#topics), and the schema, `topicSchema`, is in `packages/schema`. `readTopicFile(file, maxBytes)` reads one and answers `{ problems, topic }`. `topic` is set only when there is no problem. Every problem is a `topic` problem that names the file.

- The file must exist and be a regular file, so a folder or a named pipe is refused and never opened. Its size is read first, from the folder entry, and read again from the open file, so a file that grew in between is refused too. A file over `maxBytes` (default `TOPIC_MAX_BYTES` of `packages/schema`, 256 KiB, the limit that `publish_topic` and the API use too) is not parsed: `<file> is 262145 bytes. The most allowed is 262144 bytes.` The schema allows about 70 KB at the most. The limit is exact: a file of exactly 262144 bytes passes.
- A file that cannot be read gives `could not read <file>: <code>.`, for example `EACCES`. A file that does not exist says so and names a topic file as an example. A file that is not JSON says so, with the reason of the parser.
- The schema decides what is valid, and every issue becomes a problem: `<file>: <path>: <message>`. The path is the field (`screen`, `phases.1.items.0`), or `(whole file)`. Every issue is listed, not only the first.
- **The name of the file is the id of the topic.** When the schema passes, the file must be named `<id>.json`, with the id from its content. Otherwise it is one `topic` problem: `<file>: id: the id is "java-design-patterns", so the file must be named java-design-patterns.json, not other.json. Rename the file, or change the id.` `topic` is then not set. The rule is here, in `readTopicFile`, so that `check-topic`, `check-item` (which reads every `.json` file of the topics folder) and `new-item --topic` (which finds the file by the id it was given) agree. It is checked only after the schema, because before that the id is not known.

## The topic check (`src/check/check-topic.ts`)

`checkTopic(file, options)` decides whether a topic file is a good one. It answers a `CheckResult`, like `checkItem`, and is exported from `@joes-learning-app/kits`. `options.maxBytes` sets the size cap of the file (a test uses it to set a small one). It runs two parts, in this order:

1. **topic.** `readTopicFile` (above): the file, the size and the schema. When it finds a problem, the check stops there: the phases cannot be trusted, so the item folders are not looked for.
2. **items.** Every item id of every phase must have a folder. The folders are next to the `topics` folder that holds the file: for `content/topics/x.json` an item `java-observer-1` is `content/java-observer-1`. A link to a folder counts as a folder. A missing folder, a path that is a file, and a path that cannot be looked at (`could not read <path>: ELOOP.`) are each one `items` problem, in the order of the topic, and each names the phase by its place and title and the item by its id: `phase 2 ("Structure"): the item java-decorator-1 has no folder: content/java-decorator-1 does not exist. Make it with npm run new-item, or take the id out of the topic.` Only the folder is looked at, not what is in it: `check-item` checks the item.

## The screen check (`src/check/item-screen.ts`, `screen-limit.ts`)

`checkItem` runs `checkScreen(folder, manifest)` once the manifest is valid, even when the static check found other problems, and so lists them together. A topic says where it is shown first, its `screen`, and each screen has a limit in `SCREEN_MINUTES` (`screen-limit.ts`): an item in a **phone** topic takes at most **10** minutes, and an item in a **desktop** topic at most **45**. The limit is inclusive. It compares the `minutes` of the manifest with the limit.

- **Which topics.** The topics are the `.json` files in the `topics` folder next to the item's folder: for `content/x` it is `content/topics`. They are read in the order of their names. The item is the `id` of its manifest, not the name of its folder. A topic lists the item when the id is in any of its phases.
- **An item in no topic has no screen limit.** So has an item when there is no `topics` folder, or `topics` is a file (`ENOENT` and `ENOTDIR`).
- **An item in more than one topic** must meet the limit of each, so the shortest decides. Each topic that refuses it is one `screen` problem, and the message names the topic, its file and the limit: `the item takes 11 minutes, but the topic java-design-patterns (content/topics/java-design-patterns.json) is for a phone, and an item in it takes at most 10 minutes. Make the item shorter and lower minutes in manifest.json, or take it out of the topic.`
- **A topic file that cannot be used** (not JSON, fails the schema, is not a file, is too big) is a `topic` problem, as in `readTopicFile`, because the item might be in it and its limit would go unchecked. A `topics` folder that cannot be read (`could not read the topics folder <path>: EACCES.`) is a `topic` problem too.
- The headless run does not start while there is a `screen` problem.

## The static check (`src/check/static.ts`)

`checkStatic(folder, options)` runs the checks that do not run the item. It answers `{ problems, manifest, entryHtml }`. `entryHtml` is the text of an `.html` entry that was read. The headless run uses that same text, so the file is read once. It lists every fault it finds, in this order, and it checks no more after a fault that makes the next check meaningless:

1. **folder.** The path must exist and be a folder. Otherwise it stops.
2. **manifest.** `manifest.json` must be there, a regular file, at most `MANIFEST_MAX_BYTES` (256 KiB), valid JSON, and pass `checkManifest`. The size is read before the file is, so an oversize manifest is never parsed. If the manifest is not valid, the check stops: without it the entry is not known.
3. **files.** The folder holds only `manifest.json` and the entry, both regular files. A symbolic link, a subfolder, a special file and any extra file (`.DS_Store` too) are each reported by name. A quiz has no entry, so its folder holds only `manifest.json`.
4. **entry.** The file the manifest names must be there.
5. **size.** The entry is at most `maxBytes` (default `ITEM_MAX_BYTES`, 25 MiB). A file of exactly the limit passes; one byte over is refused. A file over the limit is not read, so its content is not checked.
6. **content.** A `listen` entry must start like audio: an `.mp3` with an ID3 tag or an MPEG frame, an `.m4a` with an `ftyp` box at byte 4. Only the first 12 bytes are read. An `.html` entry is read once and scanned for outside URLs and links to other files. The scan's problems are `urls` problems.

How a file is read: its size comes from the folder entry first (`lstat`), and a file over its limit is never opened. Then it is opened without following a link (`O_NOFOLLOW`), and its size is read again from the open file, so a file that grew in between is refused too. A file that cannot be read gives `could not read <name>: <code>.`, for example `EACCES`.

Files are sorted by name, so the output is the same on every machine.

## The bridge client (`src/bridge-client.ts`)

`bridgeClientScript()` returns one inline `<script>` element, as a string. An item embeds it, so the item stays one file. The script defines `window.study`, a frozen object with four calls:

| Call                                             | Posts                                                         |
| ------------------------------------------------ | ------------------------------------------------------------- |
| `study.progress({ at, of })`                     | `{ bridge: 1, type: "progress", at, of }`                     |
| `study.answer({ q, choice, correct, firstTry })` | `{ bridge: 1, type: "answer", q, choice, correct, firstTry }` |
| `study.done()`                                   | `{ bridge: 1, type: "done" }`                                 |
| `study.onStart(fn)`                              | nothing: it receives the `start` message of the app           |

**`study.onStart(fn)`.** The app posts `{ bridge: 1, type: "start", at, theme }` to the frame when it has loaded (see [schema.md](schema.md) and [app.md](app.md)). The script takes a start only when `event.source` is `window.parent` and the data has exactly the four fields of `startMessageSchema`: a known `bridge`, `type: "start"`, a whole `at` of 1 or more, and a `theme` of `"day"` or `"night"`. Anything else is ignored. It hands `fn` a new object `{ at, theme }` for each start (so a handler cannot change what another one gets), and it keeps the last start: a handler that is registered later gets it at once. A page that is not in a frame (`window.parent === window`) has no app, so each handler gets `{ at: 1, theme: "day" }` at once, and no listener is added. A `fn` that is not a function throws a `TypeError`. The call posts nothing.

The message goes to `window.parent` with the target origin `"*"`: the item runs in a frame with `sandbox="allow-scripts"` from a `blob:` URL, so its origin is opaque, and the messages hold no secret. `bridge` is `BRIDGE_VERSION` from the schema package. The script copies only the named fields, so a stray field cannot make the schema refuse a message. It does not check the values (the app and the checker do, with `bridgeMessageSchema`), and it does not catch an error: a call with no argument throws, as any script error does, and the headless run reports it.

## The message check (`src/check/messages.ts`, `src/check/findings.ts`)

`checkMessage(text, questionIds, report)` checks one message that an item posted. `text` is the message as JSON text, or `null` when it could not be written as JSON. `report(check, message)` receives each fault, always as a `bridge` problem. The schema (`bridgeMessageSchema`) decides what is valid. This words the faults for an author:

- **An unknown or missing bridge version.** `a "done" message has bridge version 2. The known versions are 1. Embed the bridge script from a template (npm run new-item) and do not write the message by hand.` The known versions are `KNOWN_BRIDGE_VERSIONS` from the schema package.
- **A malformed message.** It shows the message (cut at 100 characters) and every wrong field: `a message is malformed: {...}. at: must not be greater than of. Call study.progress(...) ...`. A message that is not an object, a type that does not exist (`type: must be "progress", "answer" or "done"`) and an extra field are all malformed. A message that could not be written as JSON (for example, one that holds a loop) is malformed too.
- **An answer for a question that is not in the manifest.** `study.answer was called for "nope", which is not a question in manifest.json. Its questions are: obs-3, obs-4.` (`The manifest has no questions.` when it has none.)

`isDone(text)` is true for a message of type `done`, whatever else is wrong with it. The checker stops driving the item at that message, and it reports the version or the field as the fault, not "never called done".

`Findings` collects what a run saw. `add(check, message)` keeps a problem once: the same fault, however often it happens, is one line. At most 30 problems are listed (`MAX_PROBLEMS`), and a last line counts the rest. `receive(text)` keeps a message and notes `done`; it keeps at most 1000 messages (`MAX_MESSAGES`) and says so once, but it still sees a `done` after the cap.

## The headless run (`src/check/headless.ts`)

`runHeadless(entryHtml, manifest, options)` runs an `.html` item in headless Chromium, as the app would, and answers a list of `CheckProblem`. It uses the `playwright` package (see [dependencies.md](dependencies.md)). The steps:

1. **Launch.** If Chromium will not start (not installed, or `executablePath` is wrong), it answers one `browser` problem: `Chromium would not start: <first line of the error>. Run "npx playwright install chromium", then check again.` The browser is always closed, in a `finally`, whatever happens. If the run itself fails for another reason, the problem is `browser` too: `the headless run failed: ...`.
2. **Host page.** The host page is a fixed string with its own script, served from `https://item-check.invalid/` through `context.route`, so this package needs no DOM types. It holds one `<iframe sandbox="allow-scripts">` and loads the item into it from a `blob:` URL. When the frame has loaded, the page posts it `{ bridge: 1, type: "start", at: 1, theme: "day" }`, as the app does for a new session, so an item that waits for `study.onStart` runs as it would in the app. The viewport is 390 x 844, the phone. The page passes a message on only when `event.source` is the item's frame, and the callback that receives it ignores any call that does not come from the page's own frame. A frame inside the item cannot speak for the item.
3. **Requests.** Every request except the host page is aborted. One that the item made is reported as a `runtime` problem: `the item asked for <url> while it ran. An item must work offline and from one file, so remove the request.` `data:` and `blob:` URLs are not requests. A web socket is reported the same way. Service workers are blocked. Chromium is also started with `--host-resolver-rules=MAP * ~NOTFOUND`, so that no host name resolves: a connection that no route sees, such as a preconnect, has nowhere to go. An item cannot reach the network from here.
4. **Click rule.** After the item has loaded, the checker clicks: on each screen, the first visible, enabled `[data-study-choice]` once, then the first visible, enabled `[data-study-next]` (an element is enabled when it has no `disabled` attribute and no `aria-disabled="true"`). It repeats this until a message of type `done` arrives. It stops with a `done` problem when it made `maxClicks` clicks (default 300), when nothing could be clicked for 2 seconds (once the item has loaded), or when `timeoutMs` (default 30 s) passed. The time cap also stops an item that loops forever: the check does not wait for the page, and the browser is closed.
5. **Messages.** Each message is turned to JSON text in the host page and checked with `checkMessage` (see above). After `study.done()` the checker waits 100 ms, then checks every message it kept. If no `done` arrived, the problem is `done`, and its text says which cap stopped the run: `study.done() was not called after 300 clicks. ...`, `... found nothing to click for 2 s. ...` or `... was not called within 30 s. ...`.
6. **Errors.** An uncaught error or an unhandled promise rejection is a `runtime` problem: `the item threw an uncaught error: <message>. Fix it, then check again.` The wait of 100 ms after `study.done()` lets an error that follows it be found too. A crash of the page is a `runtime` problem. More than 1000 messages is a `runtime` problem; the rest are not kept.

The same fault is reported once, however often it happens, and at most 30 problems are listed (see `Findings`).

## The commands (`src/cli`)

The root `package.json` has a script for each command. They run through `tsx`, so there is no build step, and they run from the repository root. `src/cli/io.ts` holds what the commands share: the `Io` type (`out(line)` and `err(line)`, so that a test can read what was printed), `consoleIo` (the terminal), and `isMain(import.meta.url)`, which is true only when the file was started as a command, so that a command runs itself and a test that imports it does not.

### `npm run check-item <folder>` (`src/cli/check-item.ts`)

`main(argv, io, check)` checks one item folder with `checkItem` and answers the exit code. `check` defaults to `checkItem`, and a test can pass another one (to make it throw, or to answer a `browser` problem).

- A pass prints `check-item: <folder>: passed` and exits **0**.
- A refusal prints one line for each problem, `FAIL <check>: <message>`, with the message folded to one line, and exits **1**.
- A usage error exits **2**: no folder, more than one folder, or an option that does not exist. It prints the reason and the usage to stderr. `--help` prints the usage and exits 0.
- An environment error exits **2**: Chromium would not start (a `browser` problem), or the check threw. A thrown error prints `check-item: error: <message>` to stderr.

A folder that does not exist is a refusal (1), with a `folder` problem, not a usage error.

### `npm run check-topic <file>` (`src/cli/check-topic.ts`)

`main(argv, io, check)` checks one topic file with `checkTopic` and answers the exit code. It works like `check-item`. `check` defaults to `checkTopic`, and a test can pass another one (to make it throw).

- A pass prints `check-topic: <file>: passed` and exits **0**.
- A refusal prints one line for each problem, `FAIL <check>: <message>` (`topic` or `items`), with the message folded to one line, and exits **1**.
- A usage error exits **2**: no file, more than one file, or an option that does not exist. It prints the reason and the usage to stderr. `--help` prints the usage and exits 0.
- An environment error exits **2**: the check threw. It prints `check-topic: error: <message>` to stderr.

A file that does not exist is a refusal (1), with a `topic` problem, not a usage error.

### `npm run new-item -- --kind deck|quiz|listen|html --id <id> [--dir <folder>] [--topic <id>]` (`src/cli/new-item.ts`)

`main(argv, io, options)` writes the files of a template (see above) into a new folder. The folder is `content/<id>` under the working folder, or `--dir`. A path that is not absolute starts at the working folder. `options` lets a test set that folder (`cwd`) and replace the function that writes a file (`write`) and the one that removes a path when a run is undone (`remove`), to make the disk fail.

It prints `new-item: wrote <folder> (a deck item, 2 files)` and `Next: edit the files, then run: npm run check-item <folder>`, and exits **0**. Everything else exits **2** and writes nothing:

- no `--kind` or no `--id`, an option that does not exist, or a stray argument (it also prints the usage);
- a kind that is not `deck`, `quiz`, `listen` or `html` (it names the four);
- an id that `slugId` from the schema refuses, with the schema's reason: `"Bad_Id" is not a valid id: must be lowercase letters and digits, joined by single hyphens.`;
- the id `topics`, or a folder (`--dir`) whose name is `topics`: that folder holds the topic files, and `check-item` would read the manifest of an item there as a topic (`"topics" is the folder of the topic files, so an item cannot be named or made there. Nothing was written. Choose another --id or --dir.`). An id such as `topics-1` is fine;
- a folder or file that exists already, with `already exists. Nothing was written.` What is in it is not touched. The folder is made with a plain `mkdir`, so two runs at the same time cannot both succeed;
- a parent folder that cannot be made (`could not make the folder <parent>: ENOTDIR.`);
- a file that cannot be written (`could not write <file>: ENOSPC. Nothing was left behind.`). The folder that was made is removed, so a half-written item is never left. The removal can fail too (`EACCES`, `EBUSY`). It never throws: every path is tried, and the message keeps the first error and then names each path that is still there, with its code, so that the author can remove it: `could not write <file>: ENOSPC. Cleanup failed too: could not remove <folder> (EACCES). Remove it by hand.` The same goes for the copy of the topic and the folder when `--topic` fails (`could not update <file>: ...`).

`--help` prints the usage and exits 0.

**`--topic <id>`** also adds the item to a topic: the id goes at the end of the last phase of `<topics folder>/<id>.json`. The topics folder is the one next to the item folder (`content/topics` for the default `content/<id>`), the same place that `check-item` and `check-topic` look. The topic id is checked with `slugId` (`"Bad_Topic" is not a valid topic id: ...`), so it cannot hold a path. The topic is read and checked first, with `planAdd` (below), and a refusal exits **2**, writes nothing and leaves the topic as it was. Then the folder is written as before, and the topic file is replaced in one step: a copy is written next to it (`<file>.<pid>.tmp`, which `check-item` does not read, because it does not end in `.json`) and moved over it. If that fails (`could not update <file>: ENOSPC. Nothing was left behind.`), the copy and the item folder are removed and the topic is as it was. The text is laid out by prettier (`formatTopic` in `src/cli/topic-add.ts`: `prettier.format` with the config that `prettier.resolveConfig` finds for the topic file, and `parser: "json"`), before anything is written, so the file passes `prettier --check` and `npm run lint` after `new-item`. Prettier puts the ids of a phase on one line when they fit in 80 columns. A hand layout of the topic is replaced by prettier's. If the config cannot be read, it is a refusal that writes nothing (`could not lay out <file> with prettier: ...`). The file is not locked, so do not run two `new-item --topic` at once. After `wrote ...` it prints `new-item: added <id> to the last phase ("<title>") of the topic <topic> (<file>)`. **It does not change `version` of the topic.** A published topic is a versioned record, so the author raises `version` by hand, in the topic file, before publishing a topic that now lists one more item. When the topic is above version 1, it prints one more line to remind the author: `new-item: note: the topic is at version 3, and new-item does not raise it. Raise "version" by hand before you publish the changed topic.`

### The topic plan of `new-item` (`src/cli/topic-add.ts`)

`planAdd(file, shownFile, topicId, itemId)` decides whether `new-item --topic` can add an item to a topic, and writes nothing. `file` is the topic file and `shownFile` is the same path as the author reads it, for messages. It answers `{ plan: { next, phase } }`, the topic as it will be (the id at the end of the last phase) and the title of that phase, or `{ refusal }`, the lines of a refusal. Each says `Nothing was written.`, and a refusal is for:

- a topic that does not exist: `there is no topic "x": content/topics/x.json does not exist. Nothing was written. Make the topic file first, or leave out --topic.`;
- a topic file that is not good: its problems, as `readTopicFile` words them, and `the topic file is not good. Nothing was written. Run npm run check-topic <file> and fix it.`;
- a topic that lists the id already, in any phase: `the topic x lists y already (phase 2, "Structure"). ...` The folder of the item may be missing, and then the author leaves out `--topic` to make it alone;
- a last phase that has 50 items already, the most the schema allows (`LIMITS.phaseItemsMax`). A last phase with 49 takes the 50th, and an earlier phase may be full.

### `npm run build-item <source.ts> [-- --out <folder>] [--cache <folder>] [--silent]` (`src/cli/build-item.ts`)

`main(argv, io, deps)` builds a narrated deck or a listen from a TypeScript source and answers the exit code. It parses its arguments with `parseArgs` from `node:util`. `deps` lets a test set the environment (`env`), the working folder (`cwd`), `fetch` and `sleep` for the owner API, `load` (the function that imports the source) and `check` (the checker). The source is a module whose default export is a deck (it has `slides`) or a listen (it has `chapters`), such as `content/src/<id>.ts`; the folder is `content/<id>`, or `--out`. A deck is built in the look of the topic that lists it, found in the `topics` folder next to that folder (`content/topics`, or the one next to `--out`).

The order is: parse the arguments; load the source; validate it (`validateDeck` or `validateListen`), which needs no site, so an author sees every content problem first; make the speaker; then `buildItem`. On success it prints one line, `build-item: <folder>  <size> MB  <n> slides  <n> min  (<n> spoken, <n> from the cache)`, and exits **0**.

- **Exit 1:** the source has problems, or the checker refused the item. It prints one `FAIL <where>: <message>` line for each problem (`where` is `slide 3`, `check question 2`, `chapter 2`, `question 1` or `check urls`) to stdout. A `MarkupError` thrown while the source loads (a ragged table, an unknown environment) is one `FAIL markup:` line.
- **Exit 2:** a usage or environment error, which is printed to stderr as `build-item: error: <message>`: no source, two sources, an option that does not exist, `--silent` without `--out`, a source that cannot be loaded, a module with no deck or listen, a variable that is not set (every missing one is named), the site that did not answer after the tries or refused the passcode or the token, a fault of the disk, and Chromium that would not start (a `check browser` problem, which prints as a `FAIL` line, with exit 2).
- **The engine** of the source picks the speaker. With no `engine`, or `polly`, it is the owner API client, from the `STUDY_*` variables, as before. With `engine: "edge-tts"` it is `edgeTtsSpeaker`, which needs no variable and makes no owner API request; `deps.run` lets a test give a fake process runner. A missing `uvx` is exit 2 (`uvx was not found. Install uv ...`). The voice is checked against the list of the engine by `validateDeck` and `validateListen` (`voiceProblems(voice, where, engine)` in `src/narration/rules.ts`), before any speech.
- **`--silent`** uses `silentSpeaker` (`src/narration/silent.ts`): silence as long as a voice would read the text. It makes no request, so it needs no variable, and it warns that the item has no narration and is not for publishing. It needs `--out`, so that such an item is never written to `content/`, and it refuses `--cache`: it builds in a cache folder of its own that it removes, so silence is never read as speech by a later build.
- **No secret is printed.** The messages come from the owner client, which hides the passcode, the token and every cookie value (see above).

## The templates (`src/templates`)

`templateFiles(kind, id)` answers the files of a new item as a map from file name to content: `manifest.json`, and the entry for every kind except a quiz. Each folder passes `check-item` as it is, and the tests check that for every kind. The id is not checked here (the caller checks it with the schema). A kind that does not exist throws `unknown kind "slides". The kinds are deck, quiz, listen, html.`, and so does the name of an object property such as `constructor`.

The manifest has the id, `version: 1`, a title made from the id (`try-deck` becomes `Try deck`), the track `My track` and 5 minutes. The author changes these. Each kind:

- **deck** (`deck.ts`): `index.html`, a small deck of three slides, made by hand: an introduction, one question and a close. It posts nothing until the app has started it: `study.onStart` sets `data-theme` (`day` or `night`) on the root, shows the slide `at` (the last slide when `at` is past the end), and calls `study.progress({ at, of })` for it. It calls `study.progress` for each slide after that. A deck that is opened outside the app starts at slide 1 in the day theme. The question slide has one `[data-study-choice]` button for each option, and on a click it calls `study.answer({ q: "q-1", choice, correct, firstTry })` for the question that is in the manifest, shows the `why`, and enables its next button. Each slide has a `[data-study-next]` button. The one on the last slide calls `study.done()`. The question text in the page and in the manifest come from the same source, and the tests check that. The deck builder (T-10) is a different tool: this is a hand-made starter.
- **quiz** (`quiz.ts`): `manifest.json` only, with two sample questions, `q-1` and `q-2`. Each has a prompt, options, a key (`answer`, the index of the right option) and a `why`.
- **html** (`html.ts`): `index.html`, a page with a Finish button. The button has `data-study-next`. The page calls `study.progress({ at: 1, of: 1 })` when the app starts it (`study.onStart`) and, on the click, `study.done()`. It embeds `bridgeClientScript()`.
- **listen** (`listen.ts`): `audio.mp3`, a silent MP3 of about one second that `silent-mp3.ts` makes in code, so that no binary is kept in git. It is 39 frames of 417 bytes: each one a header (`FF FB 90 00`: MPEG-1 Layer III, 128 kbit/s, 44.1 kHz, stereo) and zeros.

`common.ts` holds the parts they share: the type `ItemFiles`, the two sample questions, `titleFromId`, `manifestText` and `escapeHtml`.

## The project skill (`.claude/skills/make-study-item`)

`SKILL.md` is a Claude Code project skill. A Claude Code session started in this repository lists it, and loads it when it is asked to make or change an item under `content/`. Its description says that. The body tells the session to:

1. read [content-format.md](content-format.md);
2. start from a template with `npm run new-item -- --kind <kind> --id <id>` (with `--topic <topic>` to add it to a topic), or, for a narrated deck or a listen, from a sample in `src/samples` with `npm run build-item content/src/<id>.ts` (it must exit 0);
3. keep the bridge script and the one-file rule, give every question a key and a `why`, and give every screen of a deck or html item a `[data-study-next]` button;
4. keep the `minutes` of the item inside the limit of the topic that lists it (10 for a phone topic, 45 for a desktop topic); check a topic file that it changes with `npm run check-topic`;
5. run `npm run check-item content/<id>` until it passes, and show its output before it says the item is done;
6. not change the checker, the schema or the templates to make an item pass.

`src/skill.test.ts` keeps it true: the name matches the folder, the description is set (at most 1024 characters, and it starts with `Use when`), the body names the guide and the three commands, and the guide, the three root scripts and the two samples exist.

## The builders (`src/types.ts` and the folders below)

The builders make a narrated item from a source written in TypeScript: a **deck** (one HTML file, with one narration clip for each slide but a question) or a **listen** (one MP3 with chapters). A built item is one folder with `manifest.json` and its entry, and it must pass `checkItem` before it is put in place. The command is `npm run build-item`. The guide for authors is [content-format.md](content-format.md).

`src/types.ts` holds the types that the builders share. They are exported from `@joes-learning-app/kits`.

- `Speaker` has one call, `speak(text, voice)`, that answers the bytes of an MP3. The real one is made from the owner API client; a test passes a fake; `--silent` passes one that makes silence.
- `SpeechEngine` is `"polly"` (the default) or `"edge-tts"`. `EDGE_TTS_VOICES` lists the voices of the second: `en-GB-RyanNeural` and `en-GB-ThomasNeural`. A source says its engine in the optional `engine` field; with none, the engine is `polly`.
- `DeckSource` is `{ id, version, title, track, engine?, voice?, slides, check? }`. A slide is a `TitleSlideSource` (`kind: "title"`, an `abstract`), a `ContentSlideSource` (`kind: "content"`, a `heading` and `html`) or a `QuestionSlideSource` (`kind: "question"`, a `heading`, a `figure` and a `question`). A title or teaching slide has `say`, the text that is spoken. A question slide is not spoken: its `say` is optional, and the build ignores it (sources are taking it out). A `QuestionSource` is `{ id, stem, options, answer, why, layout, beside, teaches? }`: `answer` is the index of the right option, `layout` is `stacked`, `inline` or `grid`, `beside` is `false`, `true` or `"wide"`, and `teaches` is the heading of the teaching slide that the question tests. The markup is the author's own. `check` is an optional list of `CheckQuestionSource`, the questions that no slide shows (see "Check questions" below): `{ id, stem, options, answer, why, teaches }`, the fields of a `QuestionSource` with no `layout` or `beside`, and with `teaches` required, since the question has no slide of its own to carry the link.
- `ListenSource` is `{ id, version, title, track, engine?, voice?, chapters, questions? }`. A chapter is `{ title, text }`. `questions` are the manifest's own questions, in plain text.
- `BuildProblem` is `{ where, message }`: one fault in a source, with the slide, chapter or question that it is in.
- `BuildOptions` is `{ outDir, speaker, cacheDir?, maxBytes?, check? }`, and `BuildResult` is `{ path, bytes, count, minutes, spoken, cached }`.

### The MP3 helpers (`src/narration/mp3.ts`)

These work on the bytes of MP3 sound, with no decoder. A narration clip is MPEG audio, Layer III. Its frames have a 4-byte header that gives each frame's size, so a walk over the headers gives the exact length, and shows a clip that was cut short.

- `isMp3(bytes)` is the quick check that `lesson_tts.is_mp3` makes in amanda-study: 1000 bytes or more, starting with an ID3 tag or an MPEG frame sync.
- `mp3Info(bytes)` answers `{ frames, sampleRate, channelMode, seconds }`. It reads MPEG 1, 2 and 2.5, Layer III. It skips an ID3v2 tag in front (with or without a footer), a Xing, Info or VBRI frame before the sound (which holds no sound and is not counted) and an ID3v1 tag at the end. It throws `Mp3Error` for bytes with no valid frame, a stream that is cut short inside a header or a frame, anything between or after the frames that is not a frame, Layer I and II, a free-format frame, and a stream that changes its sample rate or channel mode.
- `joinMp3(pieces)` joins clips into one stream. It keeps only the frames of sound of each clip, so the tags are dropped. It refuses a clip that `mp3Info` refuses (the message names it, `piece 2: ...`), and clips whose sample rate or channel mode differ from the first.
- `silentMp3(seconds)` (`src/templates/silent-mp3.ts`) makes silent sound of that length, to within one frame (26 ms). With no argument it still makes the 39 frames of the `listen` template. A length that is not above 0 throws a `RangeError`.

### The narration cache (`src/narration/narrate.ts`)

`narrate(texts, { speaker, voice?, cacheDir?, label? })` turns each text into a clip, one after the other, and answers `{ clips, spoken, cached }`. A `Clip` is `{ bytes, seconds }`, and `seconds` comes from `mp3Info`. `spoken` counts the clips that the speaker made in this run; `cached` counts the clips that were read from the cache. It ports `lesson_tts.narrate` from amanda-study.

- **The key** of a clip is the SHA-256 of the voice, the format (`mp3`) and the text. The file is `<key>.mp3` in the cache folder. `voice` defaults to `DEFAULT_VOICE`, the first of `SPEECH_VOICES`, which is the speech route's own default, so the default and the same name written out share a clip.
- **A cached file is used only when it is whole MP3 sound:** at most 4 MB, and `isMp3` and `mp3Info` both pass. Otherwise the text is spoken again and the file is replaced.
- **Speech that is not whole MP3 sound** (nothing, text such as a login page, a clip under 1000 bytes, a clip cut short) is refused and not cached.
- **A new clip** is written to a temp file with a name of its own (`<key>.mp3.<pid>.<uuid>.tmp`), then renamed onto its key. A reader never sees half a file. Two runs at once on the same texts leave valid files and no temp file.
- **A fault** throws `NarrationError`, and its message begins with the place from `label(index)` (`slide 3`, `chapter 2`; the default is `clip 1`): no speech was made, speech that is not MP3, or a clip that could not be saved. A temp file is never left. A cache folder that cannot be made fails first (`could not use the narration cache folder ...: ENOTDIR`), with no speech call. Clips that were spoken before a fault stay in the cache, so a retry does not pay for them again.
- **The default folder** is `.cache/narration` at the root of the repository (`DEFAULT_CACHE_DIR`). The folder `.cache/` is ignored by version control.

### The edge-tts speaker (`src/narration/edge-tts.ts`)

`edgeTtsSpeaker({ run?, sleep?, timeoutMs? })` is a `Speaker` that runs the `edge-tts` tool through `uvx`. The release is pinned in `EDGE_TTS_VERSION` (see [dependencies.md](dependencies.md)). The text of the narration is sent to Microsoft.

- The voice must be in `EDGE_TTS_VOICES`. It is checked before anything runs.
- The text is written to a file with mode 0600 in a new `mkdtemp` folder, and the command is `uvx --from edge-tts==<pin> edge-tts --voice <voice> --file <text> --write-media <mp3>`, run with `execFile` and no shell. The text is never on the command line.
- Each run has 60 seconds (`timeoutMs`), and the process is killed when they pass. A run that exits with a code other than 0, or is killed, is tried 3 times, with a wait of 1 s and then 2 s. After the third, the error says what happened the last time.
- A missing `uvx` (`ENOENT`) stops at once with `EdgeTtsError` (`missingUvx: true`), whose message says to install uv.
- The file must pass `isMp3` and `mp3Info`, or it is refused and nothing is cached.
- The temp folder is removed in a `finally`, whatever happened.

The tests give a fake `run` and make no network call.

`narrate({ engine?, voice? })` keeps the key of a Polly clip as it was (the SHA-256 of the voice, the format and the text), and puts the engine in front of the key of any other engine, so two engines never share a clip. The voice defaults to the first voice of the engine, and `narrate` answers it as `voice`. `renderDeck(source, clips, narration)` writes `narration` into the data block of the page: `{ engine, voice }`, or `"silent"` (`BuildOptions.silent`, set by `--silent`).

### The owner API client (`src/owner/client.ts`)

`ownerClient({ siteUrl, passcode, token, fetch?, sleep?, timeoutMs? })` is the part of the owner API that the builders use: the speech route. It answers `{ speech(text, voice?) }`, and `ownerSpeaker(client)` makes a `Speaker` from it. A test gives its own `fetch` and `sleep`.

- **The address** must be https, with no path, query or user name (`OwnerError` of kind `config`; the message never repeats the address).
- **Login is lazy and happens once.** The first `speech` posts `{ passcode }` as JSON to `/api/login`, with the `x-amz-content-sha256` header (the hash of the body) and `origin`. It keeps the `name=value` part of each `Set-Cookie`. A build whose clips are all in the cache makes no request at all. A refused login is kept, so the same client does not log in again and does not count another wrong try against the site's limit.
- **`speech` checks its input first.** A text that is blank or over `SPEECH_MAX_CHARS`, or a voice that is not in `SPEECH_VOICES`, is refused with no call. Then it posts `{ text, voice }` to `/api/owner/speech` with the cookies, the owner token (`OWNER_TOKEN_HEADER`) and the hash of the body. The answer is checked with `speechAnswerSchema`, decoded from base64, and must pass `isMp3`. A voice that is not named is left out of the request, so the route uses its default.
- **Every call has a timeout** (`REQUEST_TIMEOUT_MS`, 30 s), and a redirect is never followed.
- **A network fault, a timeout and an answer of 500, 502, 503 or 504 are tried again**, up to 3 tries in all (`TRIES`), after 0.5 s and then 1 s (`BACKOFF_MS`, doubled each time). A 5xx page from the edge is retried too.
- **Everything else stops at once with a plain message:** 400, 401, 403, 404, 429 and any other status; a redirect; an answer that is not JSON, which is what the gate's login page is; an answer that is not what the route documents; audio that is not MP3 sound. A wrong passcode, a wrong token and a locked address (429) each say what to check.
- **No secret in any message.** A message is made of what the client knows (a status, a system code) and of the API's own `error` text, with the passcode, the token and every cookie value replaced by `[hidden]`. An error's own text is never repeated, and no log is written.

`fromEnv(env?)` reads `STUDY_SITE_URL`, `STUDY_PASSCODE` and `STUDY_OWNER_TOKEN`. It throws an `OwnerError` that names every variable that is missing or blank, and never repeats a value.

`OwnerError` has a `kind`: `config`, `rejected` (the request was wrong), `refused` (the site would not take the passcode, the token or the cookies), `unavailable` (the site did not answer after the tries) or `unexpected` (the answer is not what the API documents).

### The deck markup helpers (`src/deck/markup.ts`)

These make the slides of a deck, ported from `lesson_common.py` in amanda-study. They are plain functions that answer a string or a slide. **The markup is the author's, as in amanda-study:** a helper puts the text it is given into the page as it is, so a slide can hold `<em>`, `<b>` or a drawing. Only `code` escapes its text.

| Helper                                                                      | Gives                                                                                                                                                |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `titleSlide(abstract, say)`                                                 | the opening slide                                                                                                                                    |
| `slide(heading, html, say)`                                                 | a teaching slide                                                                                                                                     |
| `questionSlide({ id, heading, stem, options, answer, why, ... })`           | a self-marking question, with no voice; `figure`, `layout` (`stacked`, `inline` or `grid`), `beside` (`true` or `"wide"`) and `teaches` are optional |
| `env(kind, body, { number?, title?, label?, hidden? })`                     | a Definition, Theorem, Example, Note, Warning or Solution; `label` renames the kind; `hidden` starts it hidden                                       |
| `figure(drawing, number, caption)`, `table(number, caption, columns, rows)` | a numbered figure and a numbered ruled table; a row with the wrong number of cells is refused                                                        |
| `hl(text)`, `steps(items)`, `cols(left, right, { narrow? })`                | the key-term marker, a numbered list, and two columns (`narrow` keeps the left one for an upright drawing)                                           |
| `code(text)`                                                                | text in a `<pre><code>`, with `&`, `<`, `>` and quotes escaped; lines and indent are kept                                                            |
| `visibleText(markup)`                                                       | the words a reader sees: no tags, no `<svg>`, entities decoded, white space made single; the tag of a block, an item or a cell ends a word           |

An answer that is not a whole number, a wrong option count and the like are not checked here: `validateDeck` reports them, and names the slide.

**`teaches`** names the teaching slide (made with `slide`) that a question tests, by its heading: `teaches: "The rule"`. A heading, not a number, so that a slide put in earlier does not move the link. `deckQuestions` turns it into the question's `slide` in the manifest (counted from 1, the title slide), which the app links as "Look again: slide 4". `validateDeck` refuses a `teaches` that matches no teaching slide before the question, or more than one (`slide 7: teaches "The rule", but no teaching slide before this question has that heading. ...`), so a question is never linked to a slide that comes after it. A helper throws `MarkupError` only for what it cannot make markup of: an unknown environment, a ragged table row, a `beside` that is not `true`, `false` or `"wide"`, and a layout that is not one of the three.

**Check questions.** A deck source may carry `check`, a list of questions that no slide shows. They go into the manifest after the questions of the slides, in their own order, and the app's check step asks the manifest questions that the deck did not ask (see [app.md](app.md)). So the check asks them, after any slide question that the learner skipped, and it asks at most 3 questions in all (`CHECK_MAX`): write at most 3 check questions, or the later ones are never asked. The page renders nothing for them, and the count on its last slide is of the slide questions only. Each has `teaches`, the heading of the teaching slide that it tests, and the manifest gives it that slide as `slide`. A check question comes after every slide, so `teaches` may name any teaching slide of the deck, where a slide question may name only one before it (`deckQuestions` calls `teachingSlides(slides, slides.length, heading)` for it). A heading that matches no teaching slide, or more than one, gives no `slide`, and `validateDeck` refuses it (`check question 1: teaches "The rule", but no teaching slide of the deck has that heading. ...`). The question rules (`questionProblems`) run over the slide questions and the check questions as one list, so the id must be unique across both and the key rules (in one place, longest option) count all of them. The words of a check question are not counted against the 90 of a slide, since no slide shows it.

### The snippet helper (`src/deck/snippet.ts`)

Code on a slide is taken from a source file that a test can compile. `snippet(file, name)` answers the lines between `// snippet:<name>` and `// end-snippet:<name>` in `file`, or between `# snippet:<name>` and `# end-snippet:<name>`, as Python writes comments (a message names the `#` form for a `.py` file). It takes off the indent that all the lines share, trims blank lines at both ends, and drops the marker lines of any region inside it (so a region may hold another). `listSnippets(file)` answers every region as `{ name, line, code }`, in the order of the opening markers.

Both refuse, with a `SnippetError` whose message names the file and the region: an unknown name (it lists the names the file has), a region opened twice, a region never closed, an end with no start, and an empty region (no code, or only blank lines and inner markers). The whole file is read each time, so a fault in any region is refused. A marker is a line that holds only the comment, so the same text inside a string is not a marker.

### The validation (`src/deck/validate.ts`, `src/questions.ts`, `src/narration/rules.ts`)

`validateDeck(source)` answers every problem of a deck as a list of `{ where, message }`, in the order of the slides and then the check questions: an empty list means the deck is sound. `where` is `slide 3`, `check question 2`, `questions`, `figures` or `deck`. **The build stops on any problem before it makes a speech call**, so a fault costs nothing. The rules are the ones that `validate()` makes in amanda-study:

| Rule                                                                                                                                                                                        | Where                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| the deck has slides                                                                                                                                                                         | `deck`                                                 |
| each slide has narration that is not blank                                                                                                                                                  | the slide                                              |
| narration is at most `SPEECH_MAX_CHARS` (3000) characters                                                                                                                                   | the slide                                              |
| narration holds only letters, numbers, white space and `. , ; : ? ! ' ’ " “ ” ( ) - – —` (a voice reads other symbols badly)                                                                | the slide                                              |
| a slide has at most 90 visible words (`MAX_WORDS`): its heading, abstract or figure, and a question's stem and options                                                                      | the slide                                              |
| a question has some text, a unique id that is a slug, 3 to 5 different options, an answer that is one of them, and a why; ids are unique across the slide questions and the check questions | the slide, or the check question                       |
| a question that names its teacher (`teaches`) names exactly one teaching slide before it                                                                                                    | the slide                                              |
| a check question names its teacher, and exactly one teaching slide of the whole deck has that heading (`teaches` is required; the slide may be any one)                                     | the check question                                     |
| `check` is a list                                                                                                                                                                           | `deck`                                                 |
| from 3 questions, counting the slide questions and the check questions together: the right answer is not always in one place, and is not the longest option in most questions               | `questions`                                            |
| figures are numbered 1, 2, 3 in order (`<b>Figure N</b>`)                                                                                                                                   | `figures`                                              |
| the voice is one of `SPEECH_VOICES` (`polly`) or `EDGE_TTS_VOICES` (`edge-tts`)                                                                                                             | `deck`                                                 |
| the manifest that the deck would make passes the schema: the id, version, title and track, and the size of a question's text, an option and a why                                           | `deck`, or the slide or check question of the question |

The question rules are in `src/questions.ts`, so that a listen uses them too: `questionProblems(entries, { markup })` takes the questions with the place of each, and `markup` says whether their text is markup (a deck) or plain text (a listen). The narration rules are in `src/narration/rules.ts`: `narrationProblems` and `voiceProblems`. The schema check at the end keeps out what the question rules say already, so a fault is reported once.

Unlike amanda-study, numerals in narration are allowed (the neural voices of Polly read them well), and there are no warm-ups and no rule about a child's name. A source is loaded from a file at run time, so the validators read it through `src/lenient.ts`: a missing or wrong field is a problem that names the slide, never a crash.

### The deck renderer (`src/deck/render.ts`, `deck.css`, `deck.js`)

`renderDeck(source, clips, narration?, look?)` answers `{ manifest, html }`: the manifest of the item, and its one HTML file. `clips` has one place for each slide: a `Clip` (`{ bytes, seconds }`), or `null` for a question slide, which has no sound. `buildItem` narrates only the slides that are not questions and puts each clip back in its slide's place, so a speech fault still names the slide by its place in the deck. `look` is the look of the topic that lists the deck (see "Two layouts" below). It throws `BuildError` (`src/errors.ts`, with a list of `problems`) for a deck that `validateDeck` refuses, for a number of places for clips that is not the number of slides, for a clip on a question slide or no clip on another slide (each named by its slide), for a look that is not one of the looks (`where: "deck"`), and for a manifest that the schema refuses; each issue names its slide, or its check question (`check question 2`).

**The page** holds, in this order: Preprint read whole from `.lavish/preprint.css` (its five `woff2` faces as `data:` URIs, the tokens of both themes, and the components), then `deck.css`, and the style of the look when the deck has one; the slides; the words panel; the control bar; one `<audio id="narration">`; a JSON block (`id="deck-data"`) with each slide's `say`, its clip as a `data:audio/mpeg;base64` URI and its `secs` (for a question slide: `""`, `""` and `0`), in which every `<` is written `<`; the bridge client script; and `deck.js`. It has no outside address, so it runs offline from a `blob:` URL, and `checkItem` passes it.

**A slide** is a Preprint page, 800 by 500 (or the page of its look, see "Two layouts"): a running header (the title and the track), a numbered heading (the title slide has a title block instead), the body, and a footer `Page i of n`. A question carries its id (`data-q`) and its key (`data-answer`), each choice has `data-study-choice` and its index (`data-index`), and its Solution is hidden until the question is answered. A figure sits above the question, or beside it (`cols--narrow`, or `cols` for `"wide"`). The last slide of a deck that has questions holds the first-try count.

**The controls** are Back, Listen, a meter and a clock, Read the words, 1.2× speed, Night and Next, as in amanda-study. Next carries `data-study-next`; on the last slide it reads Finish. Listen plays the clip of the slide and Next plays the clip of the next one. A slide with no sound (a question slide) plays nothing: `speak()` returns at once, the audio's `src` is removed, Listen, the meter, the clock, the speed and Read the words are hidden, the words panel closes, Next lights up, and the stage is fitted again because the bar changed. 1.2× speed sets `playbackRate` (and `defaultPlaybackRate`, so it holds from slide to slide) and keeps the pitch. The speed and the theme are remembered, in a `try`, because a sandboxed frame may block storage. At 600 px wide or less the buttons have short labels (`Read`, `1.2×`). The main button (Listen, or Next once the slide is heard) is `--blue`, as the app's main buttons are.

**Where it opens.** In a frame (`window.parent !== window`) the deck posts nothing until the app's start: `study.onStart` sets the theme of the start (`data-theme`, and the Night button's label) and shows the slide `at`, and that slide is its first `progress`. Only the first start counts, and it never takes the learner back: WebKit may fire the frame's `load` (and so the app's start) after the deck can be used, so if the learner went to another slide before the start came, the deck stays there and reports that slide. A page opened on its own has no app: it opens the slide in its address (`#3` opens slide 3) and reports at once.

**Two layouts.** `deck.js` scales the stage to the room it has (`fit`): a page of fixed size, as large as fits. The size is the size that the style gives the stage (`fit` reads it), so a look can change it: it is 800 by 500 for a deck with no look. On a phone held upright (`UPRIGHT`, `(max-width: 600px) and (orientation: portrait)`, the same query as in `deck.css`), a third of that page would be too small to read, so it does not scale: `deck.css` lays the slide out at the width of the screen, at full size, below the top of the frame. The running header keeps the title only, `cols` and `cols--narrow` stack, an `svg` and a table shrink to the width, `pre` scrolls sideways, and the deck scrolls when a slide is taller than the room (back to the top on each new slide). It follows a turn of the phone (`matchMedia` change, `resize`). Print keeps the page layout.

**Two layouts, in two looks.** A deck in a topic is built in the look of the screen of that topic. `renderDeck` names the look on the page (`<html data-look="desktop">`) and puts the style of the look (`look-<look>.css`) after `deck.css`, so a look only overrides it. Both looks keep both layouts, so a look is a fallback away from any screen: the page of the look is scaled everywhere except on a phone held upright, where the layout above takes over, because the rules of a look about the page are inside `@media not all and <UPRIGHT>`. So a desktop deck on an upright phone reads as a deck with no look does, and a phone deck on a wide screen shows the page of a phone. A deck with no look has no `data-look` and no look style: it is the deck as it was.

- **`desktop`** is a 16:9 page, 960 by 540, scaled to the room. The page is wider than 800 by 500, so a figure has room beside the text: `cols--narrow` gives its figure 320 px, not 200. Printed, a slide is a page of 960 by 540.
- **`phone`** is built for a phone held upright, where the slide is laid out at the width of the screen: its text is large (21 px where Preprint has 17 px, a heading of 28 px, the title of 34 px, a figure caption and a note of 17 px, code of 15 px), and a choice is a tap target of at least 44 px. Short slides are the author's work, and the time limit of a phone topic keeps the deck short. On any other screen, the page is a phone's: portrait, 400 by 720, with `cols` stacked, `svg` and a table shrunk to the width, and the track left out of the running header, scaled to the room in the middle of the screen. The page is small on a phone turned sideways (it is scaled to the height of the screen), so a phone deck is for a phone held upright. Printed, a slide is a page of 400 by 720.

**What `deck.js` tells the app** (see [content-format.md](content-format.md) for the rules that an author needs):

| Call             | When                                                                            |
| ---------------- | ------------------------------------------------------------------------------- |
| `study.progress` | each time a slide is shown: `{ at, of }`, from 1                                |
| `study.answer`   | each tap on a choice that is not marked yet: `{ q, choice, correct, firstTry }` |
| `study.done`     | when the learner taps Finish on the last slide, once                            |

`firstTry` is true only for the first tap on a question, right or wrong. A wrong tap puts a cross on that choice and the learner tries again; a right tap puts a tick, shows the Solution and ends the question; a tap on a marked choice, or after the question is done, posts nothing. The count on the last slide is the questions whose first tap was right.

The manifest has `kind: "deck"`, `entry: "index.html"`, the `id`, `version`, `title` and `track` of the source, `minutes` from the clips and the questions (the seconds of the clips added, plus `QUESTION_SECONDS`, 12, for each question slide, the median of the spoken prompts that question slides had before; rounded up to a whole minute, at least 1), and `questions` as plain text with their ids, keys and reasons: the questions of the slides in the order of the slides, then the check questions.

### The listen builder (`src/listen`)

A listen is one MP3 with chapters, made from a `ListenSource`: `{ id, version, title, track, voice?, chapters: [{ title, text }], questions? }`.

- `validateListen(source)` (`validate.ts`) answers every problem before anything is spoken: at least one chapter; a title and a text for each (the text has the narration rules of a slide, but is not capped as a whole, because it is cut into pieces); no single word over `SPEECH_MAX_CHARS`; the questions by the rules of `questions.ts`, named `question 2`; the voice; and what the manifest would say (the id, the title and the track, a chapter title of at most 120 characters, at most 100 chapters). Each problem names its `chapter N` or `question N`.
- `splitText(text, max = 3000)` (`split.ts`) cuts a text at the ends of sentences (`.`, `!` or `?`, with any closing quote or bracket) and packs as many sentences into a piece as fit. A sentence over the cap is cut at word breaks; a single word over the cap stays whole (it is a validation problem). The cut depends only on the text, so a rebuild finds every piece in the cache.
- `buildListen(source, { speaker, cacheDir? })` (`build-listen.ts`) validates, and stops before any speech call on a problem (`BuildError`). Then it speaks the pieces with `narrate` (a fault names `chapter N`), joins the clips with `joinMp3`, and answers `{ manifest, audio, spoken, cached }`.
- **Chapters** `[{ title, at }]` come from the lengths of the clips: the first is at 0, and each later one starts where the clips before it end (rounded to a millisecond), so the audio lasts as long as the clips together. The manifest has `kind: "listen"`, `entry: "listen.mp3"` (`LISTEN_ENTRY`), `minutes` as the length rounded up (at least 1; a listen of more than 60 minutes is refused, with its length in the message), and the `questions` of the source as they are, in plain text.

### Building an item (`src/builder/build-item.ts`)

`buildItem(source, options)` makes an item folder from a deck or a listen. `sourceKind(source)` tells which by its shape: a deck has `slides`, and a listen has `chapters`; a source that has neither is refused. `options` is `BuildOptions`: `outDir`, `speaker`, and optionally `cacheDir`, `maxBytes`, and, for a test, `check` and `writeFile`. The folder is `src/builder`, not `src/build`, because the ignore rules of the repository skip any folder that is named `build`.

It works in this order, and stops at the first fault:

1. **Validate, narrate and render**, as a deck (`validateDeck`, `narrate` with `slide N` as the place of a fault, `renderDeck`) or as a listen (`buildListen`). A content problem stops it before any speech call. A deck is rendered in the look of the topic that lists it: `deckLook(outDir, id)` (`src/builder/deck-look.ts`) reads the topic files with `readTopics`, the ones that `checkItem` reads for the same folder (the `topics` folder next to `outDir`), and answers the `screen` of the topic that lists the id. A deck in more than one topic gets `phone`, the screen with the shorter limit, as the check holds it to the shortest limit. A deck in no topic gets no look. A topic file that cannot be used, or a topics folder that cannot be read, gives no look, and the check in step 4 then refuses the item with its `check topic` problem, so nothing is written.
2. **The size.** An entry over `ITEM_MAX_BYTES` (or `maxBytes`) is refused before anything is written.
3. **Write** `manifest.json` and the entry (`index.html` or `listen.mp3`) into a new folder beside `outDir`, named `<name>.tmp-<id>`.
4. **Check** that folder with `checkItem`. A refusal is a `BuildError` whose problems are `check urls`, `check bridge` and so on.
5. **Put it in place.** The old `outDir` is renamed aside (`<name>.old-<id>`), the new folder is renamed in, and the old one is removed. If the second rename fails, the old one is put back.

A content problem, a speech fault, a check refusal and a write fault each leave the old folder as it was and no temp folder. A content problem or a check refusal throws `BuildError` (with `problems`), a speech fault throws `NarrationError`, and a fault of the disk throws `WriteError`. An `outDir` that already exists is replaced only when it is empty or has a `manifest.json`, so that a wrong `--out` can never wipe a folder that holds other things.

It answers `{ path, bytes, count, minutes, spoken, cached }`: the folder, the size of the entry, the number of slides or chapters, the `minutes` of the manifest, and the number of clips that were spoken and that were read from the cache.

### The samples (`src/samples`)

`observer-deck.ts` is a deck of 7 slides about the Observer pattern: a title slide; four teaching slides that use `env`, a figure with an inline drawing, a table, `steps`, `cols` and `code`; and two questions that mark themselves. `observer-listen.ts` is a listen of 3 chapters with 2 questions. An author copies one to `content/src/<id>.ts` and changes it. `samples.test.ts` builds both over the real owner client with a fake `fetch` (`src/testing/fake-site.ts`), and shows that they pass `checkItem`, that a second build with the same cache folder makes **no request at all** (no login and no speech), and that after one narration changes the rebuild makes exactly one speech call.

### The end-to-end test (`e2e/deck.spec.ts`)

The test runs the `build-item` command with `tsx` and `--silent` on the sample deck, into a temp folder, and imports no code of the kits. For each test, `page.route` serves a host page (`e2e/fixtures/item-host.html`) and the deck from a fake https origin. The host does what the app's host must do: it makes a `blob:` URL of the deck, sets `sandbox="allow-scripts"` on the frame before the `src`, passes its own hash on, and records a message only when `event.source` is that frame. The tests run in the four projects (Chromium and WebKit, at iPhone and desktop size) and cover Listen and Pause, Next and Back, the order of the progress messages, Read the words, the 1.2× speed (which holds after Next), Night, a wrong and a right tap (the cross, the tick, the Solution, and the first-try rule of the answer messages), the first-try count and Finish on the last slide, `#3`, no overflow of any slide with every Solution shown, the iPhone layout (the slide is whole, and each control is 44 px tall), and no error in the frame though storage is blocked.

### The end-to-end test of the looks (`e2e/deck-looks.spec.ts`)

The test runs the `build-item` command with `--silent` on the sample deck three times, each into its own `content/observer-deck`: next to a `content/topics` with a phone topic that lists it, next to one with a desktop topic that lists it, and next to one with no topic. It serves each deck in the host page of `e2e/fixtures/item-host.html`, as `deck.spec.ts` does, and imports no code of the kits. In each project it checks the look at the size of the project (390 x 844 upright, or 1280 x 720): the `data-look` of the page; the layout of a phone held upright (the stage is not scaled and the slide has the whole width), or the page of the look, scaled and whole inside the deck (a ratio of 400 / 720 for the phone look and 960 / 540 for the desktop look); and the size of the text (21 px in the phone look and a choice of at least 44 px, 17 px in the desktop look). It takes a screenshot of each look at the size of the project, and attaches it to the report: that is the four screenshots, two looks at two sizes.

In every slide of each look, with every Solution shown, nothing overflows: on a page of fixed size the body and the slide hold everything, and on a phone held upright nothing is wider than the screen. A desktop-topic deck on an upright phone (390 x 844, in every project) is whole, has no overflow, and its text is 17 px. A deck in no topic has no `data-look` and keeps the page of 800 by 500. In Chromium, `page.pdf` shows that each look prints as one page for each slide, of the size of its page. Emulated on paper of 816 px, as a browser that ignores `@page` size prints, the first slide of each look starts inside the paper.
