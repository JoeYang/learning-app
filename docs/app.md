# The app

`packages/app` is the phone app: React and Vite, the Preprint look, phone first. This file describes what the session player does and the rules it follows (design 5.1, Figure 1 B to D). It is the source for T-12 (the feed and library screens) and T-13 (offline saving and sending), which build on it.

Out of scope here: the feed screen, saving items for offline use, and sending the outbox. The player queues events in a local outbox. It never sends them.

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

| Hash                    | Screen                                                                                                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `#/` (or none)          | Home: a card to resume the session that was left in the middle, or "No session in progress". T-12 puts the feed here.                                                                                                                                        |
| `#/start/<item>`        | Builds a session on the item from the feed entry (its warm-up questions) and the items index, saves it, and replaces the hash with `#/session`, so that a reload does not start it again. T-12's Start button goes here. `<item>` must be a slug (`slugId`). |
| `#/session`             | The current session, at the step where it is.                                                                                                                                                                                                                |
| `#/look/<item>/<slide>` | Look again: the item opens at that slide, and what it posts is ignored. `<slide>` is a whole number, 1 or more, with no sign and no leading zero.                                                                                                            |

Any other hash, a bad item id and a bad slide go Home. Start shows "Starting…", then the session. A failure shows its words with Retry (or a link to `/login.html` when the gate said no). An unknown item says so, with a way home.

## The session

A session is three steps (Figure 1): **warm-up**, **one item**, **check**, then the done screen. `session/plan.ts` builds it, `session/machine.ts` runs it, `session/summary.ts` reads it for the done screen.

**Plan** (`newSession`):

- The warm-up is the questions of the feed entry's `warmup` refs, in order, each with the item it comes from. A ref to an item that is not published, to a question the item does not have, or that repeats an earlier ref is left out. With none left there is no warm-up step.
- The main item is the manifest of the items index. It is copied into the state, with the warm-up questions, so that a resume needs no feed and keeps the version it began with.
- The check is chosen when the main step ends (`pickCheck`): at most 3 of the item's questions. First those missed in the main step (the first answer to them was not right), then those not asked, then the rest, each group in the order of the manifest. A quiz has no check step, and neither has an item with no questions.

**Rules** (`reduce(state, action, now)` answers `{ state, events }`). An action that does not fit changes nothing: the same state object comes back, with no events. Every change adds one to `rev`. The state that was given is never changed.

- A question of the app (warm-up, quiz, check) is marked on the first tap: the right answer and the why show at once. There is no second try, so `firstTry` is true. A second tap on the same question is ignored. Next comes only after an answer, so a double tap moves on once. Skip moves on with no event, and counts as a miss.
- A deck or an html item runs in the frame. Its `progress`, `answer` and `done` are taken only in the main step of a deck or an html item. A progress that is the one kept already (as when a resumed deck says where it is) is not news. An answer is taken only for a question of the manifest, and is marked by the key of the manifest, not by the `correct` the item sends. It records the slide that the item last reported (else the slide the manifest names for the question, else none).
- A listen is played by the app. `done` is made when the audio ends. Its position is kept.
- A quiz shows all its questions, one at a time, in the main step. The last answer (or skip) makes the `done` event.
- After `done` the person taps **Continue**. **Finish** leaves an item that never calls `done`, with no `done` event. Messages in the wrong step, and answers for questions that the manifest does not have, are ignored.
- The done screen shows the score of each step (the first answer to a question counts: a retry that the item allows does not turn a miss into a hit), then each miss with the answer chosen, the right answer and the why. A warm-up miss names its source item. A miss of a deck or an html item links "Look again: slide N" when its answer has a slide. A quiz or listen miss shows the why only. Then the rating: "Too easy", "About right" or "Too hard", one tap, which can change. Each change is one `rating` event; the same rating again is none. **Home** forgets the session (a finished one stays as history).
- Closing a screen with ✕ goes Home and keeps the session. Home offers **Resume** (the card says where it stopped) or **Discard**.

**Events.** Every answer, progress, done and rating is one event (`studyEventInput`, parsed by `makeEvent`) with a new UUID, the time, the session id and the right `item`. A warm-up answer names its own item (the earlier one), with the step `warmup`. An answer of the main item has the step `main`, and of the check `check`.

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

`content/source.ts` is the interface (`feed()`, `items()`, `entry(manifest)`), and `content/http-source.ts` reads from the site with same-origin credentials and a limit of 15 seconds on each request. T-13 puts saved items in front of it. The feed and the index are parsed with the schema. The entry is `GET /items/<id>/<version>/<entry>`, read as a Blob, and refused when it is over `ITEM_MAX_BYTES` (by `Content-Length` first, then while it is read). A failure is a `ContentError` with a kind: `offline` (the request never reached a server), `timeout`, `signed-out` (a 403, the gate), `not-found` (404), `status` (any other answer), `invalid` (not JSON, or a record the schema refuses) and `too-big`.

## The saved session and the outbox (IndexedDB)

`store/idb-store.ts` keeps the database `study`, version 1. T-12 and T-13 build on this layout.

| Store      | Key                            | Value                                                                                                                                                              |
| ---------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sessions` | the session id (out of line)   | a saved record `{ version: 1, state }` (`session/saved.ts`). The state is the whole `SessionState`: the manifest, the warm-up, the step, the answers and the rest. |
| `meta`     | `"current"`                    | the id of the current session                                                                                                                                      |
| `outbox`   | the event id (`keyPath: "id"`) | one event, as `studyEventInput` has it. An index `at` on its `at` lets T-13 read the oldest first.                                                                 |

- A save writes the state, the id of the current session and its new events in **one transaction**, so the state and the queue never disagree. A put that throws aborts the whole save. Events are written with `put` by id, so an event is in the outbox once, however often it is saved.
- Every call waits for the one before it (50 quick saves leave the last one stored). A failed call changes nothing and does not stop the next.
- A record that fails `session/saved.ts` is **dropped**, with a note that says why: an unknown format version (the app says which it found and which it reads) or a damaged record (the first wrong field). It is deleted, so the note is shown once.
- A finished session (`finishedAt` set) stays in `sessions` as history, and `listFinished` returns it, newest first. `clearCurrent` forgets which session is current. A session that was not finished is discarded with it. The outbox is never touched by a clear.
- When IndexedDB is missing or will not open, `store/open-store.ts` falls back to `store/memory-store.ts`: the session runs, `store.persistent` is false, and the screens say "This session is not saved on this phone." A save that fails at run time says the same, and the session goes on in memory. A session that could not be saved when it was started is handed to the session screen in memory (`services.handoff`).
- Any failure is a `StoreError` with a kind: `open`, `read`, `write` or `quota`.

## The look and Night

`styles/preprint.css` is copied unchanged from `.lavish/preprint.css` (and listed in `.prettierignore`). `styles/app.css` builds the phone-first shell of Figure 1 with its tokens only: a top bar, the step strip, the body, a bottom bar in thumb reach that respects the safe area, and tap targets of at least 44 px. Night is one tap on the top bar. By default the app follows the system (`prefers-color-scheme`); the choice is kept in `localStorage` under `study.theme`, and a `localStorage` that is missing or throws falls back to the system with no error. The theme is on the page before the first render (`main.tsx`), and goes to the item in `start`.

## The code

| Path                                                             | What it is                                                                                                           |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `src/main.tsx`, `src/App.tsx`, `src/route.ts`, `src/useRoute.ts` | The entry, the screen for a route, and the hash parser                                                               |
| `src/services.ts`                                                | What the screens use from outside: the content source, the store, the clock, the id maker                            |
| `src/session/`                                                   | `types`, `plan`, `machine`, `summary`, `events`, `saved`, `start`, `useSession`                                      |
| `src/store/`                                                     | `types`, `idb-store`, `memory-store`, `open-store`                                                                   |
| `src/content/`                                                   | `source` (the interface and its errors), `http-source`                                                               |
| `src/item/`                                                      | `bridge-host` (the message rules), `ItemFrame` (the sandboxed frame), `useEntry` (fetch and retry)                   |
| `src/listen/`                                                    | `ListenPlayer`, `media-session`, `clock`                                                                             |
| `src/screens/`, `src/components/`                                | Home, Start, Session, QuestionStep, MainStep, DoneScreen, LookAgain; TopBar, Screen, StepStrip, BottomBar, LoadError |
| `src/theme.ts`, `src/themeEnv.ts`                                | Day and Night                                                                                                        |
| `src/testing/`                                                   | Fixtures and helpers for the unit tests (not shipped)                                                                |

The logic is in plain `.ts` modules, tested by Vitest in Node with no DOM library. The IndexedDB store is tested with `fake-indexeddb`. The screens are tested by Playwright.

## How to run the tests

```
npm test -w packages/app                       # the unit tests
npm run e2e                                    # every browser test: Chromium and WebKit, iPhone size and desktop
npx playwright test e2e/session.spec.ts --project=chromium-iphone   # one file, one project
```

The e2e tests start the Vite dev server on port 5180. They serve the site with `context.route` (`e2e/support/api.ts`: the feed, the items index and the entry files) and build their items from T-5's templates (`e2e/support/catalog.ts`): a quiz, a deck with three manifest questions, a listen with one, and the hostile item. `e2e/support/idb.ts` reads the saved session and the outbox from inside the page, and parses each event with `studyEventInput`. The specs: `app-shell` (home, Night), `session` (a deck, a quiz and a listen from start to done; the failures; 44 px targets; the done screen and Look again), `item-sandbox` (the hostile item) and `resume` (close the page and open it again). The dev build runs React in strict mode, so an effect runs twice: a test that makes a request fail does it for every request, not for one.
