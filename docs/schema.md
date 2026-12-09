# Schema

`packages/schema` is the one definition of the content format and the data records. The app, the API, the MCP server and the checker import it by name (`@joes-learning-app/schema`), so they cannot drift apart. This follows decision 5.2 and Section 3 on the design page. It is written with zod (`zod` 4.6.7, see [dependencies.md](dependencies.md)). Each record has a validator (a zod schema) and a type inferred from it. Types and validators only: there is no API and no UI here.

Rules that hold for every record:

- Objects are strict. An unknown key is refused.
- A validator never changes its input. Nothing is trimmed or defaulted.
- Every text and count limit is in one constant, `LIMITS` in `src/common.ts`. A text of exactly the limit passes; one character over is refused. Lengths count characters as zod does: a Unicode code point is one character, so an emoji is one. The two limits in bytes, for the files of an item, sit beside it (see "File size limits" below).
- Only the current zod 4 API is used: `z.strictObject`, `z.uuid()`, `z.iso.datetime()` and the `error` option. No deprecated zod call is used.

## Shared pieces (`src/common.ts`)

| Name           | Rule                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `slugId`       | Lowercase letters and digits, joined by single hyphens, at most 64 (`LIMITS.slug`). No leading or trailing hyphen. For example `obs-3`.     |
| `uuid`         | A UUID (`z.uuid()`).                                                                                                                        |
| `utcTimestamp` | An ISO 8601 time in UTC that ends in `Z`, such as `2026-12-04T09:30:00.123Z`. An offset (`+10:00`), a missing `Z` or a bad date is refused. |
| bounded text   | A string of at most N characters that is not blank (not only spaces). Used for every title, prompt, option and reason.                      |

## Limits (`LIMITS`)

| Key              | Value | Used for                               |
| ---------------- | ----- | -------------------------------------- |
| `slug`           | 64    | an item id, a question id              |
| `entry`          | 100   | the entry file name                    |
| `title`          | 120   | the item title                         |
| `track`          | 60    | the track name                         |
| `prompt`         | 500   | a question prompt                      |
| `option`         | 200   | one answer option                      |
| `why`            | 500   | the reason shown after an answer       |
| `optionsMin`     | 2     | the fewest options in a question       |
| `optionsMax`     | 6     | the most options in a question         |
| `questionsMax`   | 30    | the most questions in an item          |
| `minutesMin`     | 1     | the shortest item, in minutes          |
| `minutesMax`     | 60    | the longest item, in minutes           |
| `feedWhy`        | 280   | the reason on a feed entry             |
| `warmupMax`      | 5     | the most warm-up questions on an entry |
| `feedEntriesMax` | 50    | the most entries in the feed           |
| `chaptersMax`    | 100   | the most chapters in a listen          |
| `summary`        | 500   | the summary of a topic                 |
| `phasesMax`      | 20    | the most phases in a topic             |
| `phaseItemsMax`  | 50    | the most item ids in one phase         |

## File size limits (`src/common.ts`)

These are in bytes. They are not part of any schema: a schema checks a value that is already in memory, and these limits are checked on the size of a file before the file is read.

| Name                 | Value               | Used for                                                                                                                            |
| -------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `ITEM_MAX_BYTES`     | 26 214 400 (25 MiB) | one file of an item: its entry file. A narrated deck is 5 to 20 MB.                                                                 |
| `MANIFEST_MAX_BYTES` | 262 144 (256 KiB)   | `manifest.json`. The checker reads its size first, so it never parses a manifest that is huge.                                      |
| `TOPIC_MAX_BYTES`    | 262 144 (256 KiB)   | a topic file, `content/topics/<id>.json`, and the body that publishes it: one limit for `check-topic`, `publish_topic` and the API. |

A file of exactly the limit passes; one byte over is refused. The checker in `packages/kits`, the API and the MCP server use these numbers. The largest topic the schema accepts (every text and id at its longest) is under 100 KB with two-space indents, so it fits `TOPIC_MAX_BYTES`; it does not fit the API's usual 64 KiB body, which is why the topic publish route has its own cap ([api.md](api.md)).

## Item manifest (`src/manifest.ts`)

`manifestSchema` checks `manifest.json`, the file that sits beside an item's entry file. It is a union on `kind`. Types: `Manifest`, `Question`, `ItemKind`. `ITEM_KINDS` lists the four kinds.

Fields in every kind: `id` (`slugId`), `version` (a whole number, 1 or more), `title`, `track`, `kind`, and `minutes` (a whole number, 1 to 60).

| Kind     | `entry`                                               | `questions`       |
| -------- | ----------------------------------------------------- | ----------------- |
| `deck`   | required: a bare file name ending in `.html`          | optional, 1 to 30 |
| `html`   | required: a bare file name ending in `.html`          | optional, 1 to 30 |
| `listen` | required: a bare file name ending in `.mp3` or `.m4a` | optional, 1 to 30 |
| `quiz`   | not allowed (refused as an unknown key)               | required, 1 to 30 |

A bare file name has lowercase letters, digits, `-` and `_` in its stem, one extension, at most 100 characters, and no folder, no URL and no leading dot. An optional `questions` list that is present must have 1 to 30 questions, so an empty list is refused. A question list is refused when two questions share an id.

A `listen` may also have `chapters`: the places in its audio where a player can jump to. It is a list of 1 to 100 chapters (`LIMITS.chaptersMax`). A chapter is `{ title, at }`: `title` is at most 120 characters (`LIMITS.title`) and not blank, and `at` is the second at which the chapter starts, a number that is 0 or more (a part of a second is allowed). The first chapter must start at 0, and each later one must start after the one before it, so a start that is equal or earlier is refused on its own `chapters.N.at` path. An empty list, an unknown key in a chapter, and `chapters` on any other kind are refused (the objects are strict). `chapterSchema` and the type `Chapter` are exported.

A question has `id` (`slugId`), `prompt` (at most 500), `options` (2 to 6 texts of at most 200), `answer`, `why` (at most 500) and an optional `slide`. `answer` is the key: the index of the right option, a whole number from 0 to `options.length - 1`. `why` is its reason, shown after the answer. `slide` is a whole number, 1 or more: the slide of a deck that teaches the question. The done screen of the app links a missed question to that slide ("Look again: slide 4"). A question with no `slide` has no link. Zero, a fraction, a string and `null` are refused on `questions.N.slide`.

Example:

```json
{
  "id": "java-observer-1",
  "version": 3,
  "title": "The Observer pattern, part 1",
  "track": "Java design patterns",
  "kind": "deck",
  "minutes": 10,
  "entry": "index.html",
  "questions": [
    {
      "id": "obs-3",
      "prompt": "Who is told when the subject changes?",
      "options": ["The observers", "The subject"],
      "answer": 0,
      "why": "The subject notifies every observer it holds."
    }
  ]
}
```

## Topic (`src/topic.ts`)

A topic is its own versioned record that puts items in order, so that a learner can follow a path through them. It is published on its own and an item does not change when a topic does. `topicSchema` checks one topic. Types: `Topic`, `Phase`, `Screen`. `phaseSchema` checks one phase on its own, and `SCREENS` is `["phone", "desktop"]`.

| Field     | Rule                                                                                                                              |
| --------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `id`      | A `slugId`.                                                                                                                       |
| `version` | A whole number, 1 or more. Zero, a fraction and a string are refused.                                                             |
| `title`   | Text, not blank, at most 120 (`LIMITS.title`).                                                                                    |
| `summary` | Text, not blank, at most 500 (`LIMITS.summary`).                                                                                  |
| `screen`  | `phone` or `desktop` (`SCREENS`): where the topic is shown first. A phone topic is short; a desktop topic is longer and academic. |
| `phases`  | The phases in order: 1 to 20 (`LIMITS.phasesMax`). An empty list is refused.                                                      |

A phase is `{ title, items }`. `title` is as above. `items` is the ids of its items in the order to study them: 1 to 50 `slugId`s (`LIMITS.phaseItemsMax`). A phase with no item is refused on its own `phases.N.items` path.

An item id may appear once in a topic, in one phase. A repeat, in the same phase or in a later one, is refused on the path of the repeat (`phases.1.items.0`) with a message that names the id, so an author can find it. Every repeat is named, not only the first. The schema does not know which items are published or which topic holds an item: it checks one topic alone.

The most a topic can hold is 20 phases of 50 ids, about 70 KB as JSON. The objects are strict: an unknown key is refused.

## Bridge messages (`src/bridge.ts`)

An item reports to the app with `postMessage`. `study.progress`, `study.answer` and `study.done` each post one message. `bridgeMessageSchema` checks one message. It is a union on `type`. Types: `BridgeMessage`, `ProgressMessage`, `AnswerMessage`, `DoneMessage`. The three schemas are also exported on their own.

**Bridge version.** `BRIDGE_VERSION` is `1`. `KNOWN_BRIDGE_VERSIONS` is `[1]`: the versions that the app and the checker accept. Every message carries `bridge`, a whole number from that list. A missing, non-numeric or fractional `bridge` is refused as a wrong type. A number that is not known is refused with its own message on the `bridge` path: `unknown bridge version; known versions: 1`. Changing a message later means a new version.

| `type`     | Other fields                                                                                                  | Rules                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `progress` | `at`, `of`: whole numbers, 1 or more                                                                          | `at` is not greater than `of` (refused on the `at` path)       |
| `answer`   | `q` (`slugId`: the question id), `choice` (a whole number, 0 to 5), `correct` (boolean), `firstTry` (boolean) | `q` is at most 64; `choice` is at most `LIMITS.optionsMax - 1` |
| `done`     | none                                                                                                          |                                                                |

An unknown `type`, an unknown key and input that is not an object are refused.

## The start message (`src/bridge.ts`)

The bridge has one message that goes the other way. The app posts `start` to the frame of an item when the frame has loaded, so that the item knows which slide to open and which theme to wear. `startMessageSchema` checks it, and `hostMessageSchema` is the union of the messages the app may post (only `start` for now). Types: `StartMessage`, `HostMessage`, `Theme`. `THEMES` is `["day", "night"]`.

| `type`  | Other fields                                                                                                | Rules                                                                       |
| ------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `start` | `at` (a whole number, 1 or more: the slide to show), `theme` (`day` or `night`, the theme the app is using) | `bridge` is a known version, as above. An unknown key or `type` is refused. |

`bridgeMessageSchema` does not accept `start`: an item posts progress, answers and done, and the app posts `start`. The app accepts nothing from an item until it has sent `start` (see [app.md](app.md)), so that the first `progress` of a deck cannot overwrite a saved slide before the item has been told where to open.

## Events (`src/event.ts`)

An event is one thing that happened on the phone: progress, an answer, the end of an item, or a rating. The phone keeps events in its outbox and sends them. The server stores them and adds its own time. There are two schemas, so the phone can never set the server's time. The server also stores a fifth kind, a `reset`, that no phone can send (below).

| Schema                  | What it checks                                               | Types             |
| ----------------------- | ------------------------------------------------------------ | ----------------- |
| `studyEventInputSchema` | An event as the phone sends it. It has no `received`.        | `StudyEventInput` |
| `studyEventSchema`      | An event as the server stores it: the input plus `received`. | `StudyEvent`      |

Fields, in both:

| Field      | Rule                                                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`       | A UUID, made on the phone, so that an event sent twice can be told apart from two events.                                                                             |
| `type`     | `progress`, `answer`, `done` or `rating`; a stored event may also be `reset`. The union is on this field.                                                             |
| `item`     | A `slugId`: the item the event is about.                                                                                                                              |
| `session`  | A UUID: the session the event belongs to.                                                                                                                             |
| `at`       | A `utcTimestamp`: the phone's time when it happened.                                                                                                                  |
| `received` | A `utcTimestamp`: the server's time when it arrived. Stored events only; an input that has it is refused as an unknown key, and a stored event without it is refused. |
| `data`     | An object that depends on `type` (below).                                                                                                                             |

`at` and `received` are different on purpose. An answer given in a tunnel can reach the server hours later. No order between them is enforced, because phone clocks drift.

| `type`     | `data`                                                                                                                                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `progress` | `{ at, of }` as in the bridge: whole numbers, 1 or more, `at` not greater than `of` (refused on `data.at`)                                                                                                            |
| `answer`   | `{ q, choice, correct, firstTry, step }`: the bridge answer plus `step`, one of `warmup`, `main`, `check` (`ANSWER_STEPS`; the app no longer makes `warmup`, the step of answers from before warm-ups were taken out) |
| `done`     | `{}`: no keys                                                                                                                                                                                                         |
| `rating`   | `{ rating }`: one of `too-easy`, `about-right`, `too-hard` (`RATINGS`)                                                                                                                                                |

`data` is strict. Data that does not match its `type`, an unknown key in `data`, and a `data` that is not an object are refused.

**Reset (stored only).** A `reset` is in `studyEventSchema` and not in `studyEventInputSchema`, so a phone, and so an outbox, can never send one: as input its `type` is refused, with or without `received`. The server writes it to say that the progress of its `item` starts again, one for each item of a topic that the person discards. Its `data` is `{}`: no keys. Fields, strictness and the `received` rule are those of every stored event. The events before it stay as history: the schema only gives the kind, and what a reset does to the counts is for the API.

## Feed (`src/feed.ts`)

The feed is the ranked list of sessions that Claude sets and the phone shows. `feedSchema` checks the whole list; `feedEntrySchema` checks one card. Types: `Feed`, `FeedEntry`.

| Field           | Rule                                                                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`       | A whole number, 0 or more. The schema only checks the number; the API compares versions.                                                              |
| `entries`       | A list of entries, at most 50. It may be empty. No two entries have the same `rank`, and no two have the same `item` (refused on the `entries` path). |
| `lastFetchedAt` | A `utcTimestamp`, or `null` when no phone has fetched the feed yet. The key is always present.                                                        |

An entry:

| Field    | Rule                                                                                                                                                                                         |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `item`   | A `slugId`: the item to study.                                                                                                                                                               |
| `rank`   | A whole number, 1 or more. Ranks need not be next to each other.                                                                                                                             |
| `why`    | The reason shown on the card: not blank, at most 280.                                                                                                                                        |
| `warmup` | At most 5 warm-up questions, each `{ item, q }` with both a `slugId`: the question `q` of an earlier item. It may be empty. None may come from the entry's own `item` (refused on `warmup`). |

Every object is strict: an unknown key is refused.

## API shapes (`src/api.ts`)

The shapes that the phone and the API pass to each other. The routes are in [api.md](api.md). They are here so that the API, the outbox and the feed screen use one definition.

| Name                     | Checks                                                           | Types              |
| ------------------------ | ---------------------------------------------------------------- | ------------------ |
| `eventBatchSchema`       | What the phone POSTs to send its outbox: `{ events: [...] }`.    | `EventBatch`       |
| `eventBatchAnswerSchema` | The answer: `{ stored: [...], refused: [...] }`.                 | `EventBatchAnswer` |
| `refusedEventSchema`     | One refused event inside `refused`.                              | `RefusedEvent`     |
| `itemsIndexEntrySchema`  | One published item: `{ manifest, publishedAt }`.                 | `ItemsIndexEntry`  |
| `itemsIndexSchema`       | The index of published items: `{ items: [...] }`.                | `ItemsIndex`       |
| `topicsIndexEntrySchema` | One live topic: `{ topic, publishedAt }`.                        | `TopicsIndexEntry` |
| `topicsIndexSchema`      | The list of live topics: `{ topics: [...] }`.                    | `TopicsIndex`      |
| `progressEntrySchema`    | The progress of one item: `{ item, done, lastDoneAt, resetAt }`. | `ProgressEntry`    |
| `progressIndexSchema`    | The progress list: `{ progress: [...] }`.                        | `ProgressIndex`    |
| `resetTopicInputSchema`  | What the app POSTs to reset a topic: `{ id }`, a `slugId`.       | `ResetTopicInput`  |
| `resetTopicAnswerSchema` | The answer to a reset: `{ id, items, resetAt }`.                 | `ResetTopicAnswer` |

Four constants sit beside them. They are not in `LIMITS`, because they limit one route and not a record.

| Name                 | Value | Used for                                                                                                                          |
| -------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------- |
| `MAX_BATCH_EVENTS`   | 100   | the most events in one batch, and so the most ids or refusals in an answer.                                                       |
| `REFUSED_ID_MAX`     | 64    | the longest id repeated back for a refused event.                                                                                 |
| `REFUSED_REASON_MAX` | 200   | the longest reason given for a refused event.                                                                                     |
| `RESET_ITEMS_MAX`    | 33    | the most items of a topic that one reset can hold: one transaction of 100 actions, 3 for each item and 1 for the topics revision. |

**The batch.** `events` is a list of 1 to 100 entries. `eventBatchSchema` does not look inside them. Each entry is checked alone with `studyEventInputSchema`, so one bad event does not refuse the rest. An empty list, a list of 101 and a missing or non-list `events` are refused, and so is an unknown key.

**The answer.**

| Field     | Rule                                                                                                                                                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `stored`  | At most 100 UUIDs: every event that is now stored, including those stored by an earlier batch. The phone drops these from its outbox.                                                                                                                                                |
| `refused` | At most 100 refusals. Each is `{ index, id, reason }`: `index` is the place in the batch (0 to 99), `id` is the event's id when it had a string id of at most 64 characters, else `null`, and `reason` is 1 to 200 characters. The phone drops these too: they will never be stored. |

**The items index.** `items` is a list of `{ manifest, publishedAt }`: the manifest as in "Item manifest" above, and `publishedAt`, a `utcTimestamp`. The list may be empty.

**The topics index entry.** `{ topic, publishedAt }`: the topic as in "Topic" above, whole, so that the app can count done and total from its phases, and `publishedAt`, a `utcTimestamp`: when the live version of the topic was published. `topicsIndexSchema` is the list that `GET /api/topics` returns, `{ topics: [...] }`; it may be empty.

**The progress entry.** The progress of one item, counted only from the latest reset. The server keeps one per item, and the app uses it to say that an item is done and to count done and total for a topic. `progressIndexSchema` is the list that `GET /api/progress` returns, `{ progress: [...] }`: one entry for each item that has a progress row, so an item with no `done` and no reset is not in it, and the app takes it as not done. The list may be empty.

| Field        | Rule                                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| `item`       | A `slugId`: the item.                                                                                       |
| `done`       | A whole number, 0 or more: the `done` events received after the latest reset. 0 means the item is not done. |
| `lastDoneAt` | A `utcTimestamp`: the server's `received` time of the last of those events, or `null` when `done` is 0.     |
| `resetAt`    | A `utcTimestamp`: the server's time of the latest reset of the item, or `null` when it was never reset.     |

All four keys are always present. An item with no events is `{ item, done: 0, lastDoneAt: null, resetAt: null }`. A `done` of 0 with a `lastDoneAt`, and a `done` above 0 with no `lastDoneAt`, are refused on `lastDoneAt`. So is a `lastDoneAt` earlier than `resetAt`: a done that came before the reset is not counted, so it can never be the last one. The two times are compared as times, not as text, so `...:00Z` and `...:00.000Z` are the same second. A `lastDoneAt` equal to `resetAt` passes, because two server times in one millisecond cannot be told apart. The times are the server's, not the phone's `at`, because a phone clock drifts and an answer can arrive hours late.

**The reset.** `resetTopicInputSchema` is `{ id }`, the topic to reset. `resetTopicAnswerSchema` is `{ id, items, resetAt }`: the topic, the 1 to `RESET_ITEMS_MAX` items whose progress starts again, in the topic's order, and `resetAt`, a `utcTimestamp`: the server's time of the reset, which is now the `resetAt` of each of those items. `RESET_ITEMS_MAX` is worked out from the actions of the one transaction (api.md says what they are), so that a topic is reset whole or not at all.

Every object is strict: an unknown key is refused.

## Owner API shapes (`src/owner.ts`)

The shapes that Claude and the owner API pass to each other (design 5.4). The routes are in [api.md](api.md). Every object is strict: an unknown key is refused.

| Name                      | Checks                                                                                                                                                                             | Types                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `resultsQuerySchema`      | The query of `GET /api/owner/results`: `since` (a `utcTimestamp`) and `after` (a cursor), both optional.                                                                           | `ResultsQuery`                            |
| `resultsCursorSchema`     | A cursor: the sort key of a stored event, `<received>#<id>`, as an earlier page gave it.                                                                                           |                                           |
| `resultsPageSchema`       | One page of results: `{ events, next }`. `events` are stored events (with `received`), at most 500. `next` is a cursor or null.                                                    | `ResultsPage`                             |
| `setFeedInputSchema`      | What sets the feed: `{ version, entries }`, the `version` and `entries` of `feedSchema`, so the rules of the feed apply.                                                           | `SetFeedInput`                            |
| `setFeedAnswerSchema`     | The answer: `{ version }`, the new version, 1 or more.                                                                                                                             | `SetFeedAnswer`                           |
| `ownerItemSchema`         | One item with its times and scores (below). `ownerItemsSchema` is `{ items: [...] }`, and `ownerItemsQuerySchema` is the query of the list: `track`, optional, 1 to 60 characters. | `OwnerItem`, `OwnerItems`                 |
| `publishInputSchema`      | What starts a publish: `{ manifest }`, checked with `manifestSchema`.                                                                                                              | `PublishInput`                            |
| `publishAnswerSchema`     | The answer: `{ upload, expiresAt }`. `upload` is `{ url, fields }`, the S3 form, or null for a quiz, which has no entry file.                                                      | `PublishAnswer`                           |
| `confirmInputSchema`      | What ends a publish: `{ id, version }`. `confirmAnswerSchema` answers `{ id, version, publishedAt }`.                                                                              | `ConfirmInput`, `ConfirmAnswer`           |
| `retireInputSchema`       | What retires an item, or a topic: `{ id }`. `retireAnswerSchema` answers `{ id, retired: true }`.                                                                                  | `RetireInput`, `RetireAnswer`             |
| `publishTopicInputSchema` | What publishes a topic: `{ topic }`, checked with `topicSchema`. `publishTopicAnswerSchema` answers `{ id, version, publishedAt }`: the version that is live now.                  | `PublishTopicInput`, `PublishTopicAnswer` |
| `speechInputSchema`       | What asks for speech: `{ text, voice? }`. `speechAnswerSchema` answers `{ format: "mp3", audio }`, audio as base64 text.                                                           | `SpeechInput`, `SpeechAnswer`             |

Four constants sit beside them.

| Name                 | Value                                                     | Used for                                                                                           |
| -------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `OWNER_TOKEN_HEADER` | `x-owner-token`                                           | the header that carries the owner token on every `/api/owner/*` request.                           |
| `RESULTS_PAGE_MAX`   | 500                                                       | the most events in one page of results.                                                            |
| `SPEECH_MAX_CHARS`   | 3000                                                      | the most characters of text in one speech request (Unicode code points: an emoji is one).          |
| `SPEECH_VOICES`      | `Olivia`, `Joanna`, `Matthew`, `Amy`, `Bianca`, `Adriano` | the voices a speech request may name: neural English and Italian voices. The first is the default. |

**The owner item.** `{ id, version, title, track, kind, retired, publishedAt, retiredAt, firstStudiedAt, lastStudiedAt, resetAt, scores }`. `version` is the live version. The five times are the server's times: `publishedAt` is when the live version went live, `retiredAt` is when it was retired (null while it is live; `retired` and `retiredAt` must agree, or the item is refused on `retiredAt`), `firstStudiedAt` and `lastStudiedAt` are the `received` of the first and the last event of the item that is not a reset, of any version (null when there is none), and `resetAt` is the `received` of its latest reset (null when it was never reset). `scores` counts events: `answers`, `correct`, `firstTryCorrect` (right at the first try), `sessions` (different sessions), `done`, `lastRating` (the latest rating event, or null) and `resets` (every reset of the item). `correct` is at most `answers` and `firstTryCorrect` is at most `correct`. `resets` is 0 exactly when `resetAt` is null, or the item is refused on `resetAt`.

**The feed input.** `version` is the version Claude read last. The API sets the new feed one above it, and refuses the write when the stored version is another (api.md).

## Using it from another package

`app`, `api`, `mcp` and `kits` list `@joes-learning-app/schema` in `dependencies` with the version `*`. npm has no `workspace:` protocol, and `*` is matched by the workspace itself, so `npm install` links `node_modules/@joes-learning-app/schema` to `packages/schema` and never takes it from the registry (`npm ls @joes-learning-app/schema` shows `-> ./packages/schema`). The package exports its source (`./src/index.ts`), so there is no build step.

```ts
import { manifestSchema, type Manifest } from "@joes-learning-app/schema";
```

Each of the four packages has a `src/schema-import.test.ts` that imports the package by name, parses one valid manifest and uses the `Manifest` type.
