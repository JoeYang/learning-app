# The API routes

Six routes in `packages/api` carry what the app needs between the phone and Claude (design 5.3 and 5.5): the phone sends its answers, reads the feed, the index of items, the live topics and the progress of each item, and resets a topic. They sit behind the login gate ([gate.md](gate.md)). The routes under `/api/owner/` are Claude's: they read results, set the feed, publish and retire items and topics, reset a topic, and make speech. They are [further down](#the-owner-routes).

```
phone ──► CloudFront (signed cookies) ──► Lambda: respond() ── /api/login ──► the gate
                                                   │ every other address
                                                   ▼
                                           createRoutes() ── POST /api/events       ─► events.ts   ─┐
                                                          ── GET  /api/feed         ─► feed.ts     ─┤
                                                          ── GET  /api/items        ─► items.ts    ─┤
                                                          ── GET  /api/topics       ─► topics.ts   ─┼─► StudyStore ─► DynamoDB
                                                          ── GET  /api/progress     ─► progress.ts ─┤   (dynamo-store.ts)
                                                          ── POST /api/topics/reset ─► reset.ts    ─┘
```

## The routes

| Route               | Method | What it does                                                                                |
| ------------------- | ------ | ------------------------------------------------------------------------------------------- |
| `/api/events`       | POST   | Stores a batch of events, each once, by its id. Adds the server's time to each.             |
| `/api/feed`         | GET    | Answers the feed with its version, and records the time of the fetch.                       |
| `/api/items`        | GET    | Answers the published items that are not retired.                                           |
| `/api/topics`       | GET    | Answers the published topics that are not retired.                                          |
| `/api/progress`     | GET    | Answers the progress of each item since its latest reset.                                   |
| `/api/topics/reset` | POST   | Starts the progress of every item of a live topic again (Discard). Events stay, as history. |

Another method on one of these is a 405. Any other address is a 404 (`{"error": "no such address"}`). Every answer is JSON, is not cached and has no CORS header: the gate sets that for all of them (see gate.md).

An error answer is always `{"error": "<text>"}`. The text is for a person to read. A program should read the status.

### The rules of the gate that apply

`POST /api/events` and `POST /api/topics/reset` are POSTs, so the gate's rules for every POST are applied before the body is read (gate.md, "Every POST"). A POST that fails one of them stores nothing:

| Rule                                                  | Answer |
| ----------------------------------------------------- | ------ |
| `Content-Type` is not `application/json`              | 415    |
| an `Origin` that is not the site's own                | 400    |
| the body is over 64 KiB, or not valid base64 or UTF-8 | 400    |
| `x-amz-content-sha256` does not match the body        | 400    |
| the body is not JSON, or is not a JSON object         | 400    |

The phone must send `x-amz-content-sha256` on every POST (gate.md says why). A batch of 100 of the largest events is about 36 KB, so a batch of at most 100 events is never over 64 KiB.

A request with no valid cookies never reaches these routes: CloudFront answers it with the login page. A phone that gets HTML where it expected JSON is signed out.

## `POST /api/events`

The body is `{"events": [ ... ]}`: 1 to 100 events (`MAX_BATCH_EVENTS`), each as `studyEventInputSchema` defines it (see [schema.md](schema.md)): `id`, `type`, `item`, `session`, `at` and `data`. An event has no `received`: only the server sets it, and an event that has one is refused.

Each event is checked alone, so one bad event does not stop the others. The server reads its clock once for the request, adds that time to each good event as `received`, and stores the events in the order sent. The phone's own time stays in `at`.

| Status | When                                                                                                 | Body                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 200    | the batch was read. Some events, all or none may be refused.                                         | `{"stored": ["<id>", ...], "refused": [{"index", "id", "reason"}]}`                     |
| 400    | the body is not `{"events": [...]}` with 1 to 100 entries, or has another key; or a gate rule failed | `{"error": "send {\"events\": [1 to 100 events]}; <where>: <what>"}` or the gate's text |
| 405    | the method is not POST                                                                               | `{"error": "this address takes POST only"}`                                             |
| 415    | the content type is not `application/json`                                                           | `{"error": "send the request as application/json"}`                                     |
| 500    | a fault inside that is not the store's                                                               | `{"error": "something went wrong here; try again in a moment"}`                         |
| 503    | the store cannot be reached; or the site is not ready (gate.md)                                      | `{"error": "the study data cannot be reached just now; try again in a moment"}`         |

A 400 for the batch stores nothing. A 503 is for the whole batch: the events before the fault stay stored, and the rest are not.

**`stored`** holds the id of every good event that is stored now, including events that an earlier batch stored. A resend of the same batch gets the same ids back. **`refused`** holds the events that will never be stored:

| Field    | Holds                                                                                                                                                                 |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index`  | the event's place in the batch, from 0.                                                                                                                               |
| `id`     | the event's id when it has a string id of at most 64 characters, else `null`.                                                                                         |
| `reason` | up to 200 characters: where the first problem is, and what is wrong, as in `data.choice: Too big: expected number to be <=5`. It never holds the value that was sent. |

An event is refused when it is not a valid input (a missing or wrong field, an unknown key, `received` set), or when its id is already used by a different event (`id: another event has already been stored with this id`; the first event is kept). The same id twice in one batch: the second copy gets the first copy's outcome when the two are equal, and is refused (`id: another event in this batch has this id`) when they differ.

**An event is the same event** when everything but `received` is equal, whatever the order of the keys. So a resend after a timeout, a second tab and two requests at once all store the event once.

### What the phone does with each answer

| Answer                                | The phone                                                                                                                                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 200                                   | Drops every id in `stored` and every id in `refused` from the outbox. For a refusal with `id: null`, use `index`. Every event of the batch is in one of the two lists. |
| 503, 500, any other 5xx, or no answer | Sends the whole batch again later. Nothing is stored twice, so there is no need to work out what arrived.                                                              |
| 400 or 415                            | Does not send the same request again: it will be refused again. This is a fault of the phone. Keep the events and send batches of at most 100.                         |
| HTML, or a redirect to the login page | The phone is signed out. Show the login page and keep the outbox.                                                                                                      |

## `GET /api/feed`

No body. The time of this fetch is recorded first, then the feed is read.

| Status | When                                                  | Body                                                                            |
| ------ | ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| 200    | always, when the store works                          | `{"version": <n>, "entries": [...], "lastFetchedAt": "<time>"}`                 |
| 405    | the method is not GET                                 | `{"error": "this address takes GET only"}`                                      |
| 500    | the stored feed is damaged, or a fault inside         | `{"error": "something went wrong here; try again in a moment"}`                 |
| 503    | the store cannot be reached; or the site is not ready | `{"error": "the study data cannot be reached just now; try again in a moment"}` |

The 200 body is a `Feed` (`feedSchema`). Before Claude has set a feed it is `{"version": 0, "entries": [], "lastFetchedAt": "<now>"}`. `lastFetchedAt` is the time of this very fetch, the same time that was recorded. Entries are in the order Claude set.

The record of the fetch holds only the latest time: a request whose clock is older than the one recorded changes nothing.

## `GET /api/items`

No body.

| Status | When                                                  | Body                                                                            |
| ------ | ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| 200    | always, when the store works                          | `{"items": [{"manifest": {...}, "publishedAt": "<time>"}, ...]}`                |
| 405    | the method is not GET                                 | `{"error": "this address takes GET only"}`                                      |
| 500    | a fault inside                                        | `{"error": "something went wrong here; try again in a moment"}`                 |
| 503    | the store cannot be reached; or the site is not ready | `{"error": "the study data cannot be reached just now; try again in a moment"}` |

The 200 body is an `ItemsIndex` (`itemsIndexSchema`): every published item that is not retired, each as its manifest and the time it was published, the earliest first and then by id. Times are compared as moments. The list is empty before anything is published.

A stored item that is damaged (its manifest is not valid JSON or fails `manifestSchema`, its manifest id is not its key, or its `publishedAt` is not a UTC time) is left out and logged by its id. One bad record does not take the index down. The index is one answer, so it must stay under the Lambda's 6 MB response limit: a manifest is a few KB, so that is room for hundreds of items.

## `GET /api/topics`

No body.

| Status | When                                                  | Body                                                                            |
| ------ | ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| 200    | always, when the store works                          | `{"topics": [{"topic": {...}, "publishedAt": "<time>"}, ...]}`                  |
| 405    | the method is not GET                                 | `{"error": "this address takes GET only"}`                                      |
| 500    | a fault inside                                        | `{"error": "something went wrong here; try again in a moment"}`                 |
| 503    | the store cannot be reached; or the site is not ready | `{"error": "the study data cannot be reached just now; try again in a moment"}` |

The 200 body is a `TopicsIndex` (`topicsIndexSchema`): every published topic that is not retired, each whole (its phases and their item ids in order) with the time its live version was published, the earliest first and then by id. Times are compared as moments. The list is empty before a topic is published. A topic only names items: the app reads them from `GET /api/items`, and an id there that is not a live item (a retired one) is for the app to leave out.

A stored topic that is damaged (its JSON is not valid or fails `topicSchema`, its id is not its key, or its `publishedAt` is not a UTC time) is left out and logged by its id, as a damaged item is. The list is one answer, so it must stay under the Lambda's 6 MB response limit: a usual topic is a few KB, and even the largest the schema allows is under 100 KB, so that is room for hundreds of usual topics.

## `GET /api/progress`

No body. It reads the PROGRESS rows ([the table](#the-table)), never the events.

| Status | When                                                  | Body                                                                            |
| ------ | ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| 200    | always, when the store works                          | `{"progress": [{"item", "done", "lastDoneAt", "resetAt"}, ...]}`                |
| 405    | the method is not GET                                 | `{"error": "this address takes GET only"}`                                      |
| 500    | a fault inside                                        | `{"error": "something went wrong here; try again in a moment"}`                 |
| 503    | the store cannot be reached; or the site is not ready | `{"error": "the study data cannot be reached just now; try again in a moment"}` |

The 200 body is a `ProgressIndex` (`progressIndexSchema`, [schema.md](schema.md)): one entry for each item that has a progress row, by item id. `done` counts the `done` events the server got after the item's latest reset, `lastDoneAt` is the server's time of the last of them (null when `done` is 0), and `resetAt` is the server's time of the latest reset (null when there was none). **An item with no `done` and no reset has no entry**: the app takes it as not done. A retired item keeps its entry; the app leaves out what is not a live item. Every device reads the same list, so they agree on what is done. The times are the server's `received`, never the phone's `at`: a `done` sent late from a tunnel, with an `at` before a reset, counts when the server got it after the reset.

A row that is damaged (a count that is not a whole number, a time that is not a UTC time, a done time with a count of 0 or before the reset) is left out and logged by its item. The list is one answer: an entry is under 150 bytes, so the 6 MB limit is room for tens of thousands of items.

## `POST /api/topics/reset`

`{"id": "<topic>"}` starts the progress of every item of that live topic again, on the server, so that every device shows the topic from 0: this is what Discard on Home calls. **The answers already sent stay**, as history: a reset only adds. It is login-gated, like every route here.

| Status | When                                                                                                      | Body                                                                                                                               |
| ------ | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 200    | the topic is reset                                                                                        | `{"id", "items": [...], "resetAt"}` (`resetTopicAnswerSchema`): the items in the topic's order, and the server's time of the reset |
| 400    | the body is not `{"id": <slug>}`, or has another key; or a gate rule failed. Nothing is read.             | `{"error": "send {\"id\": <topic>}; <where>: <what>"}` or the gate's text                                                          |
| 404    | no live topic has that id (never published, or retired). Nothing is written.                              | `{"error": "there is no live topic <id>; nothing was changed"}`                                                                    |
| 405    | the method is not POST                                                                                    | `{"error": "this address takes POST only"}`                                                                                        |
| 409    | the topic has more items than one reset holds (`RESET_ITEMS_MAX`, 33). Nothing is written.                | `{"error": "the topic <id> has <n> items, and one reset can hold at most 33; nothing was changed"}`                                |
| 409    | the topics or a progress row changed under the write three times in a row. Nothing is written: ask again. | `{"error": "the topics or the progress kept changing while <id> was being reset, and nothing was changed; try again"}`             |
| 415    | the content type is not `application/json`                                                                | `{"error": "send the request as application/json"}`                                                                                |
| 503    | the store cannot be reached; or the site is not ready. Nothing is written.                                | `{"error": "the study data cannot be reached just now; try again in a moment"}`                                                    |

It reads the topics revision and the topic, then writes **one transaction** (see [the table](#the-table)): for each item a stored `reset` event, with a new `id` and a new `session` (no phone session made it) and the server's time as both its `at` and its `received`, with its ID marker; each item's PROGRESS row back to `doneCount` 0 with `resetAt`; and the topics revision moved on. So the topic is reset whole or not at all, and a fault leaves nothing half written. A topic retired, or published again with other items, between the read and the write moves the revision, and the reset reads again.

**Order is the server's time.** A `done` counts after the reset only when the server got it after `resetAt`, whatever its `at`; one in the same millisecond is taken as before it, so a reset and a done at the same moment give one answer, whichever is written first. A row that already holds a later server time refuses the write; so does a clash with another write. **This is ordinary concurrency, not a rare fault**: a request takes its time when it starts and writes after that (a batch of events is stamped once and then written one by one; the reset reads the revision and the topic before it writes), so a `done` stamped after the reset is often written before it, even when every clock is right. Two Lambdas' clocks also differ a little. Then the reset reads again and tries again with a fresh time, up to 3 times, and then it is a 409. A done sent again after the reset is the same event, so it changes nothing. Two resets of one topic at once both answer 200.

A topic of more than 33 items cannot be reset: one DynamoDB transaction holds 100 actions, and a reset needs 3 for each item and 1 for the revision (`RESET_ITEMS_MAX` in [schema.md](schema.md)). It is a 409, and nothing is written.

## The owner routes

Claude's side (the MCP server, see [mcp.md](mcp.md)) reads results, sets the feed, and publishes content and topics through the routes under `/api/owner/` (design 5.4). It signs in once with the passcode, as the phone does, so every request passes the cookie gate; and each request also carries the owner token, which the Lambda checks. With the token, Claude needs no AWS keys and no MFA code day to day, and the token can do nothing to the infrastructure.

```
Claude's MCP ──► CloudFront (signed cookies) ──► Lambda: respond() ── POST rules (gate.md)
                                                         │ /api/owner/*
                                                         ▼
                                       owner/router.ts: checkOwner() ── 401, 429 or 503 ── stop
                                                         │ token is right
         ┌──────────┬──────────┬──────────┬──────────┬───┴──────┬───────────┬───────────┐
         ▼          ▼          ▼          ▼          ▼          ▼           ▼           ▼
     results.ts  feed.ts    items.ts   publish.ts  retire.ts  topics.ts   speech.ts  (404 / 405)
         │          │          │       │      │       │          │           │
         └──────────┴──────────┴───────┤      │       │          │           └─► Polly (polly.ts)
                       OwnerStore ◄────┴──────┼───────┴──────────┘
                (dynamo-owner-store.ts)       └─► Uploads (s3-uploads.ts) ─► S3 items/<id>/<version>/
                           │
                        DynamoDB
```

Every request needs the header `x-owner-token`, and every POST needs `x-amz-content-sha256` and the other rules of the gate ([gate.md](gate.md)). The token is checked first, before the address or the method, so a request that has no right token cannot find out what exists. **No answer is a 403**: a wrong or missing token is a 401. See [gate.md](gate.md#the-owner-token) for the token, its limits and its log lines.

| Route                        | Method | What it does                                                                               | Schemas (docs/schema.md)                              |
| ---------------------------- | ------ | ------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| `/api/owner/results`         | GET    | The events received since a time, in pages of at most 500.                                 | `resultsQuerySchema`, `resultsPageSchema`             |
| `/api/owner/feed`            | GET    | The feed as the phone gets it, and when a phone last fetched it. Records no fetch.         | `feedSchema`                                          |
| `/api/owner/feed`            | POST   | Sets the feed, at the version that was read.                                               | `setFeedInputSchema`, `setFeedAnswerSchema`           |
| `/api/owner/items`           | GET    | Every item, retired ones too, with four times and the scores. `?track=` filters.           | `ownerItemsQuerySchema`, `ownerItemsSchema`           |
| `/api/owner/publish`         | POST   | Checks a manifest, writes it to S3 and hands out an upload form for the entry file.        | `publishInputSchema`, `publishAnswerSchema`           |
| `/api/owner/publish/confirm` | POST   | Makes an uploaded version live. The only call that changes what is live.                   | `confirmInputSchema`, `confirmAnswerSchema`           |
| `/api/owner/retire`          | POST   | Hides an item from the index and the feed, and keeps its results.                          | `retireInputSchema`, `retireAnswerSchema`             |
| `/api/owner/topics`          | GET    | The live topics, as the app gets them from `GET /api/topics`.                              | `topicsIndexSchema`                                   |
| `/api/owner/topics/publish`  | POST   | Makes a version of a topic live, if each item it lists is live and in no other live topic. | `publishTopicInputSchema`, `publishTopicAnswerSchema` |
| `/api/owner/topics/retire`   | POST   | Takes a topic out of the app's list and frees its items. The items stay.                   | `retireInputSchema`, `retireAnswerSchema`             |
| `/api/owner/topics/reset`    | POST   | The phone's `POST /api/topics/reset`, behind the owner token.                              | `resetTopicInputSchema`, `resetTopicAnswerSchema`     |
| `/api/owner/speech`          | POST   | Text to an MP3 with Amazon Polly.                                                          | `speechInputSchema`, `speechAnswerSchema`             |

Another method on one of these is a 405 (`this address takes GET or POST only` for the feed), and any other address under `/api/owner/` a 404 (with the right token; without it, the 401 comes first). The statuses of every route are 200, 400 (the request is not what the route takes: the answer says where and never repeats the value), 401, 404, 405, 409 (the stored state refuses the write), 415 and 429 (the gate's and the token's), 500 and 503 (below).

### `GET /api/owner/results`

`?since=<UTC time>` is the server's time to read from (the `received` of an event, never the phone's `at`; default: the start). `?after=<cursor>` is the `next` of the last page. Any other parameter is a 400.

The answer is `{"events": [...], "next": "<cursor>" | null}`: stored events with their `received`, oldest first, at most 500, and `next` is null on the last page. An event's key is its `received` time and its id, so events received in the same millisecond have a fixed order, and a page can end among them. The cursor is the key of the last event of the page: the next page starts just after it, so **no event is lost or repeated between pages**. A cursor older than `since` is ignored. The store asks for one more than the page, so the last page says it is the last; DynamoDB may cut a page short (it answers at most 1 MB), and then `next` is set on a short page.

An event that is stored after a page was read is in a later page, because its `received` is later; but two Lambdas' clocks differ a little, so a client that wants every event starts its next read some minutes before the last `received` it saw and drops the ids it has (the MCP server does this, 15 minutes before: see [mcp.md](mcp.md#how-sync_results-works)). A damaged event is logged by its key and left out.

### `GET` and `POST /api/owner/feed`

`GET` answers `{"version": <n>, "entries": [...], "lastFetchedAt": "<time>" | null}`: version 0 and no entries before a feed is set. It reads and records nothing: only the phone's own `GET /api/feed` records a fetch.

`POST {"version": <n>, "entries": [...]}` replaces the feed. `version` is the version that Claude read last. The entries have the rules of the feed ([schema.md](schema.md)). Each entry's `item`, and the `item` of each warm-up, must be a live item (not retired), and each warm-up's `q` must be a question of that item's manifest; the 400 names every one that is not, as `"problems": ["entries.2.warmup.1.q: \"x\" is not a question of \"a-1\"", ...]`, up to 20 and a count of the rest.

| Status | When                                                                                                                          |
| ------ | ----------------------------------------------------------------------------------------------------------------------------- |
| 200    | `{"version": <n + 1>}`: the feed is stored.                                                                                   |
| 400    | the body is not a feed input (the first problem and where it is), or the feed names an item or question that is not live.     |
| 409    | `{"error": ..., "version": <current>}`: the stored version is not the one that was read (an old version, or a version ahead). |
| 503    | the table cannot be reached.                                                                                                  |

The write is one conditional put: the stored version must be the one sent (or there is no feed, and 0 was sent). Of two sets that read the same version, **exactly one wins**; the other gets the 409 with the version it must read again. Items and questions are checked before the version, so a bad feed is a 400 even when its version is old.

### `GET /api/owner/items`

`?track=<name>` keeps the items of that track, named exactly (1 to 60 characters; another parameter is a 400). The answer is `{"items": [...]}`, the earliest published first and then by id. Each item is `{id, version, title, track, kind, retired, publishedAt, retiredAt, firstStudiedAt, lastStudiedAt, resetAt, scores}` ([schema.md](schema.md)): the live version, retired items marked and with their time, five times, and the scores, which `owner/stats.ts` adds up from **all** the events (a pure function of the items and the events, whatever their order): `answers`, `correct`, `firstTryCorrect`, `sessions`, `done`, `lastRating` and `resets`. The events of every version and of a retired item count. A `reset` is not studying: it counts in `resets` and sets `resetAt` (the server's time of the latest), and moves no studied time and adds no session. **The other scores count only the events the server got after the latest reset**, as the item's progress row does (an event in the reset's own millisecond is before it, and the phone's `at` plays no part); the studied times keep the whole history. So after Discard the scores start again, and the answers from before stay in the results. With no item to list, no event is read.

### `POST /api/owner/publish` and `POST /api/owner/publish/confirm`

Publishing is two calls, so that **a failed or half-done upload leaves the old version live**. Only the second changes the index.

```
 Claude                              Lambda                                  S3             DynamoDB
   │ POST /api/owner/publish {manifest}                                      │                  │
   │──────────────────────────────────►│ schema check (400)                  │                  │
   │                                   │ readItem: version above the live one? (409)             │
   │                                   │──── PutObject items/<id>/<v>/manifest.json ──►│         │
   │                                   │ sign a form: key, 1 B to 25 MiB, type, 10 min     │         │
   │◄────── {upload: {url, fields}, expiresAt} ──│                           │                  │
   │ POST the entry file to the form ──────────────────────────────────────►│ S3 checks policy │
   │ POST /api/owner/publish/confirm {id, version}                           │                  │
   │──────────────────────────────────►│──── GetObject manifest.json ───────►│                  │
   │                                   │ check it again (409)                │                  │
   │                                   │──── HeadObject <entry> ────────────►│ size, type (409) │
   │                                   │──── PutItem ITEM <id> if none or version lower ──────►│
   │◄────── {id, version, publishedAt} ──│                                                      │
```

**Publish.** The body is `{"manifest": {...}}` and may be up to `MANIFEST_MAX_BYTES` plus 1 KiB: this is one of the two routes with a body cap over 64 KiB (the gate's `bodyCaps`; the other is the topic publish). The manifest is checked against `manifestSchema` (400). The version must be above the item's version, whether it is live or retired (409, with `version`). `manifest.json` is written to `items/<id>/<version>/`. The answer is `{"upload": {"url", "fields"} | null, "expiresAt"}`. The form is for **exactly** `items/<id>/<version>/<entry>`: its policy holds that key, the size range 1 byte to `ITEM_MAX_BYTES` (25 MiB), the `Content-Type` that the extension fixes (`.html` is `text/html; charset=utf-8`, `.mp3` is `audio/mpeg`, `.m4a` is `audio/mp4`) and an expiry 10 minutes ahead, which is `expiresAt`. Post the fields in the answer, then the file as the last field, `multipart/form-data`, to `url`. A quiz has no entry file, so its `upload` is null (and its `expiresAt` is 10 minutes ahead, which only says how long Claude has to confirm; a confirm has no deadline). Publishing the same version again before it is confirmed is allowed and starts over.

**Confirm.** The body is `{"id", "version"}`. The Lambda reads `manifest.json` back and checks it again against the schema and against the id and version asked for; for an item with an entry file it checks that the file is there, from 1 byte to the cap, with the type its extension fixes; then one conditional write makes the version live, only if there is no record or its version is lower. A retired item that gets a higher version is live again. The answer is `{"id", "version", "publishedAt"}`.

| Status | Publish                                               | Confirm                                                                                                                                                                                                                                  |
| ------ | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 200    | the form (or null for a quiz)                         | the version is live                                                                                                                                                                                                                      |
| 400    | the manifest is not valid                             | the body is not `{id, version}`                                                                                                                                                                                                          |
| 409    | the version is not above the item's (live or retired) | no publish was made; the manifest on S3 is damaged or is another item's or version's; the file is missing, empty, too big or of the wrong type; or the version is not above the live one (also for a second confirm of the same version) |
| 503    | S3 or the table cannot be reached                     | S3 or the table cannot be reached                                                                                                                                                                                                        |

In every case that is not a 200, **the old version is still the live one**, in `GET /api/items` and in `GET /api/owner/items`: the index is written once, by the last step of a confirm. Old versions' files stay in S3, each in the folder of its version, so no CloudFront purge is needed. S3 answers 403 (not 404) for a missing object when the caller may not list the bucket, which this role may not, so a 403 on a read is read as "missing", and logged: if every confirm says the file was not uploaded, check that the role's `s3:GetObject` is allowed by the boundary ([deploy.md](deploy.md)).

### `POST /api/owner/retire`

`{"id": "<item>"}` hides the item from `GET /api/items` and from the feed, and keeps its results. In one transaction the item is marked retired (`retired`, `retiredAt`) and, when the feed names it (an entry of it, or a warm-up question from it), the feed is written without them at the next version, and the topics revision moves on. The feed is written only at the version that was read, so a feed that Claude sets meanwhile is not overwritten with a stale list; a lost race reads and writes again, up to 3 times.

| Status | When                                                                                                                    |
| ------ | ----------------------------------------------------------------------------------------------------------------------- |
| 200    | `{"id", "retired": true}`. Also for an item that is already retired (nothing changes, and the first `retiredAt` stays). |
| 400    | the body is not `{"id": <slug>}`                                                                                        |
| 404    | there is no such item                                                                                                   |
| 409    | the feed or the topics changed under the write three times in a row, and nothing was changed: ask again                 |
| 409    | `{"error", "topics": ["<topic>", ...]}`: a live topic lists the item, and nothing was changed (below)                   |
| 503    | the table cannot be reached                                                                                             |

A version published later makes the item live again; the feed is Claude's to set again.

**An item that a live topic lists is not retired**, so that no live topic lists an item the app cannot open. The topics are read first; when one or more live topics list the item, the answer is a 409 whose `error` names them (`a-1 is in the live topic "t-1": publish a version of the topic without it, or retire the topic, first; nothing was changed`) and whose `topics` lists their ids, and the item, the feed and the topics are as they were. A retired topic does not hold its items. The topics are checked at the topics revision, read before them, and the retire's transaction moves it on only if it is still that one: a topic that takes the item at the same moment cancels the retire, and its next try sees the topic. So of a topic publish and a retire of its item at once, one wins and the other sees it (the publish gets the 400 for a retired item, or the retire gets this 409).

### `GET /api/owner/topics`

The same answer as the app's `GET /api/topics`: `{"topics": [{"topic", "publishedAt"}, ...]}`, every live topic, the earliest published first and then by id, a retired topic left out. It is here because Claude's side calls only the owner routes ([mcp.md](mcp.md)), and `list_topics` reads it. A fault of the table is a 503.

### `POST /api/owner/topics/publish`

`{"topic": {...}}` makes that version of the topic live, in one call: a topic has no file, so there is nothing to upload and no confirm. The body may be up to `TOPIC_MAX_BYTES` plus 1 KiB (the gate's `bodyCaps`), because the largest topic the schema accepts is over 64 KiB. The topic is checked against `topicSchema` (400, which says where, and nothing is read). Then its items: each must be published, not retired, and in no other live topic, because **an item is in one live topic at most**. The 400 names every item that is not, by its place, as `"problems": ["phases.1.items.0: the item \"b-1\" is in the live topic \"first\"", ...]` (also `no published item "x"` and `the item "x" is retired`), up to 20 and a count of the rest, and nothing is written. The topic's own stored version does not count, so a new version may keep, move or drop its items; the items it drops are free for another topic, and so are the items of a retired topic. The items are checked before the version, so a bad topic is a 400 even when its version is old. **The topics revision.** A topic may list up to 1,000 items, more than one DynamoDB transaction holds (100), so the items cannot be in the write. `TOPICS revision` stands for them: the publish reads it first, then the items and the topics, and checks. Then one transaction puts the whole TOPIC record, only if there is none or its version, live or retired, is lower, and moves the revision on by one, only if it is still the one that was read. The same or a lower version is a 409 with the stored `version`, and of two publishes of one version, exactly one wins. When the revision has moved (another topic was written in between), nothing is written, and the publish reads and checks again, so it sees that write: of two topics that list one item at once, one is published and the other gets the 400 that names the first. After 3 tries in a row it is a 409 that says to try again, with nothing changed. A retired topic that gets a higher version is live again. The answer is `{"id", "version", "publishedAt"}`; `publishedAt` is the time of the request, and it is what `GET /api/topics` shows.

| Status | When                                                                                                                                                        |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 200    | `{"id", "version", "publishedAt"}`: the version is live.                                                                                                    |
| 400    | the body is not `{"topic": <topic>}` (the first problem and where it is); or an item is not published, is retired, or is in another live topic (`problems`) |
| 409    | `{"error", "version"}`: the version is not above the stored one                                                                                             |
| 409    | `{"error"}`: the topics changed under the write three times in a row, and nothing was changed: ask again                                                    |
| 503    | the table cannot be reached; nothing is written                                                                                                             |

A topic does not change its items, and publishing one does not change the feed.

An item retire moves the revision on too (below), so an item that is retired between the checks and the write of a publish is seen in the same way.

### `POST /api/owner/topics/retire`

`{"id": "<topic>"}` takes the topic out of `GET /api/topics` and frees its items, so that another topic may list them. Its items, their results and the feed do not change, and the record is kept (`retired`, `retiredAt`). It reads the topics revision and the topic, then one transaction marks the topic, only if it is not retired yet, and moves the revision on, only if it is still the one read. Of two retires at once, the second is refused, reads again, finds the topic retired and answers 200 too, and the first `retiredAt` stays. When the topics keep changing under it, three tries in a row, it is a 409 with nothing changed.

| Status | When                                                                                                                    |
| ------ | ----------------------------------------------------------------------------------------------------------------------- |
| 200    | `{"id", "retired": true}`. Also for a topic that is already retired (nothing changes, and the first `retiredAt` stays). |
| 400    | the body is not `{"id": <slug>}`                                                                                        |
| 404    | there is no such topic (an item of that id is not a topic)                                                              |
| 409    | the topics changed under the write three times in a row, and nothing was changed: ask again                             |
| 503    | the table cannot be reached; the topic stays as it was                                                                  |

A version published later makes the topic live again, if its items pass the rules of the publish.

### `POST /api/owner/topics/reset`

The same route as the phone's [`POST /api/topics/reset`](#post-apitopicsreset): the same body, answers and rules, one handler (`reset.ts`). It is here because Claude's side calls only the owner routes, so the owner can reset a topic too; there is no MCP tool for it yet. Without the right token it is a 401 before anything is read, and nothing is written.

### `POST /api/owner/speech`

`{"text": "<1 to 3000 characters>", "voice": "<name>"}` turns text into an MP3 with Amazon Polly (the neural engine, as plain text, so that a `<speak>` in it is read out and not taken as markup). `SPEECH_MAX_CHARS` is 3,000, counted in Unicode code points. `voice` is one of `SPEECH_VOICES`, the first by default:

| Voice     | Language            | In the AWS docs (neural voices, 4 Dec 2026) |
| --------- | ------------------- | ------------------------------------------- |
| `Olivia`  | English, Australian | neural                                      |
| `Joanna`  | English, American   | neural                                      |
| `Matthew` | English, American   | neural                                      |
| `Amy`     | English, British    | neural                                      |
| `Bianca`  | Italian             | neural                                      |
| `Adriano` | Italian             | neural                                      |

The AWS page "Neural voices" lists each of these, and lists Asia Pacific (Sydney), `ap-southeast-2`, among the regions that have neural voices. That is read from the page; it has not been tried against the service (see "Not proven on AWS").

The answer is `{"format": "mp3", "audio": "<base64>"}`. Text that is blank, or over the cap, a voice that is not listed, or any other key is a 400 that says where, and **Polly is not called**. A fault of Polly (down, throttled, refused), a call that takes more than 20 seconds, or an answer that is not an MP3 of a sensible size (up to 4 MB, so that it fits a 6 MB Lambda response as base64) is a 503: `speech is not available just now; try again in a moment`. The text is never written to the log.

### What a 503 says

A fault of the study store, of S3 or of Polly is a 503 that says which one could not be reached and nothing else, and the fault is logged once:

| Fault of  | Answer                                                             |
| --------- | ------------------------------------------------------------------ |
| the table | `the study data cannot be reached just now; try again in a moment` |
| S3        | `the item files cannot be reached just now; try again in a moment` |
| Polly     | `speech is not available just now; try again in a moment`          |

Anything else (a bug, a damaged stored feed) is a plain 500 that shows nothing, as for the phone's routes. A bucket, a key or an account id is never in an answer.

## The table

One DynamoDB table with string keys `pk` and `sk`, the same table as the gate's counts (gate.md). The code is `dynamo-store.ts`.

| `pk`       | `sk`               | Attributes                                                                                                                                                                                                                                 | Written by                                                                                           | Read by                                                                                                       |
| ---------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `EVENT`    | `<received>#<id>`  | `event` (S): the stored event as JSON, with `received`                                                                                                                                                                                     | `POST /api/events`; a topic reset (a `reset` event)                                                  | `GET /api/owner/results` and `/items`                                                                         |
| `ID`       | `<id>`             | `ref` (S): the `sk` of the EVENT item                                                                                                                                                                                                      | `POST /api/events`, and a topic reset, in the same transaction                                       | `POST /api/events`, when a write is cancelled                                                                 |
| `FEED`     | `current`          | `version` (N), `entries` (S): the list of feed entries as JSON, `updatedAt` (S)                                                                                                                                                            | the owner API: set feed, retire                                                                      | `GET /api/feed`, the owner API                                                                                |
| `FEED`     | `fetched`          | `fetchedAt` (S): the latest fetch, as `2026-12-04T09:30:00.123Z`                                                                                                                                                                           | `GET /api/feed`                                                                                      | `GET /api/owner/feed`, to tell Claude                                                                         |
| `ITEM`     | `<id>`             | `manifest` (S): the manifest as JSON, `publishedAt` (S), `version` (N), `retired` (BOOL) and `retiredAt` (S), the last two only once retired                                                                                               | the owner API: confirm, retire                                                                       | `GET /api/items`, the owner API                                                                               |
| `TOPIC`    | `<id>`             | `topic` (S): the topic as JSON, `publishedAt` (S), `version` (N), `retired` (BOOL) and `retiredAt` (S), the last two only once retired                                                                                                     | the owner API: topic publish, topic retire                                                           | `GET /api/topics`, the owner API                                                                              |
| `TOPICS`   | `revision`         | `version` (N): the topics revision, 1 or more; `updatedAt` (S)                                                                                                                                                                             | the owner API: topic publish, topic retire, item retire and topic reset, each in its own transaction | the owner API: before the checks of a topic publish and of an item retire, and before a topic retire or reset |
| `PROGRESS` | `<item>`           | `doneCount` (N): the `done` events the server got after the latest reset; `lastDoneAt` (S): the server time of the last of them, only while `doneCount` is above 0; `resetAt` (S): the server time of the latest reset, once there was one | `POST /api/events` (a `done`), in the event's own transaction; a topic reset, in its transaction     | `GET /api/progress`                                                                                           |
| `TRY`      | `<scope>#<window>` | the gate's counts (gate.md)                                                                                                                                                                                                                | the gate                                                                                             | the gate                                                                                                      |

Notes on the layout:

- **Times** are always the 24-character form from `Date.toISOString()`, so that text order is time order.
- **`received`** is the clock of the Lambda that took the request. Two Lambdas' clocks differ a little, and an event is stored after its `received` time is taken. The owner's results are read by `received`, never by `at`: events sent late from a tunnel have a late `received` and an early `at`.
- **The feed** is written to `FEED current` only by the owner API (set feed, and retire). The phone's fetch writes `FEED fetched`, a different item, so they never race. `entries` must pass `feedSchema`: a stored feed that does not is a 500 for the phone.
- **Items** are one ITEM item each, because one index item could pass DynamoDB's 400 KB item limit. An item's `version` is its own attribute, because a condition cannot look inside the manifest's JSON; a confirm replaces the whole record, so a retired item that gets a higher version has no `retired` any more and is live again.
- **Retiring** an item sets `retired` and `retiredAt` on its ITEM item; the item and its events stay.
- **Progress** is one PROGRESS item per item that has had a `done` (or a reset). A `done` adds one to `doneCount` in the same transaction as its EVENT and ID, so the count never holds an event that is not stored, and a resent event, whose marker is taken, cancels the whole transaction and counts nothing. **The order is the server's `received`, never the phone's `at`**: a done counts only when its `received` is later than the row's `resetAt` (one in the reset's own millisecond is taken as before it), and `lastDoneAt` only moves on. An item with no row has no progress. Nothing reads the EVENT partition to count.
- **A reset** of a topic is one transaction: for each item, a `reset` event (a new `id` and `session`, the server's time as both `at` and `received`, `data: {}`) with its ID marker, and an Update of its PROGRESS row to `doneCount` 0 and `resetAt`, with no `lastDoneAt`; and the `TOPICS revision` moved on. So a topic is reset whole or not at all. One transaction holds 100 actions, so a reset holds `RESET_ITEMS_MAX` = 33 items (3 each, and 1 for the revision). The row's times only move on: the Update is refused when a later reset or done is there.
- **Topics** are one TOPIC item each, kept as items are: the topic as JSON, its own `version` for the condition, and a put of the whole record at a higher version only, so a retired topic that gets a higher version is live again. A topic only names items by id: an item does not change when a topic does. A TOPIC record that is damaged (not JSON, fails `topicSchema`, of another id, or with no UTC `publishedAt`) is logged by its id and left out. **Retiring** a topic sets `retired` and `retiredAt` on its TOPIC item, once: a retired topic retired again keeps its first time. No item and no feed changes.

### DynamoDB calls and rights

| Call                 | Used for                                                                                                                                                                                                                                                                                                                                                                                                                   | IAM action                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `TransactWriteItems` | Two Puts, each with `attribute_not_exists(pk)`: the EVENT item and the ID marker, together or not at all                                                                                                                                                                                                                                                                                                                   | `dynamodb:PutItem`                        |
| `TransactWriteItems` | A `done`: the two Puts above and an Update of `PROGRESS <item>`: `SET lastDoneAt = :received ADD doneCount :one` if `(attribute_not_exists(resetAt) OR resetAt < :received) AND (attribute_not_exists(lastDoneAt) OR lastDoneAt <= :received)`; or, when a later done is there, `ADD doneCount :one` if `attribute_not_exists(resetAt) OR resetAt < :received`; or no Update when the done came before the reset; together | `dynamodb:PutItem`, `dynamodb:UpdateItem` |
| `TransactWriteItems` | A topic publish: a Put of `TOPIC <id>` (`attribute_not_exists(pk) OR version < :version`) and a Put of `TOPICS revision` at the next revision (`version = :expected`, or `attribute_not_exists(pk)` for the first), together                                                                                                                                                                                               | `dynamodb:PutItem`                        |
| `TransactWriteItems` | An item retire: an Update of the ITEM (`SET retired, retiredAt`, if it exists) when it is not retired yet, a Put of `FEED current` (`version = :expected`) when the feed names it, and a Put of `TOPICS revision` at the next revision, together                                                                                                                                                                           | `dynamodb:UpdateItem`, `dynamodb:PutItem` |
| `GetItem`            | The ID marker and the stored event (after a cancel), `FEED current`, one `TOPIC <id>` (also after a cancelled publish), `TOPICS revision`, and `PROGRESS <item>` (after a done whose progress condition failed). Always `ConsistentRead`.                                                                                                                                                                                  | `dynamodb:GetItem`                        |
| `PutItem`            | `FEED fetched`, with `attribute_not_exists(fetchedAt) OR fetchedAt < :at`                                                                                                                                                                                                                                                                                                                                                  | `dynamodb:PutItem`                        |
| `PutItem`            | `FEED current` at `version + 1`, with `attribute_not_exists(pk)` (the first feed) or `version = :expected`                                                                                                                                                                                                                                                                                                                 | `dynamodb:PutItem`                        |
| `PutItem`            | `ITEM <id>`, with `attribute_not_exists(pk) OR version < :version`                                                                                                                                                                                                                                                                                                                                                         | `dynamodb:PutItem`                        |
| `TransactWriteItems` | A topic retire: an Update of `TOPIC <id>` (`SET retired, retiredAt`, if it exists and `attribute_not_exists(retired)`, so that of two retires at once the second is refused and the first time stays) and a Put of `TOPICS revision` at the next revision, together                                                                                                                                                        | `dynamodb:UpdateItem`, `dynamodb:PutItem` |
| `TransactWriteItems` | A topic reset: for each item, the two Puts of a `reset` event and an Update of `PROGRESS <item>` (`SET doneCount = :zero, resetAt = :at REMOVE lastDoneAt` if `(attribute_not_exists(resetAt) OR resetAt <= :at) AND (attribute_not_exists(lastDoneAt) OR lastDoneAt <= :at)`), and a Put of `TOPICS revision` at the next revision, together                                                                              | `dynamodb:PutItem`, `dynamodb:UpdateItem` |
| `Query`              | `pk = ITEM`, `pk = TOPIC` or `pk = PROGRESS`, page by page. Always `ConsistentRead`.                                                                                                                                                                                                                                                                                                                                       | `dynamodb:Query`                          |
| `Query`              | `pk = EVENT AND sk >= :since`, or `sk > :after` after a cursor, one more than the page. Always `ConsistentRead`.                                                                                                                                                                                                                                                                                                           | `dynamodb:Query`                          |

AWS checks each Put inside a transaction as `dynamodb:PutItem` (["Using IAM with DynamoDB transactions"](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis-iam.html): permissions for `Put`, `Update`, `Delete` and `Get` follow the underlying operations; only `ConditionCheck` has its own action). So the role of T-4 (`GetItem`, `PutItem`, `UpdateItem`, `Query` on the table) covers all of these calls, the owner's too.

### S3 and Polly calls and rights

| Call               | Used for                                                                                                                                            | IAM action                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| `PutObject`        | `items/<id>/<version>/manifest.json`, by a publish                                                                                                  | `s3:PutObject`             |
| `GetObject`        | the manifest, by a confirm                                                                                                                          | `s3:GetObject`             |
| `HeadObject`       | the size and type of the entry file, by a confirm                                                                                                   | `s3:GetObject`             |
| a POST of a form   | the entry file, by Claude's side to S3, not through the Lambda; the form is signed with the Lambda's keys, so S3 checks it against the role's right | `s3:PutObject` on that key |
| `SynthesizeSpeech` | text to an MP3, neural engine                                                                                                                       | `polly:SynthesizeSpeech`   |

The role has `s3:PutObject` and `s3:GetObject` on `<bucket>/items/*` and **nothing else in S3**: not `ListBucket`, not delete, not the other objects (`infra/api.tf`, and `tools/src/deploy/infra.test.ts` fails if that changes). Polly has no resource of its own to name for speech, so its one right is on `*`. The Lambda's timeout is 25 seconds: a speech call is stopped at 20, and CloudFront waits 30 for an origin.

### How an event is stored once

1. One transaction puts `EVENT <received>#<id>` and `ID <id>`, each only if its key is free.
2. If it works, the event is `stored`.
3. If it is cancelled, an earlier write holds the id (or the transaction clashed with another). The ID marker is read. The marker says where the first event is; that event is read and compared with this one, ignoring `received`. Equal: `already` (it goes into `stored`). Different: `conflict` (refused, and the first is kept).
4. A cancel with no marker is not a duplicate. It is a `StoreError`, so a 503, and the phone sends the batch again. Any other fault of the table is a `StoreError` too.
5. A `done` puts an Update of its PROGRESS row in the same transaction. When only that Update is refused (the id is free, but the row already holds a later server time than this done: a reset or a done that was stamped later and written first), the row is read and the event is written again, counted as the row says: as an earlier done (`doneCount` only), or not at all when it came before the reset or in its millisecond (the event is stored, as history). Up to 3 tries in all, then a `StoreError`, and nothing is stored. A throttled or unexplained cancel is not tried again. When the id is taken too, it is step 3. **The refusal is ordinary concurrency, not a clock fault**: `received` is stamped once for a whole batch (`events.ts`), and its events are then written one after another, so a reset or a done of a request that came a moment later can reach the row first, even with every clock right. Without this step such a `done` would be a 503 every time it lost that race.

The marker is what makes the id unique. The same event sent again later has a later `received`, so its EVENT key is new, but its marker is taken, so the transaction is cancelled and nothing is stored twice.

## Faults

- **A fault of the store** (the table is down, a call times out, access is refused, a write is cancelled with no marker) is a `StoreError`. So is an owner transaction (a retire, a topic publish) that is cancelled for any reason but a lost race: only `ConditionalCheckFailed` (a row is not as it was read: the topics revision, the feed, the topic) and `TransactionConflict` are read again and tried again, up to 3 times; a throttled, refused or unexplained cancel is a 503 at once, after one try. The route answers 503, logs `the study store failed` with the fault, and says nothing of it to the phone.
- **A fault of S3** (down, throttled, access refused, a manifest over the cap, no size in the answer) is an `UploadError`, and **a fault of Polly** (down, throttled, refused, too slow, an answer that is not an MP3) is a `SpeechError`. The owner route answers 503 for either, naming S3 or speech, and logs the fault once. Each names its kind (`S3 did not answer: ThrottlingException`) and never the bucket, the key, the account or the text.
- **Anything else** (a damaged feed, a bug) is not caught here. The gate logs it and answers a plain 500 that shows nothing of it.
- **No answer is a 403**, because CloudFront would turn it into the login page. A wrong or missing owner token is a 401. The sweep in `respond.test.ts` includes these routes and every owner route, with more than 150 requests.

## Not proven on AWS

Like the gate, these routes have run only against a fake table (`src/testing/fake-dynamo.ts`), which knows only the calls and expressions listed above and fails a read that is not consistent. Not proven: that DynamoDB accepts the two conditions and the transaction as written, that a cancelled transaction names itself `TransactionCanceledException`, and that a transaction that clashes with another is cancelled as the fake does. The first deploy (T-4) must check these.

The owner routes have run only against fakes too: the table, an S3 bucket in memory (`src/testing/fake-s3.ts`, which checks a form's policy as S3 does) and Polly in memory (`src/testing/fake-polly.ts`). Not proven: that DynamoDB accepts the new conditions (`version = :expected`, `attribute_not_exists(pk) OR version < :version`), that a cancelled topic publish gives its `CancellationReasons` in the order of its parts (the topic first, as the fake does), the key condition `sk >= :since` and a transaction with an Update; that S3 accepts a form signed by the Lambda's role session (its token is among the fields), and refuses a file over the cap or of another type, as the fake does; that S3 answers 403 for a missing object, which is why a 403 on a read is read as missing; that the boundary allows `s3:GetObject` and `polly:SynthesizeSpeech` ([deploy.md](deploy.md) says how to look); and that Polly has the six voices, neural, in Sydney (the AWS docs say so). The first real publish and the first real speech call settle these.

The progress rows and the topic reset have run only against the fake table too. Not proven: that DynamoDB accepts the three update expressions of a PROGRESS row (`SET lastDoneAt = :received ADD doneCount :one`, `ADD doneCount :one`, `SET doneCount = :zero, resetAt = :at REMOVE lastDoneAt`) with their conditions, inside a transaction; that it names the parts of a cancelled transaction in their order, so that a refused progress update is told from a taken id; and that a reset of 33 items, 100 actions, is taken in one transaction while 101 is refused (the fake refuses more than 100 actions, or two on one item, as the AWS page "Amazon DynamoDB Transactions: How it works" says DynamoDB does). The first deploy after this change must check these.

## Tests

`npm test -w packages/api`. The test files that show each part:

| File                                                                      | What it shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `events.test.ts`                                                          | one batch, the same batch twice and at once, `at` and `received`, a reused id, bad events by index, bad batches, the store down at the start and midway                                                                                                                                                                                                                                                                                                                                             |
| `dynamo-store.test.ts`, `dynamo-store-feed.test.ts`                       | the table layout, an event stored once (30 at once), a conflict, a cancel with no marker, paging, damaged items, every fault                                                                                                                                                                                                                                                                                                                                                                        |
| `dynamo-store-progress.test.ts`                                           | a done counted in its own transaction with no Query, no row for an item with no done, a resent done counted once (30 at once too, and after a reset), a late done after a reset (an earlier `at`), a done before the reset or in its millisecond stored and not counted, an earlier done keeping the later time, the table down, a clash, the row unreadable, a row that keeps refusing (3 tries), a throttled cancel (1 try)                                                                       |
| `dynamo-store-reset.test.ts`                                              | a reset: one `reset` event per item with a fresh id and session, the rows at 0, the revision moved, one transaction; progress before and after it, and a late done after it; history kept; 33 items and not 34; an unknown, retired or damaged topic; another topic write moving the revision between the read and the write, a later row, a clash (stale); a reset and a done in one millisecond, in either order and at once; the table down at each step, a throttled cancel, a damaged revision |
| `feed.test.ts`, `items.test.ts`, `topics.test.ts`                         | version 0, a set feed, the fetch time, sorting, retired and damaged items and topics, the store down                                                                                                                                                                                                                                                                                                                                                                                                |
| `progress.test.ts`                                                        | the progress list: empty, made by done events, a reset item at 0, no entry for an item with no done, by item id across pages, damaged rows left out and logged, the store down at any page                                                                                                                                                                                                                                                                                                          |
| `reset.test.ts`                                                           | a reset answered in the topic's order with its time, a bad body (400, nothing read), an unknown or retired topic (404), more than 33 items (409), another topic write moving the revision between the read and the write (read again, 200; or every time, 409 after 3 tries), a lost race tried again at a fresh time, 3 lost races (409), a row with a later time passed by the clock, two resets at once, the store down at each step (503, nothing written)                                      |
| `routes.test.ts`                                                          | each route through the gate, 405 and 404, the POST rules on `/api/events` and `/api/topics/reset`, a 64 KiB body, 503 and not 500                                                                                                                                                                                                                                                                                                                                                                   |
| `respond.test.ts`                                                         | the sweep that shows no answer is a 403: the phone's routes, and every owner route with every refusal and fault it has                                                                                                                                                                                                                                                                                                                                                                              |
| `owner/token.test.ts`                                                     | the owner token: right, missing, wrong, none stored; 30 wrong at once count 5; a right token never locked out; no log line holds a token                                                                                                                                                                                                                                                                                                                                                            |
| `owner/dynamo-owner-store*.test.ts`                                       | results in pages with no event lost, the feed set at a version (exactly one of two wins), items and topics put live at a higher version, retire in a transaction, races                                                                                                                                                                                                                                                                                                                             |
| `owner/results.test.ts`, `feed.test.ts`, `items.test.ts`, `stats.test.ts` | the owner's results, feed and item list, every refusal, the store down                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `owner/stats-reset.test.ts`                                               | the resets of an item (how many, the latest time, never a studied time or a session), the scores after the latest reset only, by the server's time, an event in the reset's millisecond left out, several resets, the order of the events                                                                                                                                                                                                                                                           |
| `owner/s3-uploads.test.ts`, `publish*.test.ts`                            | the form's policy decoded, and each way a publish can go wrong, with the old version still live                                                                                                                                                                                                                                                                                                                                                                                                     |
| `owner/retire.test.ts`, `speech.test.ts`, `polly.test.ts`                 | retire (feed, index, results, refused while a live topic lists the item), speech (cap, voices, Polly throttled, down, slow)                                                                                                                                                                                                                                                                                                                                                                         |
| `owner/topics-list.test.ts`                                               | the owner's list is the app's list: live topics in order, retired ones left out, the store down                                                                                                                                                                                                                                                                                                                                                                                                     |
| `owner/topics-retire.test.ts`                                             | a topic retired (out of the list, items kept and freed), retired twice, not there, the topics changing under it (409), a bad body, the store down at the read and at the write                                                                                                                                                                                                                                                                                                                      |
| `owner/topics-publish*.test.ts`                                           | a topic published, replaced at a higher version, refused at the same or a lower one, brought back from retired, a bad body, the store down; an unknown, a retired and a taken item, each by its place, items freed by a retire or a new version; two publishes of one item at once, and the topics moving under a publish once and three times                                                                                                                                                      |
| `owner/router.test.ts`, `lambda.test.ts`                                  | each owner route end to end through the gate, the reset at the owner's address and the phone's, the token on a GET and a POST route, the rules for a POST on each, the whole Lambda                                                                                                                                                                                                                                                                                                                 |
