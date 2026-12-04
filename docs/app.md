# The app

`packages/app` is the phone app: React and Vite, the Preprint look, phone first. This file describes what the session player does and the rules it follows (design 5.1, Figure 1 B to D). It is the source for T-12 (the feed and library screens) and T-13 (offline saving and sending), which build on it.

Out of scope here: the feed screen, saving items for offline use, and sending the outbox. This ticket queues events in a local outbox. It never sends them.

## The spike results this build relies on

The iPhone checks are in [spike-checklist.md](spike-checklist.md). The person ran them on 2026-12-05 on an iPhone with iOS 27.x, and recorded checks 1 to 7 as passed. This build relies on two risks:

| Risk | Checks     | Result | What the build relies on                                                                                                                                                                               |
| ---- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R2   | 1, 2 and 7 | passed | A saved single-file item (a slide with its sound inside) plays in a sandboxed frame from a `blob:` address, with the network off, in Safari and in the Home Screen app. No `srcdoc` fallback is built. |
| R4   | 3 and 7    | passed | One tap in the frame starts its sound, from the `blob:` address. The item plays its own sound. The app does not play the audio of a deck.                                                              |

The same results also say that the lock-screen controls of a listen work (R1: checks 4 and 7) and that the Home Screen app keeps its login (R3: check 6). Check 8 (R3, a week later) is not recorded yet. It does not change this build: T-13 owns it.

## The frame attributes

Taken from `tools/spike/site/spike.js` (`showFrame`), which is the code that passed R2 and R4 on the phone:

- The item is a `blob:` address made from the entry file (`URL.createObjectURL(new Blob([text], { type: "text/html" }))`).
- The frame is an `iframe` with `sandbox="allow-scripts"` and nothing else: no `allow-same-origin`, so the frame has no origin (its origin is the string `"null"`), and it can read no cookie, no storage and nothing of the page around it.
- The `sandbox` attribute is set before `src`, so that the first load is already sandboxed.
- The address is revoked when the page goes away (`URL.revokeObjectURL`).
- The host takes a message only from `frame.contentWindow` (`event.source`). The app adds more rules (see the item host below).
- What the frame says is shown as text, never run as markup.
