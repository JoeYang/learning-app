# Offline

A tunnel never stops a session or loses an answer (design 5.3, T-13). This file says how the app keeps working with no signal, and what it does when the signal returns. The code is in `packages/app/src/offline/`, with the wiring in `services.ts`.

Out of scope: the API and the schemas. T-13 changes neither; the events route and its answers are as [api.md](api.md) has them. There is no background sync (`SyncManager`, `periodicSync`): iPhones do not have it, so everything runs while the page is open.

## What is kept, and where

| What                        | Kept in                                                        | By                                                                   |
| --------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------- |
| The app shell               | the Workbox precache (a Cache Storage cache)                   | the service worker (`vite.config.ts`, `offline/register-sw.ts`)      |
| The index                   | IndexedDB `study`, store `sync` (key `index`)                  | the sync round (`offline/sync.ts`)                                   |
| The topics and the progress | IndexedDB `study`, store `sync` (keys `topics`, `progress`)    | `withSaved`, each time they are read with signal, and the sync round |
| The entry files of items    | IndexedDB, store `saved`, key `[id, version]`                  | `offline/saver.ts`                                                   |
| The answers not yet sent    | IndexedDB, store `outbox`                                      | the session player, then `offline/outbox-sender.ts`                  |
| The last sync, signed out   | IndexedDB, store `sync`, key `state`                           | `offline/sync.ts`                                                    |
| Events the site refused     | IndexedDB, store `refused`                                     | `offline/idb-offline.ts`                                             |
| The downloads               | `localStorage`, `study.savedPicks` and `study.autoSaveAdopted` | `offline/settings.ts`                                                |

The database is `study`, version 2 (a refactor commit first moved the opening into `store/db.ts`; version 1 had `sessions`, `meta` and `outbox`). An upgrade keeps everything. A phone that ran the app before #35 also has the key `feed` in `sync`, its last copy of the feed: nothing reads or writes it now, and it stays where it is, so that no upgrade of the database is needed.

A saved entry is kept as its bytes and its type (`{ id, version, bytes, type, savedAt }`), not as a `Blob`. WebKit, in a private or ephemeral browsing context (which is what a test browser is, and a phone in private browsing), refuses to store a `Blob` with `UnknownError: Error preparing Blob/File data to be stored in object store`. `getEntry` makes the `Blob` again. This was found by the e2e tests in WebKit; Chromium stores a `Blob` without complaint.

## The service worker

Workbox, built by `vite-plugin-pwa` (`generateSW`, mode `prompt`). Only the files of the app shell are precached: the page, its scripts and styles, and the icons. The worker has no runtime caching: the API, the items and `/login.html` are never in a cache of the worker (a test lists the caches and fails on anything else). The page goes to the worker; the worker never answers `/login.html`, so that the gate's login page is always the site's own. The worker is registered only in the production build (`import.meta.env.PROD`), so the dev server has none.

**Versions.** The build number is `APP_BUILD`, or the time of the build (`new Date().toISOString()` in `vite.config.ts`) when it is not set, put in the page as `data-app-version` on `#root`. A new worker installs and then waits: `skipWaiting` is off. The page checks for a new version at its start, when it comes back to the front, and on `pageshow`. A waiting version is applied only when the person is on Home (`offline/sw-update.ts`, `mayApplyUpdate`). The page reloads. Before the app starts, `main.tsx` calls `applyUpdateBeforeStart` (in `register-sw.ts`, on `applyWaitingAtStart`). It tells the waiting worker to take over, and reloads again once it has, so the app starts on the new version. It is done before the app starts for a reason. A request that the page makes while the new worker takes over can hold the take-over up in Chromium, for minutes: the old worker gets a fetch event in the middle of it. Home's catalog asks for the progress a moment after Home opens, so this happened about once in two tries. When the take-over does not come within 3 s, the app starts on the old version. The message cannot be taken back, so the new worker may still take over a moment later. The page then runs the old build under the new worker, and reloads on the new version the next time it is on Home (`reloadWhenSafe` in `sw-update.ts`), never in a session. If the take-over never comes, the update waits for the next open: the page does not reload for it again, so it never reloads in a loop. A take-over that another tab makes is handled the same way. `register-sw.ts` gives vite-plugin-pwa an `onNeedReload`, because without one the plugin reloads on every take-over, whatever the screen. A session, a look-again screen and the Settings screen are never reloaded from under the person. The check is made again each time the address changes, so the update lands as soon as the person is back on Home; a session in progress is kept in IndexedDB and Resume finds it. A check with no network changes nothing. A new version whose files fail to download does not install, and the old one keeps working offline (`cleanupOutdatedCaches` removes the old precache only when the new worker activates).

## Saving for offline

On each open with signal (and when the page returns to the front, at most once in 2 minutes), the sync round (`sync.ts`) reads the items index from the network, keeps a copy of it, and runs `saveRound`:

1. `itemsToKeep` (`keep.ts`) picks what to keep from the live items, in the order of the index: the downloads (the items that Download was tapped for, kept as their ids in `study.savedPicks`) that are still in the index, and the item of the session in progress, at the version that session began with. Nothing else is kept. The item of any current session is kept, a finished one left on its done screen too, because Look again reads its file.
2. The entry file of each is downloaded and stored. A quiz has no entry file: the saved index is enough, because its questions are in the manifest.
3. Saved files that are no longer kept are deleted, after the downloads. The old version of an item whose new version could not be saved stays.

`withSaved` (`content/saved-source.ts`) puts the copies in front of the network. It asks the network first, for the index, the topics and the progress alike, and keeps each answer as the copy. When the network fails with `offline`, `timeout` or `signed-out`, the copy answers, and the page knows that a copy answered: `answers` gives the index, the topics and the progress each with its own `fromCopy` (the catalog hook, which marks what it shows as the copy, and the sync round, which saves nothing from a copy). Each answer carries its own mark, so another call in between, such as the sync round's, cannot make a copy look fresh. The sync round asks for all three: the index first, then the topics and the progress, so that the three copies age together (a phone that never opened a topic screen with signal still has topics offline, and an item that the index has is not shown under "Other" for want of a newer topics copy). It asks for the progress only after the outbox was sent, so that a `done` that was just sent is in it. A round whose topics or progress did not come fresh (the copy answered, or the route failed) does not count for the 2 minute gap, and the saving it did stays: the next trigger runs again. A fault of the server (`status`), a record the schema refuses and a file that is too big are errors: they are shown, not hidden behind an old copy.

**A phone with no room** answers `QuotaExceededError`. That item is `Not saved: phone storage is full`, and the round goes on. Any other failure is `Not saved: the download failed`. Either way the session still plays from the network.

**Download.** Nothing is saved by itself. `sync.download(manifest)` adds the item to the downloads and runs a round at once, so that it is saved even less than 2 minutes after the last one; a later round keeps it, and downloads it again if the first try failed. If the page cannot keep the downloads (no `localStorage`), the item says `Not saved: the download failed` and nothing is downloaded, because the next round would drop it. A download with no signal is kept and made at the next round with signal. Rounds and downloads run one at a time, in the order they were asked for.

**Remove.** `sync.remove(manifest)` takes an item off the downloads and deletes its saved files. `sync.removeAll()` does it for every download (the Settings screen has the button). Both:

- never touch the outbox: no event is sent, settled or deleted, so the answers that wait are still there, and the `done` that waits still counts the item as done;
- keep the file that the session in progress began with, a finished session on its done screen too (Look again reads it): the item stops being a download, the file stays, and the next round after another session started deletes it;
- run after the round or download that is running, so that an item that is being saved is removed once it is saved, and nothing is left half saved;
- adopt the saved items first, like any change of the downloads (see "Adopting what is saved"), so that removing one item never leaves the others to be dropped as strays;
- delete the files first and the place among the downloads after, and a removed item is not downloaded again, because the next round keeps only the downloads and the session in progress.

When the phone will not delete a file, or the page cannot keep the downloads, the item says `remove-failed` (`Could not remove: try again`) and stays a download. If some of its files went before the failure, the next round saves the current version again and deletes the other versions: the item is never left neither removed nor downloaded. `removeAll` removes what it can, and leaves the items that stayed as downloads. It answers whether all of it worked, and whether a file stayed because its session is in progress (`RemoveAllResult`: `worked` and `keptForSession`). A saved list that cannot be read changes nothing.

**The old setting.** Older versions kept the setting `study.autoSave` (the switch that saved the first 3 items of the index by themselves). It is ignored: nothing reads it, and it is left where it is. The Settings screen has no switch any more.

**Adopting what is saved.** Versions before this one saved items by themselves and kept no record of which were downloads, and the keep rule keeps only the downloads and the item of the session in progress. So that an update loses no saved item, the sync adopts them first. Before any change of the downloads (a round, with signal or without, and Download), while `study.autoSaveAdopted` is not set, every saved item that the index has becomes a download, next to the ones that are recorded, and the flag is set. It is once, and it is its own flag: a phone that already has downloads can still have saved items that nothing recorded (it had picks, with auto-save on). A phone that had no record gets one only if something was adopted. A saved list that cannot be read stops the change and sets nothing. With no index, known or copied, there is nothing to adopt against: the flag stays unset and the next round with an index adopts, and a round with no index deletes nothing. If the page cannot keep the downloads or the flag, the saved items are still kept for that change and the next change tries again.

**`navigator.storage.persist()`** is asked for after each round that saves, and its answer is shown on Settings with the usage and the quota from `estimate()`. A browser with none, or a refusal, is not an error.

## The saved state and the status line

No screen shows the saved state of an item now: the feed's cards, which showed it, are gone (#35). The sync round still works it out for each item of the index (`SyncSnapshot.items`: saved, saving, or not saved with its reason). `SyncSnapshot.downloaded` lists the items of the index that were downloaded. `components/OfflineBadge.tsx` shows the status, and is kept unused until the Library and the topic page use it: it says one of `Saved for offline`, `Saving…`, `Not saved: phone storage is full`, `Not saved: the download failed`; an item that is not saved while the phone has no network also says `needs signal`, and one that is saved never does. It has the Save button, the only caller of `sync.download`. The line under the title of Home (`components/SyncStatus.tsx`, `offline/status.ts`) reads `Synced 08:12 · 3 waiting`. It shows the date when the last sync was on another day, `Not synced yet`, `Signed out`, and `· 1 refused` when the site refused an event.

## The outbox

Every answer is an event in the `outbox` store, written in the same transaction as the saved session. The sender (`outbox-sender.ts`) runs on open, on `online`, when the page returns to the front, and after each save of a session. It takes the oldest events (at most 100 and 48 KiB of body), and posts `{ events }` to `/api/events` with the header `x-amz-content-sha256`.

| Answer                          | What the app does                                                                                                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 200 `{ stored, refused }`       | Deletes the stored events. Moves each refused event to the `refused` store, with its reason, and counts it.                                                                                 |
| 400, 413, 415                   | Sends the events one by one, so that one bad event does not hold the others.                                                                                                                |
| 403                             | Marks the app signed out (the status line says `Signed out`), and keeps every event. The next trigger (open, `online`, return to the front) tries again, and a good answer clears the mark. |
| 5xx, a network error, a timeout | Keeps every event. Tries again after 5 s, 15 s, 60 s, and then every 2 minutes, and only while the page is visible.                                                                         |

Discard on Home asks the same sender to send at once (`sendOutbox` of the offline layer) before it resets a topic, so that a `done` that waits reaches the server before the reset (see app.md, "The topic reset"). The server stores an event by its id, so an event that is sent twice is stored once. A lock (`navigator.locks`) keeps two tabs from sending the same events together; without locks (an older browser) the id makes it harmless. `waitingDone()` names each item that has a `done` event still in the outbox; a `done` that was stored or refused has left it. The topic model counts those items as done until the progress of the server does ([app.md](app.md), "The topic model").

## The screen stays on

While the main step of a deck is on the screen, `device/wake-lock.ts` holds a screen wake lock. The browser lets it go when the page goes to the back, so it is asked for again when the page returns to the front. A refusal or a browser with no wake lock is quiet: the screen follows the phone's own timeout. A listen does not take one (it plays with the screen locked, by design).

## The iPhone checks this build relies on

The person ran the spike checks on 2026-12-05 on an iPhone (iOS 27.x); see [spike-checklist.md](spike-checklist.md). Checks 1 to 7 passed: the shell and the frame load with no network (R2), a deck keeps the screen on and a listen plays with the screen locked (R1), the first tap makes sound (R4), and the Home Screen app kept its login (R3). Check 8 (a week in flight mode) is due on or after 2026-12-12 and is not run. R3's fallback is what this ticket builds: the items index and the saved items are fetched again at each open with signal, and `persist()` is asked for. If check 8 fails, the saved items are gone on the phone, and the next open with signal saves them again.

## The tests

- Unit tests sit beside each module (`offline/*.test.ts`, `store/db.test.ts`, `device/wake-lock.test.ts`), on `fake-indexeddb` and fake timers.
- The e2e tests run in Chromium at iPhone and desktop size (`npm run e2e`), and in WebKit too before a deploy (`npm run e2e:all`). `service-worker.spec.ts` (with a take-over during a session, which waits for Home) and `offline.spec.ts` run on the built app (port 5182) against a fake of the site (`e2e/support/fake-api.ts`), with a run of its own for each test, named by the cookie `e2e-run`. No screen shows what is saved while Home is on the topics (until #39), so `offline.spec.ts` reads the `saved` store (`readSavedIds` in `e2e/support/idb.ts`) and starts its sessions by their address. `wake-lock.spec.ts` runs on the dev server with a fake wake lock.
- A test cuts the network with the fake site (`run.cut()`), not with `context.setOffline`, because Playwright's offline switch does not reach a service worker's requests.
- Two builds, A and B (`APP_BUILD=e2e-a` and `e2e-b`), let a test serve a new version and check the update.
