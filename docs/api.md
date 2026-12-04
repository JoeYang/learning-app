# The study routes

Three routes in `packages/api` carry what the app needs between the phone and Claude (design 5.3 and 5.5): the phone sends its answers, and reads the feed and the index of items. They sit behind the login gate ([gate.md](gate.md)). Owner routes, setting the feed and publishing are not here: they are the owner API's job (T-8).

```
phone ──► CloudFront (signed cookies) ──► Lambda: respond() ── /api/login ──► the gate
                                                   │ every other address
                                                   ▼
                                           createRoutes() ── POST /api/events ─► events.ts ─┐
                                                          ── GET  /api/feed   ─► feed.ts   ─┼─► StudyStore ─► DynamoDB
                                                          ── GET  /api/items  ─► items.ts  ─┘   (dynamo-store.ts)
```

## The routes

| Route         | Method | What it does                                                                    |
| ------------- | ------ | ------------------------------------------------------------------------------- |
| `/api/events` | POST   | Stores a batch of events, each once, by its id. Adds the server's time to each. |
| `/api/feed`   | GET    | Answers the feed with its version, and records the time of the fetch.           |
| `/api/items`  | GET    | Answers the published items that are not retired.                               |

Another method on one of these is a 405. Any other address is a 404 (`{"error": "no such address"}`). Every answer is JSON, is not cached and has no CORS header: the gate sets that for all of them (see gate.md).

An error answer is always `{"error": "<text>"}`. The text is for a person to read. A program should read the status.

### The rules of the gate that apply

`POST /api/events` is a POST, so the gate's rules for every POST are applied before the batch is read (gate.md, "Every POST"). A POST that fails one of them stores nothing:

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

## The table

One DynamoDB table with string keys `pk` and `sk`, the same table as the gate's counts (gate.md). The code is `dynamo-store.ts`.

| `pk`    | `sk`               | Attributes                                                                                   | Written by                                   | Read by                                       |
| ------- | ------------------ | -------------------------------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------- |
| `EVENT` | `<received>#<id>`  | `event` (S): the stored event as JSON, with `received`                                       | `POST /api/events`                           | the owner API, for results                    |
| `ID`    | `<id>`             | `ref` (S): the `sk` of the EVENT item                                                        | `POST /api/events`, in the same transaction  | `POST /api/events`, when a write is cancelled |
| `FEED`  | `current`          | `version` (N), `entries` (S): the list of feed entries as JSON                               | the owner API (T-8), when Claude sets a feed | `GET /api/feed`                               |
| `FEED`  | `fetched`          | `fetchedAt` (S): the latest fetch, as `2026-12-04T09:30:00.123Z`                             | `GET /api/feed`                              | the owner API, to tell Claude                 |
| `ITEM`  | `<id>`             | `manifest` (S): the manifest as JSON, `publishedAt` (S), `retired` (BOOL, true once retired) | the owner API (T-8), on publish and retire   | `GET /api/items`                              |
| `TRY`   | `<scope>#<window>` | the gate's counts (gate.md)                                                                  | the gate                                     | the gate                                      |

Notes for the owner API (T-8):

- **Times** are always the 24-character form from `Date.toISOString()`, so that text order is time order.
- **`received`** is the clock of the Lambda that took the request. Two Lambdas' clocks differ a little, and an event is stored after its `received` time is taken. To read "what arrived since T", Query `pk = EVENT` with `sk > <T>`, ask for an overlap (start a minute before the last read) and drop events whose id was seen. Events sent late from a tunnel have a late `received` and an early `at`: ask by `received`, not by `at`.
- **The feed** is written to `FEED current` only by the owner API. The phone's fetch writes `FEED fetched`, a different item, so they never race. `entries` must pass `feedSchema` (`version` and `entries`): a stored feed that does not is a 500 for the phone.
- **Retiring** an item sets `retired` to true on its ITEM item; the item and its results stay.
- **Items** are one ITEM item each, because one index item could pass DynamoDB's 400 KB item limit.

### DynamoDB calls and rights

| Call                 | Used for                                                                                                 | IAM action         |
| -------------------- | -------------------------------------------------------------------------------------------------------- | ------------------ |
| `TransactWriteItems` | Two Puts, each with `attribute_not_exists(pk)`: the EVENT item and the ID marker, together or not at all | `dynamodb:PutItem` |
| `GetItem`            | The ID marker and the stored event (after a cancel), and `FEED current`. Always `ConsistentRead`.        | `dynamodb:GetItem` |
| `PutItem`            | `FEED fetched`, with `attribute_not_exists(fetchedAt) OR fetchedAt < :at`                                | `dynamodb:PutItem` |
| `Query`              | `pk = ITEM`, page by page. Always `ConsistentRead`.                                                      | `dynamodb:Query`   |

AWS checks each Put inside a transaction as `dynamodb:PutItem` (["Using IAM with DynamoDB transactions"](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis-iam.html): permissions for `Put`, `Update`, `Delete` and `Get` follow the underlying operations; only `ConditionCheck` has its own action). So the role of T-4 (`GetItem`, `PutItem`, `UpdateItem`, `Query` on the table) covers these routes, and no file under `infra/` changes.

### How an event is stored once

1. One transaction puts `EVENT <received>#<id>` and `ID <id>`, each only if its key is free.
2. If it works, the event is `stored`.
3. If it is cancelled, an earlier write holds the id (or the transaction clashed with another). The ID marker is read. The marker says where the first event is; that event is read and compared with this one, ignoring `received`. Equal: `already` (it goes into `stored`). Different: `conflict` (refused, and the first is kept).
4. A cancel with no marker is not a duplicate. It is a `StoreError`, so a 503, and the phone sends the batch again. Any other fault of the table is a `StoreError` too.

The marker is what makes the id unique. The same event sent again later has a later `received`, so its EVENT key is new, but its marker is taken, so the transaction is cancelled and nothing is stored twice.

## Faults

- **A fault of the store** (the table is down, a call times out, access is refused, a write is cancelled with no marker) is a `StoreError`. The route answers 503, logs `the study store failed` with the fault, and says nothing of it to the phone.
- **Anything else** (a damaged feed, a bug) is not caught here. The gate logs it and answers a plain 500 that shows nothing of it.
- **No answer is a 403**, because CloudFront would turn it into the login page. The sweep in `respond.test.ts` includes these routes.

## Not proven on AWS

Like the gate, these routes have run only against a fake table (`src/testing/fake-dynamo.ts`), which knows only the calls and expressions listed above and fails a read that is not consistent. Not proven: that DynamoDB accepts the two conditions and the transaction as written, that a cancelled transaction names itself `TransactionCanceledException`, and that a transaction that clashes with another is cancelled as the fake does. The first deploy (T-4) must check these.

## Tests

`npm test -w packages/api`. The test files that show each part:

| File                                                | What it shows                                                                                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `events.test.ts`                                    | one batch, the same batch twice and at once, `at` and `received`, a reused id, bad events by index, bad batches, the store down at the start and midway |
| `dynamo-store.test.ts`, `dynamo-store-feed.test.ts` | the table layout, an event stored once (30 at once), a conflict, a cancel with no marker, paging, damaged items, every fault                            |
| `feed.test.ts`, `items.test.ts`                     | version 0, a set feed, the fetch time, sorting, retired and damaged items, the store down                                                               |
| `routes.test.ts`                                    | each route through the gate, 405 and 404, the POST rules on `/api/events`, a 64 KiB body, 503 and not 500                                               |
| `respond.test.ts`                                   | the sweep that shows no answer is a 403                                                                                                                 |
