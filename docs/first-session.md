# First study session

Run sheet for the first real session: publish, study offline on the iPhone, sync back to Claude, re-rank (design use cases 1 to 3).

No passcode, token, cookie or site address goes in this file.

- Date: _to fill in by the person at the run_
- Commit of main: _to fill in_
- iPhone model and iOS version: _to fill in_

**Status: not run yet.** The deploy needs MFA and the phone run needs the person, so a coding agent could not do them. Every result below is `PENDING`: change it to PASS or FAIL as the run goes. A FAIL names its ticket.

| Step | What should happen                                                                                                                               | Result  | Note | Ticket |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ---- | ------ |
| 3    | Preflight: `npm ci`, `npm run lint`, `npm test`, `npm run e2e:all`, `npm run audit`, and `npm run deploy -- --profile deploy --dry-run` all pass | PENDING |      |        |
| 4    | Deploy: plan accepted, passcode set and the file deleted, smoke check passes, sign-in works on the iPhone                                        | PENDING |      |        |
| 5    | MCP sign-in: `claude mcp list` shows study connected, `list_items` answers                                                                       | PENDING |      |        |
| 6    | Content: observer-deck, observer-listen, observer-quiz, observer-playground pass `check-item`                                                    | PENDING |      |        |
| 7    | Publish and feed: `list_items` shows all four, `set_feed` takes four entries with whys                                                           | PENDING |      |        |
| 8a   | Online: four cards in order with whys, status says synced, top 3 saved                                                                           | PENDING |      |        |
| 8b   | Quiz online: status line ends at 0 waiting                                                                                                       | PENDING |      |        |
| 8c   | Deck: flight mode at slide 3, app closed at slide 5, reopens at "Resume at slide 5", finishes offline, status counts waiting answers             | PENDING |      |        |
| 8d   | Listen offline from the saved copy, finished                                                                                                     | PENDING |      |        |
| 8e   | Flight mode off: outbox empties to 0 waiting                                                                                                     | PENDING |      |        |
| 8f   | Playground online (UC3): plays though not saved, finishes                                                                                        | PENDING |      |        |
| 9    | Sync: hook prints the new count, `sync_results` counts four sessions, second call gives 0 new events, `results-file` test passes                 | PENDING |      |        |
| 10   | Re-rank: new feed with whys shows on the phone                                                                                                   | PENDING |      |        |
| 11   | Problems: every FAIL above gets a ticket; write its id in the Ticket column (none yet)                                                           | PENDING |      |        |

## Summary

_To write after the run: what worked, what failed, the tickets._
