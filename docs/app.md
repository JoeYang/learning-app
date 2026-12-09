# The app

`packages/app` is the phone app: React and Vite, the Preprint look, phone first. This file describes what the session player does and the rules it follows (design 5.1, Figure 1 B to D). It also describes the feed, the Library and Progress screens and the two-pane layout (T-12). T-13 built the offline layer on it (saving items for offline use, sending the outbox, the service worker, the Settings screen and the wake lock): that is in [offline.md](offline.md).

The player itself queues each answer as an event in a local outbox. It never sends them: the sender of the offline layer does, with `services.offline`.

## The spike results this build relies on

The iPhone checks are in [spike-checklist.md](spike-checklist.md). The person ran them on 2026-12-05 on an iPhone with iOS 27.x, and recorded checks 1 to 7 as passed. This build relies on two risks:

| Risk | Checks     | Result | What the build relies on                                                                                                                                                                               |
| ---- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R2   | 1, 2 and 7 | passed | A saved single-file item (a slide with its sound inside) plays in a sandboxed frame from a `blob:` address, with the network off, in Safari and in the Home Screen app. No `srcdoc` fallback is built. |
| R4   | 3 and 7    | passed | One tap in the frame starts its sound, from the `blob:` address. The item plays its own sound. The app does not play the audio of a deck.                                                              |

The same results also say that the lock-screen controls of a listen work (R1: checks 4 and 7) and that the Home Screen app keeps its login (R3: check 6). Check 8 (R3, a week later) is not recorded yet. It does not change this build: T-13 owns it.

## The frame attributes

Taken from `tools/spike/site/spike.js` (`showFrame`), which is the code that passed R2 and R4 on the phone. `item/ItemFrame.tsx` does the same:

- The item is a `blob:` address made from the entry file (`URL.createObjectURL`, as `text/html`).
- The frame is an `iframe` with `sandbox="allow-scripts"` and nothing else: no `allow-same-origin`, so the frame has no origin (`window.origin` is the string `"null"`), and it can read no cookie, no storage and nothing of the page around it.
- The `sandbox` attribute is set before `src`, so that the first load is already sandboxed. The frame is made with the DOM (`document.createElement`), not with JSX, so that the order is not up to React.
- The address is revoked when the frame goes (`URL.revokeObjectURL`).
- The host takes a message only from `frame.contentWindow`. The app adds more rules (see "The item host" below).
- What an item or a manifest says is shown as text, never run as markup. `dangerouslySetInnerHTML` is not used anywhere in the app.

## The routes

CloudFront has no single-page fallback: an unknown path is a 403 that shows the login page. So the app lives at one address and keeps its screen in the hash. `src/route.ts` reads it (no router package).

| Hash                    | Screen                                                                                                                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `#/` (or none)          | The feed, today's cards (`screens/Home.tsx`; T-13's plan calls it `Feed.tsx`), with the Resume card on top when a session was left in the middle. See "The feed".                                  |
| `#/library`             | The Library: the topics, folded by screen, and Other. See "Library".                                                                                                                               |
| `#/topic/<topic>`       | A topic of the Library: its summary, Continue, and its phases and items. `<topic>` must be a slug. See "The topic page".                                                                           |
| `#/settings`            | Settings (`screens/Settings.tsx`): the auto-save switch, the app version and the storage state, reached by the gear on Home. See [offline.md](offline.md).                                         |
| `#/progress`            | Progress: done counts from the server, scores from this phone. See "Progress".                                                                                                                     |
| `#/start/<item>`        | Builds a session on the item from the index, saves it with the feed version, and replaces the hash with `#/session`, so that a reload does not start it again. `<item>` must be a slug (`slugId`). |
| `#/session`             | The current session, at the step where it is.                                                                                                                                                      |
| `#/look/<item>/<slide>` | Look again: the item opens at that slide, and what it posts is ignored. `<slide>` is a whole number, 1 or more, with no sign and no leading zero.                                                  |

Any other hash (`#/library/x` too), a bad item or topic id and a bad slide go Home. Start shows "Starting…", then the session. A failure shows its words with Retry (or a link to `/login.html` when the gate said no). An unknown item says so, with a way home.

## The session

A session is **one item**, then its **check**, then the done screen (Figure 1). It has no warm-up: a session saved before warm-ups were taken out may still hold warm-up questions, and one that stopped in a warm-up resumes at its main item (see "The saved session and the outbox"). `session/plan.ts` builds it, `session/machine.ts` runs it, `session/summary.ts` reads it for the done screen.

**Plan** (`newSession`):

- `newSession(itemId, index, feedVersion, now, newId)` starts at the main step. It reads no history, and the feed entry's `warmup` refs and the fallback's picks are not used: the feed is read for its version only.
- The main item is the manifest of the items index. It is copied into the state, with the feed version (`feedVersion`, see below), so that a resume needs no feed and keeps the version it began with.
- The check is chosen when the main step ends (`pickCheck`): at most 3 of the item's questions. First those missed in the main step (the first answer to them was not right), then those not asked, then the rest, each group in the order of the manifest. A quiz has no check step, and neither has an item with no questions.

**Rules** (`reduce(state, action, now)` answers `{ state, events }`). An action that does not fit changes nothing: the same state object comes back, with no events. Every change adds one to `rev`. The state that was given is never changed.

- A question of the app (quiz, check) is marked on the first tap: the right answer and the why show at once. There is no second try, so `firstTry` is true. A second tap on the same question is ignored. Next comes only after an answer, so a double tap moves on once. Skip moves on with no event, and counts as a miss.
- A deck or an html item runs in the frame. Its `progress`, `answer` and `done` are taken only in the main step of a deck or an html item. A progress that is the one kept already (as when a resumed deck says where it is) is not news. An answer is taken only for a question of the manifest, and is marked by the key of the manifest, not by the `correct` the item sends. It records the slide that the item last reported (else the slide the manifest names for the question, else none).
- A listen is played by the app. `done` is made when the audio ends. Its position is kept.
- A quiz shows all its questions, one at a time, in the main step. The last answer (or skip) makes the `done` event.
- After `done` the person taps **Continue**. **Finish** leaves an item that never calls `done`, with no `done` event. Messages in the wrong step, and answers for questions that the manifest does not have, are ignored.
- The done screen shows the score of each step (the first answer to a question counts: a retry that the item allows does not turn a miss into a hit), then each miss with the answer chosen, the right answer and the why. The answers of a warm-up, in a session saved before warm-ups were taken out, are not scored or listed. A miss of a deck or an html item links "Look again: slide N" when its answer has a slide. A quiz or listen miss shows the why only. Then the rating: "Too easy", "About right" or "Too hard", one tap, which can change. Each change is one `rating` event; the same rating again is none. **Home** and **Start next** forget the session (a finished session stays as history); see "The done screen".
- Closing a screen with ✕ goes to the feed and keeps the session. The feed offers **Resume** (the card says where it stopped) or **Discard**.

**Events.** Every answer, progress, done and rating is one event (`studyEventInput`, parsed by `makeEvent`) with a new UUID, the time, the session id and the right `item`. An answer of the main item has the step `main`, and of the check `check`. The step `warmup` stays in `ANSWER_STEPS` for the events and the saved answers of sessions from before warm-ups were taken out; the app makes none.

## The feed

`#/` is today's feed (design 5.5, Figure 1A), in `screens/Home.tsx`. It loads the current session, the feed, the items index and the finished sessions (`feed/useTodayData.ts`). The **Resume card** stays on top, with its dropped note and Discard, and while a session is in progress every Start is a disabled button. Below come the first three cards of `todayCards`, and the rest under a "Later (n)" disclosure. A card (`components/FeedCard.tsx`) shows the title, the minutes, the track and kind, the strip of the steps it will have (a step with no question is dashed), and Claude's why or "picked by the app", with Start. With no card at all, a note says everything is done and links to the Library.

A failure of the feed or the index shows `LoadError`: Sign in on a 403, Retry on a network error, a 5xx or a feed that is not JSON. The Resume card shows anyway. A failure of the history (`listFinished`), or no IndexedDB, gives an empty history and no error. The bottom bar is the tab bar (Home, Library, Progress, with the ids `home`, `library` and `progress`: `TABS` in `route.ts`), each tab at least 44 px high. Settings has Home current.

**How cards drop off.** A session records the feed version it began under (`feedVersion` in the saved record: a number, or null for a record saved before T-12, which still loads; `SAVED_VERSION` stays 1). `todayCards` takes Claude's entries by rank, and leaves out an entry whose item is not in the index and one whose item has a finished session with the same `feedVersion` as the feed now. The positions close up. A new version of the feed brings the item back. The caveat: an item that Claude retires is gone from the index, so its entry is not shown, and a session of it still counts in the history. Retiring an item that the feed names also writes the feed at the next version (see `docs/api.md`, `POST /api/owner/retire`), so every card done under the old version comes back until Claude sets the feed again.

**Today's cards for T-13.** `todayCards(feed, index, finished)` in `feed/today.ts` returns `Card[]` (`feed/card.ts`: `manifest`, `position`, `why`, `source` `"claude"` or `"app"`, `checkCount`, `minutes`). `minutes` is the manifest's minutes, plus 2 with a check (a quiz has none; the check has at most `CHECK_MAX` questions). T-13 reads it to know which items to save for offline use.

## The fallback rules

When Claude has not set the feed, the app still offers something. The rules live in `feed/fallback.ts`, with the shapes it reads in `feed/types.ts`. It is a small pure module that a person may rewrite: it imports types only, and reads no clock, store, network or randomness. Its header comment states the rules, and this page does not repeat them, so that it stays true after a rewrite. The interface the app depends on:

- `fallbackOrder(live: LiveItem[], done: DoneItem[]): string[]`: the item ids to offer, in order. Used when Claude's list is empty or used up; those cards say "picked by the app".
- `fallbackWarmups({ questions, done, answers, mainItem, max? }: WarmupInput): QuestionRef[]`: the warm-up questions to ask when none were chosen. It never takes one from `mainItem`. Nothing calls it any more: warm-ups were taken out of the session, and the feed (with this module) goes in a later change.

The app calls `fallbackOrder` only from `feed/today.ts` (`todayCards`). `feed/history.ts` turns the finished sessions into `DoneItem` and `PastAnswer` lists (oldest first), and the index into `LiveItem` and `QuestionRef` lists.

## The done screen

On the done screen (`screens/DoneScreen.tsx`) the bottom bar has **Home** and, when the feed has a card after this session, **Start next** with that card's title. Both forget the current session first (its events stay in the outbox). Home goes to the feed, and Start next to `#/start/<next item>`. The next card is the first of `todayCards` with this session counted as finished. While the feed loads, or when it fails, only Home shows, with no alert.

## Library

`#/library` (`screens/Library.tsx`) lists the topics, from the catalog hook. What it shows is `libraryView` (`topics/library.ts`, tested in Vitest), so the screen counts nothing itself. An item is done by the model's rule: the server counts a `done` of it since its latest reset, or one waits in this phone's outbox.

- **The topics.** Each topic made for this screen (`useScreen`) is a card with its title, its summary, "n of m done", a tag (new, in progress or finished) and Open, to its page (see "The topic page"). They keep the server's order, with the finished ones after the rest. A topic with no live item (every item it lists was retired) says "No items to study", has no tag and comes last. It still opens, and its page says why it has no Continue.
- **The fold.** The topics made for the other screen are folded, in the same order, in a `<details>` named "Desktop topics (n)" on a phone and "Phone topics (n)" on a desktop (from 1024 px). Its summary has a marker, ▸ closed and ▾ open, drawn in `app.css` because a flex summary loses the browser's own; and the list inside is named "Desktop topics" or "Phone topics" for a screen reader. They open like the others. The fold changes when the window crosses 1024 px.
- **Other.** The live items in no topic, in the order of the index, each with its kind, minutes and tag, and a link, as on a topic page (`topics/item-link.ts`): the half-finished item is "in progress" and has Resume (`#/session`), so that a tap goes back to its place and does not start it again; any other item is "new" or "done" and has Start (`#/start/<item>`).
- **The other states.** "Loading…" while the catalog loads. A failed route (the items, the topics or the progress) shows `LoadError` with Retry and no part of the catalog: with no topics every item would sit under Other, and with no progress every count would be wrong. The copy on the phone gets the same note as the topic page. With no topic and no item it says "Nothing in the Library yet."

## The topic page

`#/topic/<topic>` (`screens/TopicPage.tsx`) shows one topic from the catalog hook. What it shows is `topicPageView` (`topics/topic-page.ts`, tested in Vitest), so the screen only draws it and works out no count and no Continue of its own:

- **The topic.** At the top, a link back to the Library ("‹ Library", named "Back to the Library"), in every state: the app on the Home Screen of an iPhone has no back button. Then its title (also in the top bar), its summary, and how many of its live items are done ("1 of 3 done"). The tab bar has Library current.
- **Continue.** A button to the model's `continueTarget`: the half-finished item, else the first item that is not done, in phase order. When there is none, the page says why in its place: "Every item is done." for a finished topic, or "This topic has no items to study now." for a topic with no live item. So there is never a button that leads nowhere.
- **The phases.** In order, each with its title, "n of m done" and a tick when every item of it is done, and its items in the topic's order. Each item has a tick when it is done, its kind and minutes, a tag (new, done or in progress), and a link: Start (`#/start/<item>`, a done item too), or Resume (`#/session`) for the half-finished item, because a new start would replace the session in progress. Continue opens its item the same way.
- **Missing items.** The ids the topic lists that are not live items are counted: "1 of its items is not in the Library now." A topic with no live item says it once, in place of Continue, with no count and no line of missing items.
- **The other states.** The page keeps its heading in every state: "Topic" (`pageTitle`) until there is a topic to name. "Loading…" while the catalog loads. A failed route shows `LoadError` with Retry, and no part of the topic. When the catalog is the copy on the phone (`fromCopy`: no signal, a timeout or signed out), a note says "Showing the last copy saved on this phone. The done counts may be out of date." (`components/CopyNote.tsx`, the note of the Progress screen too), so that old progress is never taken for fresh. A topic id that the catalog has not got says so, with a link to the Library. A topic made for the other screen opens like any other.

## Progress

`#/progress` (`screens/Progress.tsx`, with `feed/progress.ts`) is on the topic model. It calls `useCatalog()` and `useFinished()` (`feed/useFinished.ts`, on `loadFinished` in `feed/finished.ts`: this phone's finished sessions, newest first; null while they are read, and empty when the store did not open or cannot list them), and draws `progressView(data, finished)`: `loading`, `failed` or `ready`. A failed route is the hook's: its error in `LoadError` with Retry, and nothing else of the screen, so there is never half a catalog.

- **Topics.** One row for each topic, in the server's order, with "n of m done", and then one "Other" row for the live items in no topic (none when every item is in a topic). The counts are the model's `done` and `total`: the server's progress, or a `done` waiting in the outbox. The screen counts nothing from sessions, so an item done on another device is done here with no session for it, and a phone with no session shows the same counts. A `done` that still waits in the outbox counts toward the topic's done even when its session ended before a reset made on another device (the server will count it when it gets it, after the reset), while that session is left out of the scores. A topic is listed whichever screen it is for (folding is for Library and Home). With no topic and no item it says "No topics yet."
- **Sessions, scores and ratings.** They are this phone's own finished sessions (`summarizeProgress`): "n sessions · m min", and the last 10 newest first, each with its score for each step and its rating. A session counts only when it ended after the latest reset of its topic: the latest `resetAt` of the topic's live items (an item in no topic uses its own). One that ended at the very time of the reset is before it, as on the server. The reset is the server's time and the end of a session is this phone's clock, so a clock that is off can keep or drop a session near a reset: there is nothing else to compare. A session of an item that is not live has no topic to know a reset by, and counts. With no session left it says "Nothing yet. Finish a session and it shows here.", and the topics show all the same.
- **The copy.** When the catalog is the last fetched copy (`fromCopy`), a note above the topics says "Showing the last copy saved on this phone. The done counts may be out of date." (`components/CopyNote.tsx`, the note the Library and the topic page show too). A fault of the server is not hidden behind the copy: it is `failed`.
- A line at the end says that the done counts are from the server and the scores and ratings from this phone.

## The topic model

The screens are moving from the feed to topics (online first: the server is the source of truth for progress and resets). `topics/model.ts` (`buildCatalog`, with its shapes in `topics/types.ts`) groups every live item into the live topics. It is a pure function of the server's three answers (`GET /api/items`, `GET /api/topics` and `GET /api/progress`, see [api.md](api.md)), of the items whose `done` waits in this phone's outbox, and of its current session. Library, Progress and Home move to it one at a time: the section of each screen says whether it uses it.

- **Grouping.** The topics keep the server's order, and each its phases and items in the topic's order. An id that a topic lists and that is not a live item (a retired one) is left out, not counted, and named in the topic's `missing`, so that a screen can say so. A phase with no live item is left out; a topic is kept even with none (0 of 0, `new`). An item is in one live topic at most; should two topics list one, the first has it. The live items in no topic are `other`, shown under "Other", in the order of the index. Progress and sessions of an item that is not live are ignored.
- **Done rule.** An item is done when the server counts a `done` of it since its latest reset (its progress), or when a `done` event of it still waits in this phone's outbox (`OutboxStore.waitingDone`, see [offline.md](offline.md)). The outbox part only covers the time before the sender has sent it. Nothing is compared by time: the server orders by when it gets an event, never by the phone's `at`, so a waiting `done` will count there too, even after a reset. A session that sent no `done` never counts: Finish on an item that never calls done ends with none, and a `done` the server refused has left the outbox. Once a `done` is stored it leaves the outbox and counts only through the progress. (This replaces the rule first planned for this model, a local finished session newer than the reset: that counted sessions that sent no `done`, and depended on the phone's clock.)
- **Done, total and state.** Each topic has `done` and `total` (its live items), and a state: `finished` when every live item is done (and it has at least one), `in-progress` when some are done or one is half-finished, else `new`. The **half-finished** item is the item of the current session while that session is not finished (`SessionStore.peekCurrent`, which reads and drops nothing).
- **Reset time.** Each item has `resetAt`: the server's time of its latest reset from the progress, or null when it was never reset or has no entry. It plays no part in the done rule. The Progress screen reads it to drop this phone's sessions from before a reset (see "Progress").
- **Continue.** `continueTarget(topic)` is the topic's half-finished item, else its first item that is not done, in phase order, else none (a finished topic, or one with no live item). Nothing is based on dates. The half-finished item wins even when it is done (a done item studied again), so that Continue goes back to the session in progress.
- **Screen and folding.** `useScreen()` (`topics/useScreen.ts`, on `topics/screen.ts`) is `desktop` from 1024 px wide, the breakpoint of the desktop layout (a test checks that `app.css` asks the same query), else `phone`; with no `matchMedia` it is `phone`. It changes when the window crosses the breakpoint. `isFolded(topic, screen)` is true when the topic's `screen` is not this one: on a phone the desktop topics are folded, on a desktop the phone topics. A folded topic can still be opened.

### The catalog hook

`useCatalog()` (`feed/useCatalog.ts`, beside `useTodayData`, which stays until the screens have moved) is what a screen calls: it gives `{ data, retry }`, where `data` is `loading` first and then the answer of `loadCatalog` below, and `retry` loads again from `loading`. The hook is a thin wrapper: the state, `retry` (an answer of an earlier load that comes after a retry is not heard) and loading once however often it is started are `createCatalogLoader`, and what it reads from the services is `catalogDeps`, both in `feed/catalog-loader.ts` and tested in Vitest; `useScreen` is the same over `currentScreen` and `watchScreen`. The hooks themselves have no test of their own: the Playwright specs of the screens that use them test them (see the section of each screen). `catalogDeps` reads the three routes through the saved source's `answers`, where each answer says whether it was the copy (`fromNetwork` of the plain source, all fresh, without the offline layer), the current session from the session store, and the items whose `done` waits in the outbox from the offline layer.

`feed/catalog.ts` (`loadCatalog`) loads what the model needs, all at once: `items()`, `topics()` and `progress()` of the content source (with the copies in front on the page, see [offline.md](offline.md)), this phone's outbox (`waitingDone`, read before the progress is asked for, so that a `done` the sender settles in between is in one or the other; each load sends its own progress request, never one that another load sent before this outbox read) and its current session. Its answer (`CatalogData`) is one of:

| State     | When                                                                                                                                                                | What it holds                                                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ready`   | the three routes answered, from the network or from the copy                                                                                                        | the `catalog`, and `fromCopy`: true when the answer of the items, the topics or the progress of this load was the last fetched copy (each answer says it for itself), which a screen must say |
| `failed`  | one of the routes could not be had, not even from a copy: a 503 or another fault of the server, an answer that is not JSON or not the schema, no signal and no copy | `route` (`items`, `topics` or `progress`: the first that failed) and `error`, a `ContentError` whose kind and words say why (as `LoadError`)                                                  |
| `loading` | before the answer (the hook's first state)                                                                                                                          |                                                                                                                                                                                               |

No part of the catalog is shown when a route fails: with no topics every item would sit under "Other", and with no progress the done counts would be wrong. A fault of the server is never hidden behind the copy (`withSaved` uses the copy only with no signal, a timeout or signed out), so stale progress is never shown as fresh. A failure to read the outbox or the session is not an error: no `done` is waiting, and nothing is half-finished. An error that is not a `ContentError` becomes a `status` error that names the route.

## The two-pane layout

From 720 to 1023 px wide (Figure 2), Home's list sits beside the session and look screens (`components/HomeAside.tsx`, wired in `App.tsx`). It is an `<aside aria-label="Home">` that lists `todayCards` with their minutes and marks the item that is playing with `aria-current`. It is for looking only: it holds no button, link, step strip, question or alert, and it renders nothing when anything fails to load. Below 720 px it is hidden and the screens stand alone. From 1024 px the desktop layout takes over, and the aside is hidden.

## The desktop layout

From 1024 px wide (`app.css`, "The desktop layout"):

- Home, Library, Progress, Settings and the question steps get a column of 960 px (`--measure-wide`) in place of 680 px.
- A screen that holds an item frame (the main step of a deck or an html item, and Look again) fills the window like a presentation. `Screen` marks it `app--frame` when it is `flush`. The frame takes all the room between the top bar and step strip and the bottom bar, and the deck scales its slide (a page of 800 x 500, or the page of its look: see [kits.md](kits.md)) to that room: about 1000 px wide on a 1440 x 900 laptop, against 660 px in the column. The buttons of the bottom bar stay at most 680 px wide, centred.
- Home's list is not shown beside a session.

The phone layout is unchanged. `e2e/feed.spec.ts` tests the edges (719, 720, 1023 and 1024 px) and the desktop sizes.

## The start message

When the frame has loaded, the app posts it `{ bridge: 1, type: "start", at, theme }` with the target origin `"*"` (the frame has no origin to name). `at` is the slide to open: 1 for a new session, the saved slide for a resume (and for Look again). `theme` is the theme of the app. The kits bridge client gives it to the item as `study.onStart` (see [kits.md](kits.md) and [content-format.md](content-format.md)); the deck template opens at that slide and wears the theme. The app accepts nothing from the frame until it has sent `start`: otherwise the first `progress` of a deck, posted before the start arrived, would overwrite the saved slide.

## The item host

`item/bridge-host.ts` (`acceptMessage`) decides whether a message is the item's. All of these must hold, or the message is dropped:

1. `event.source` is the `contentWindow` of the frame. A foreign frame, a frame inside the item (it has the origin `null` too) and the window of the app itself fail here.
2. `event.origin` is `"null"`, the origin of a sandboxed frame.
3. The app has sent `start`.
4. The data parses with the bridge schema: a known version, no extra key, the right fields. The `start` message is not one an item may post.
5. The item is a deck or an html item, and an answer names a question of the manifest.

`e2e/item-sandbox.spec.ts` runs a hostile item (`e2e/fixtures/hostile.html`) that tries the cookie, `localStorage`, `sessionStorage`, IndexedDB, the parent document, the top location, the parent's storage, a popup, a top navigation and a credentialed fetch, and a frame inside it that forges an answer and a done. Every try is blocked. A foreign frame and the app's own window post forged messages too. Only the item's own progress makes an event.

## The listen

`listen/ListenPlayer.tsx` plays the entry Blob from a `blob:` address after a tap on Play (a phone does not let a page start sound by itself). Where the browser has the Media Session, `listen/media-session.ts` sets the title, the track as the artist, and the play, pause, seek back, seek forward and stop handlers (10 seconds, or what the phone asks). A browser that has none, or refuses one action, still plays. The position is saved on pause, on a seek, every 5 seconds and on `pagehide`. It opens at the saved position as soon as the length is known (a phone may say 0 at first), and from 0 when the position is at the end. The end of the audio makes `done`.

## The content source

`content/source.ts` is the interface (`feed()`, `items()`, `topics()`, `progress()`, `entry(manifest)`), and `content/http-source.ts` reads from the site with same-origin credentials and a limit of 15 seconds on each request. `offline/create-offline.ts` puts the saved copies in front of it (`withSaved`, see [offline.md](offline.md)). The feed, the index, the topics (`GET /api/topics`) and the progress (`GET /api/progress`) are parsed with the schema. The entry is `GET /items/<id>/<version>/<entry>`, read as a Blob, and refused when it is over `ITEM_MAX_BYTES` (by `Content-Length` first, then while it is read). A failure is a `ContentError` with a kind: `offline` (the request never reached a server), `timeout`, `signed-out` (a 403, the gate), `not-found` (404), `status` (any other answer), `invalid` (not JSON, or a record the schema refuses) and `too-big`.

## The saved session and the outbox (IndexedDB)

`store/db.ts` opens the database `study`, version 2, and `store/idb-store.ts` keeps the sessions and the outbox in it. The offline stores (`offline/idb-offline.ts`, see [offline.md](offline.md)) use the same connection layout. Version 1 had the first three stores; version 2 adds the last three. An upgrade keeps everything that is there. A connection closes when another tab wants a newer version, and an open that another tab blocks is a `StoreError` of kind `open`.

| Store      | Key                                                      | Value                                                                                                                                                                                       |
| ---------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sessions` | the session id (out of line)                             | a saved record `{ version: 1, state }` (`session/saved.ts`). The state is the whole `SessionState`: the manifest, the step, the answers and the rest.                                       |
| `meta`     | `"current"`                                              | the id of the current session                                                                                                                                                               |
| `outbox`   | the event id (`keyPath: "id"`)                           | one event, as `studyEventInput` has it. An index `at` on its `at` lets T-13 read the oldest first.                                                                                          |
| `saved`    | `[id, version]` (`keyPath`)                              | a saved entry file: `{ id, version, bytes, type, savedAt }` (the bytes and the type, not a `Blob`: see [offline.md](offline.md)). An index `id` lists the versions of one item. (version 2) |
| `sync`     | `"feed"`, `"index"`, `"topics"`, `"progress"`, `"state"` | the copy of the feed, of the items index, of the topics and of the progress, and `{ lastSyncedAt, signedOut }`. (version 2; the keys `topics` and `progress` need no new version)           |
| `refused`  | the event id (`keyPath: "id"`)                           | an event the server will never store: `{ id, event, reason, at }`. It is kept and counted, not sent again. (version 2)                                                                      |

- A save writes the state, the id of the current session and its new events in **one transaction**, so the state and the queue never disagree. A put that throws aborts the whole save. Events are written with `put` by id, so an event is in the outbox once, however often it is saved.
- Every call waits for the one before it (50 quick saves leave the last one stored). A failed call changes nothing and does not stop the next.
- A record that fails `session/saved.ts` is **dropped**, with a note that says why: an unknown format version (the app says which it found and which it reads) or a damaged record (the first wrong field). It is deleted, so the note is shown once.
- **Sessions saved before warm-ups were taken out** still load, and `SAVED_VERSION` stays 1. `session/saved.ts` reads a record in the warm-up step as the main step, at its first place. It tolerates the two fields the old state had: `warmup` (the questions, checked as they were, then dropped: `SessionState` has none) and `feedVersion` (kept). The answers stay, warm-up answers too (the step `warmup` stays in `ANSWER_STEPS`, and `LIMITS.warmupMax` in the limit on answers); the done screen and Progress do not count them. A record that is damaged is still dropped, an old one too. `testing/old-saved.ts` holds records as the app saved them on 6 Dec 2026, and the tests read them.
- A finished session (`finishedAt` set) stays in `sessions` as history, and `listFinished` returns it, newest first. `clearCurrent` forgets which session is current. A session that was not finished is discarded with it. The outbox is never touched by a clear.
- When IndexedDB is missing or will not open, `store/open-store.ts` falls back to `store/memory-store.ts`: the session runs, `store.persistent` is false, and the screens say "This session is not saved on this phone." A save that fails at run time says the same, and the session goes on in memory. A session that could not be saved when it was started is handed to the session screen in memory (`services.handoff`).
- Any failure is a `StoreError` with a kind: `open`, `read`, `write` or `quota`.

## The look and Night

`styles/preprint.css` is copied unchanged from `.lavish/preprint.css` (and listed in `.prettierignore`). `styles/app.css` builds the phone-first shell of Figure 1 with its tokens only: a top bar, the step strip, the body, a bottom bar in thumb reach that respects the safe area, and tap targets of at least 44 px.

preprint.css is made for a page of text: it colours and underlines every link (`.pp a`), indents every list (`.pp ul, .pp ol`) and hyphenates. app.css overrides those three for the app's own controls, with more specific rules at its top: a link that is a button, a tab or an icon (Start, the tabs, the gear) looks like one, the cards, shelves, options and the strip sit flush with the text, and the app does not hyphenate. On top of the tokens it adds three of its own, on `.pp.app`: `--radius-card` (12 px, for the cards and shelves), `--radius-control` (10 px, for the buttons, options, tabs and notes) and `--shadow-card`. The main buttons (Start, Next, Finish) are `--accent`, which is Preprint's `--blue` (lighter in Night). The step strip is a stepper: a numbered dot on a line for each step, its name under it, a tick and a green line once it is done, the step at hand filled with the accent, and a skipped step dashed. On a card each step also says what it holds (`2 questions`, `9 min`, `none`), and Start sits on the right of a footer row, beside the offline badge. From 1024 px wide, Home's cards and the Library (`.shelf--tiles`) are tiles. Night is one tap on the top bar. By default the app follows the system (`prefers-color-scheme`); the choice is kept in `localStorage` under `study.theme`, and a `localStorage` that is missing or throws falls back to the system with no error. The theme is on the page before the first render (`main.tsx`), and goes to the item in `start`.

## The code

| Path                                                             | What it is                                                                                                                                                                       |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main.tsx`, `src/App.tsx`, `src/route.ts`, `src/useRoute.ts` | The entry, the screen for a route, and the hash parser                                                                                                                           |
| `src/services.ts`                                                | What the screens use from outside: the content source, the store, the clock, the id maker                                                                                        |
| `src/session/`                                                   | `types`, `plan`, `machine`, `summary`, `events`, `saved`, `start`, `useSession`                                                                                                  |
| `src/feed/`                                                      | `fallback` and `types` (the rules a person may rewrite), `today`, `history`, `card`, `progress`, `useTodayData`; `catalog`, `catalog-loader` and `useCatalog` (the catalog hook) |
| `src/topics/`                                                    | `types` and `model`: the topic model; `screen` and `useScreen`: the screen and folding; `views`, `library`, `topic-page`, `item-link`: what the Library and the topic page show  |
| `src/store/`                                                     | `types`, `idb-store`, `memory-store`, `open-store`                                                                                                                               |
| `src/content/`                                                   | `source` (the interface and its errors), `http-source`                                                                                                                           |
| `src/item/`                                                      | `bridge-host` (the message rules), `ItemFrame` (the sandboxed frame), `useEntry` (fetch and retry)                                                                               |
| `src/listen/`                                                    | `ListenPlayer`, `media-session`, `clock`                                                                                                                                         |
| `src/screens/`, `src/components/`                                | Home, Library, TopicPage, Progress, Start, Session, QuestionStep, MainStep, DoneScreen, LookAgain; TopBar, Screen, StepStrip, BottomBar, TabBar, FeedCard, HomeAside, LoadError  |
| `src/theme.ts`, `src/themeEnv.ts`                                | Day and Night                                                                                                                                                                    |
| `src/testing/`                                                   | Fixtures and helpers for the unit tests (not shipped)                                                                                                                            |

The logic is in plain `.ts` modules, tested by Vitest in Node with no DOM library. The IndexedDB store is tested with `fake-indexeddb`. The screens are tested by Playwright.

## Run it locally

`npm run dev` shows the app at http://127.0.0.1:5173 with the items in `content/`, so that you can watch the app while it is built. Nothing in it talks to AWS. Start a session at `#/start/<item>`. The app reads only paths on its own site, and on AWS CloudFront sends them to the Lambda and to S3 behind signed cookies; here `tools/src/dev-site/` answers them:

| Address                                                                                             | Answered by                                                                                                |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `GET /api/items`, `GET /api/feed`, `GET /api/topics`, `GET /api/progress`, `POST /api/topics/reset` | the Lambda's own routes (`createRoutes`), over a store in memory                                           |
| `POST /api/events`                                                                                  | the same routes: the outbox's POST gets the real answers (a 200 with `stored` and `refused`, a 400, a 415) |
| `GET`/`HEAD /items/<id>/<version>/<entry>`                                                          | `content/<id>/<entry>`, for a seeded item whose version and entry are the manifest's                       |
| any other address                                                                                   | Vite: the app's page and its modules                                                                       |

**How it starts.** The root `dev` script runs `tools/src/dev-site/cli.ts` with tsx. It calls Vite's `createServer` on `packages/app` with one more plugin, `devSite()`. Vite still reads `packages/app/vite.config.ts` and puts the plugin after the ones in it. The plugin cannot go in that file: Vite bundles a config file itself, and it cannot read the TypeScript of the workspace packages (`e2e/support/serve-app.ts` is the same case). So the config and `npm run dev -w packages/app` do not change: the e2e dev server (port 5180) and `vite build` never load the plugin, and `e2e/dev-site.spec.ts` checks it. No environment variable is read and the command takes no option. It listens on 127.0.0.1 only, on port 5173; when the port is taken it stops and says so. Vite checks the `Host` of a request before the plugin sees it.

**What is real.** The 404, 405, 400 and refused-event answers are the routes' own, so a change of a route reaches dev mode with no extra work. A POST must be JSON from the page's own origin, a JSON object, at most 64 KiB (the same `readRequest` as the Lambda's). Only GET and POST are taken under `/api/`. A fault of the store is the route's 503, and any other fault is the plain 500, with one line on the terminal.

**What is in memory.** The events that the app sends (every answer, progress, done and rating) are kept until the server stops, and never reach AWS. The feed is never set (version 0, no entries), so Home shows the app's own order: with the five `java-ll-*` items, three cards and "Later (2)". `GET /api/topics` answers the topics of `content/topics/` (below). `POST /api/topics/reset` resets one of them as the API does, with the same answers (a 200 with the items and `resetAt`, a 404 for a topic that is not live, a 409 for one of more than 33 items, a 400): it stores a `reset` event for each item, at the server's time, and the events from before stay. `GET /api/progress` counts, from the events kept in memory, the `done` events the server got after each item's latest reset (one in the reset's own millisecond is before it), as the site's progress rows do. An item that already holds a later time than the reset makes the try stale, and the route tries again, as on the site. The owner routes (`/api/owner/`) are not there: they are a 404.

**The index.** Every `content/<id>/manifest.json` that parses with `manifestSchema` and whose `id` is the folder's name is an item, all published at the time the server started (so they keep the order of their ids). It is read again on each `GET /api/items`: reload the page after you add or change a manifest. A folder with no `manifest.json` (`content/src`, `content/test`) is skipped without a word. Any other folder that is left out costs one line on the terminal that names it as JSON and says why: a manifest that is not JSON or not valid, an id that is not the folder's name, a link, a named pipe. A `content/` that is missing or empty is an empty index, not a crash.

**The topics.** Every `content/topics/<id>.json` that the API would publish is a live topic, published at the time the server started (so the topics keep the order of their ids): it parses with `topicSchema`, its `id` is the name of the file, every item it lists is an item of the index, and none of them is in a topic listed before it, in the order of the ids, which is the order `GET /api/topics` lists them in (an item is in one live topic at most). The folder is read again, with the items, on each `GET /api/topics` and `GET /api/items`, and on a `POST /api/topics/reset` once the gate's rules and its body (`{"id": <topic>}`) have passed, so that a refused request reads nothing: reload the page after you add or change a topic. A name that does not end in `.json` (such as the copy that `new-item --topic` writes) is skipped without a word. Any other file that is skipped costs one line on the terminal that names it as JSON and says why: it is not JSON, it is not a valid topic (and the first field that is wrong), its id is not the name of the file, it lists an item that is not an item of `content/`, it lists an item that an earlier topic lists, or it is a link, a named pipe, a folder or over 256 KiB. A `content/topics` that is a link is not followed: no topic, and one line. One that is missing is no topic and no line. `content/` holds no topic yet, so the list is empty until one is written.

**The files.** Only the file that a seeded manifest names is served: the id, the version and the entry in the address must all be the manifest's, in exactly three segments, so that `..`, an escaped slash and a bad `%` escape are a 404. The folder is resolved as publishing resolves it (`resolveItemFolder`), and the file is read with `readRegularFile`: a link is never followed and a named pipe is never waited for. A file that is gone is a 404; one that is there and cannot be read (a folder in its place, a link, a pipe, over 25 MiB) is a 500 that says why. The page is sent with `Content-Security-Policy: sandbox allow-scripts` and `Cache-Control: no-store`.

**A saved copy is not shown again.** With auto-save on (the default, see [offline.md](offline.md)) the app keeps the entry file of an item in IndexedDB by id and version, and serves that copy before it asks the server. So a changed `index.html` with the same `version` does not show. Raise `version` in its `manifest.json` and reload, or delete the item's row from the `saved` store of the `study` database in the browser's developer tools (or clear the site data).

## How to run the tests

```
npm test -w packages/app                       # the unit tests
npm run e2e                                    # the everyday browser tests: Chromium, iPhone size and desktop
npm run e2e:all                                # before a deploy: WebKit too, and the spike
npx playwright test e2e/session.spec.ts --project=chromium-iphone   # one file, one project
E2E_ALL=1 npx playwright test e2e/session.spec.ts --project=webkit-iphone   # one file in WebKit
```

The e2e tests start the Vite dev server on port 5180. They serve the site with `context.route` (`e2e/support/api.ts`: the feed, the items index, the topics, the progress and the entry files) and build their items from T-5's templates (`e2e/support/catalog.ts`): a quiz, a deck with three manifest questions, a listen with one, and the hostile item. `e2e/support/idb.ts` reads the saved session and the outbox from inside the page, and parses each event with `studyEventInput`. `e2e/support/drive.ts` holds the locators and the deck player that the session specs share. The specs: `app-shell` (home, Night), `feed` (the cards, Later, Resume, the phone targets, the failures, the done screen and the two-pane layout), `library` (the topics of `e2e/support/topics.ts` at both sizes: the order, the fold, its marker and the 1024 px edge, Other and Resume of an item of it left in the middle, opening a topic and starting an item, an empty Library, Loading, a 503 on each route with Retry, and no signal with a copy and without one), `library-progress`, `topic-page` (the topics of `e2e/support/topics.ts`: the link back to the Library, Continue, Resume, the ticks, a finished topic, one with no live item, an unknown one, Loading, a failed route with Retry, and the copy with no signal), `fallback` (three quizzes in two tracks: the app's cards and warm-ups), `session` (a deck, a quiz and a listen from start to done; the failures; 44 px targets; the done screen and Look again), `item-sandbox` (the hostile item) and `resume` (close the page and open it again). The dev build runs React in strict mode, so an effect runs twice: a test that makes a request fail does it for every request, not for one.
