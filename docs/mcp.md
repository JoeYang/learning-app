# The study MCP server

`packages/mcp` is how a Claude Code session works with the app (design 5.4, Figure 3): it pulls your results, sets your feed, and publishes content and topics. It is a stdio MCP server on the official TypeScript SDK, plus two commands that Claude Code or you run: `npm run study-login`, and the note at the start of a session.

```
Claude Code ──stdio──► main.ts ► server.ts (the tools)
                                    │
        ┌───────────────────────────┼─────────────────────────────┐
        ▼                           ▼                             ▼
  results.ts, tools.ts,       publish.ts                    context.ts
  item-tools.ts,               │   │                     (token from the environment,
  topic-tools.ts               │   │
        │                      │   └─► upload.ts ──► S3     session file, on each call)
        ▼                      ▼        (no cookie, no token)
     client.ts ──HTTPS──► CloudFront ──► Lambda /api/owner/*
   (cookies + x-owner-token)
        │
        └─► results/events.jsonl   (sync_results: each event once)
```

It takes the owner routes of [api.md](api.md) as they are, and passes the same cookie gate as the phone ([gate.md](gate.md)). It needs two secrets: the **session** (the login cookies, from `npm run study-login`) and the **owner token** (from the deploy). Neither is ever in a committed file, an argument, a log or a message.

## Setup

Once the site is deployed ([deploy.md](deploy.md)):

```
npm ci
npm run study-login -- --site https://<domain>     # the passcode is asked for, with no echo
export STUDY_OWNER_TOKEN="$(cat .deploy/owner-token)"
claude                                             # from the repo root
```

- `<domain>` is the `domain` output of Terraform (`infra/outputs.tf`). The first login needs `--site`; later ones use the saved site.
- The passcode is read from stdin: typed with no echo on a terminal, or the first line of a pipe. It is never an argument and never taken from the environment.
- Never type the token on a command line: the shell would keep it. Read it from the file, as above.
- `.mcp.json` registers the server `study`, and `.claude/settings.json` approves it, so that Claude Code does not ask. `claude mcp list` shows it as connected.
- **The server starts with no token and no session.** It lists its tools, and each tool says what is missing when it is called. It reads the session file on each call, so a login after the start works at once. The token is in the environment of the process, so a new token needs a new `claude`.

## The tools

Each answer is text for Claude. A fault is an `isError` answer with a message that names the cause and says what to do; see [Errors](#errors).

| Tool            | Input                                                                            | Answer                                                                                                                          |
| --------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `sync_results`  | none                                                                             | `7 new events → results/events.jsonl (143 events in the file)`, then the sessions, dates, resets, answers, ratings, items       |
| `get_feed`      | none                                                                             | The version, when a phone last fetched it, each entry, and the JSON that `set_feed` takes                                       |
| `set_feed`      | `version` (the one `get_feed` gave), `entries` (`item`, `rank`, `why`, `warmup`) | `The feed is set: version 4, 3 entries.`                                                                                        |
| `list_items`    | `track` (optional, exact)                                                        | One line for each item, retired ones too: kind, track, version, state, times, resets, scores since the latest reset             |
| `publish_item`  | `folder`, directly inside `content/`                                             | `Published <id> version <v>: it went live at <time>. Uploaded deck.html (N bytes).`                                             |
| `retire_item`   | `id`                                                                             | `Retired <id>. It is hidden ... and its results are kept.`                                                                      |
| `list_topics`   | none                                                                             | One block for each live topic: id, version, screen, title, the day it was published, then each phase with its item ids in order |
| `publish_topic` | `id`: the file `content/topics/<id>.json`                                        | `Published the topic <id> version <v>: it went live at <time>. It lists N items in M phases.`                                   |
| `retire_topic`  | `id`                                                                             | `Retired the topic <id>. It is out of the app's list; its items are kept, and are free to be in another topic. ...`             |

The inputs are built from `packages/schema` (`setFeedInputSchema`, `ownerItemsQuerySchema`, `retireInputSchema`, and `slugId` for the id of `publish_topic`), so a rule of an input is written once. The hints of the protocol: `get_feed`, `list_items` and `list_topics` only read; `set_feed`, `retire_item` and `retire_topic` may destroy (they replace or hide); `sync_results` writes a local file and may be run again.

- **`set_feed`** checks the input first, so a bad feed never reaches the API: the refusal lists the problems (the first 8, and how many more). A 409 says `the feed is at version 4, not 2`: call `get_feed` again. A 400 of the API lists each entry that names an item that is not live, or a question that its item has not.
- **`list_items`** takes `track` exactly as published (1 to 60 characters). A blank track is no track. An item that was reset says so (`reset 2 times, last 2026-12-05, scores since then`), and its scores count only what the server got after the latest reset, as `GET /api/owner/items` gives them ([api.md](api.md)); the studied times keep the whole history.
- **`retire_item`** answers `no item <id>` for an item that is not there, and says that a later, higher version makes it live again. Retiring twice gives the same answer. An item that a live topic lists is not retired: the answer names the topic and says to publish a version of it without the item, or to retire the topic, first (`conflict`; nothing was changed).
- **`list_topics`** reads `GET /api/owner/topics`, which answers what the app gets from `GET /api/topics`: the live topics only, the earliest published first. A topic is a list of item ids; `list_items` says what each item is.
- **`retire_topic`** checks the id first (a slug, as `retire_item` does), and answers `no topic <id>` for a topic that is not there. Retiring twice gives the same answer. The items stay live: only the topic leaves the app's list. When the topics keep changing under the retire, the API answers 409 (`conflict`) and nothing was changed: ask again.

## How `sync_results` works

The rules, in the order that the code takes them (`results.ts`, `results-file.ts`):

1. **It reads `results/events.jsonl` first.** One event on each line, split on a line feed only (a U+2028 inside a string stays in its line). A line that is not an event is a `local-file` error that names the line and never repeats it, and **no request is made**.
2. **It asks from 15 minutes before the newest `received` time it has** (`SYNC_OVERLAP_MS`), or from the start when it has none. The overlap is for two Lambdas' clocks, which differ a little ([api.md](api.md)): an event that was stored late, with a time inside the overlap, is found. An event that is stored with a time more than 15 minutes older than the newest one you have is not.
3. **It reads every page before it writes.** It sends `since` and the cursor of the page before, until `next` is null. A cursor that comes twice, or more than 2,000 pages, is a fault.
4. **It drops** the ids that the file has and the ids that came twice (the first is kept), and **sorts** the rest by `received` and then by id, so the order does not depend on how the pages came.
5. **It writes the old bytes plus the new lines in one step**: a temporary file next to the results file, then a rename. The folder `results/` is made when it is missing. A file with no final line feed gets one. The mode of an old file is kept.
6. **Syncs in one process take turns**, so two at once leave each event once.

**Resets.** A `reset` event (the server writes one per item when a topic is discarded, see [api.md](api.md#post-apitopicsreset)) is stored in the file like any other event, so the history keeps the answers from before it. The summary names the items that the new events reset (`resets: a-1, a-2; the counts below are of what came after`, the first 10 and how many more), and counts the sessions, the answers and the ratings only from events that the server got after each item's latest reset, of the new events or of the file: by `received`, never `at`, and an event in the reset's own millisecond is before it, as the API's progress and `list_items` count. A reset is not a session. The dates and the items line count every new event.

Run twice, it writes each event once, and the second run writes nothing at all (the file is not touched). **On any fault, nothing is written**: the site is down, slow or cut off, a page is broken or shows the login page, or the file is damaged. The file is byte-identical and no temporary file is left.

`results/events.jsonl` is not in `.gitignore`: commit it or ignore it, as you prefer.

## How `publish_item` works

Only the second call of the API makes a version live ([api.md](api.md)), so the order does the safety. Each step runs only when the one before passed:

1. **The folder.** It is followed through every link, and must be a direct child of the real `content/`. `..`, an absolute path elsewhere and a link that leads out are refused alike (`rejected`), and the message does not repeat a path outside `content/`.
2. **`check-item`** (`packages/kits`, [kits.md](kits.md)) runs on the real folder. When it refuses, the answer is one line `FAIL <check>: <message>` for each problem, and **no request is made**. When it cannot run (no Chromium), that is `check-failed` too.
3. **`POST /api/owner/publish`** with the manifest from the folder. `manifest.json` must be a plain file of at most 256 KiB: it is opened without following a link, so a link, a named pipe or a device is refused (`local-file`) and nothing is sent. It changes nothing that is live. A version that is not above the live one is a 409.
4. **The upload**, for a deck, a listen or an html item (a quiz has no file). Every field of the form that came back, then the file as the last field, in a `multipart/form-data` POST to S3. The address must be https. **It carries no cookie, no token, no Origin and no header of its own**, and a redirect is not followed. The file must be a plain file in the folder (not a link, and it is opened without following one, so a file that is swapped for a link after the check is refused), not empty and at most 25 MiB. A refusal of S3 says its error code; the form is good for 10 minutes and one file.
5. **`POST /api/owner/publish/confirm`.** The only call that changes what is live.

A fault in step 3 or 4 leaves what was live as it was, and the message ends with `Nothing that is live was changed.` A confirm that got no answer (a timeout, a cut connection, a 5xx) ends with `It is not known whether the new version went live: call list_items to see which version is live.`

## How `publish_topic` works

A topic has no file to upload: one call of the API makes it live ([api.md](api.md#post-apiownertopicspublish)). Each step runs only when the one before passed:

1. **The id** must be a slug, so it names one file and climbs out of no folder (`rejected`, nothing is read).
2. **The folder** `content/topics/` is found as an item folder is (`item-folder.ts`): followed through every link, and it must be a direct child of the real `content/`; a link that leads out is refused (`rejected`: `content/topics must be a folder directly inside content/, not a link that leads out of it. Nothing was sent.`), and the message does not repeat the path outside.
3. **The file** `content/topics/<id>.json` is read as `manifest.json` is (`safe-read.ts`): a plain file, opened without following a link, at most `TOPIC_MAX_BYTES` (256 KiB, the limit of `check-topic` too). A missing file is `not-found`; a link, a folder or a file over the cap is `rejected`.
4. **The schema.** The file must be JSON and pass `topicSchema`, and its `id` must be the name of the file; when it does not, the answer lists the problems (`local-file`). Until here, **no request is made**, and every message ends with `Nothing was sent.`
5. **`POST /api/owner/topics/publish`** with the topic. A version that is not above the stored one is a 409 (`conflict`): raise `version` in the file. An item that is not published, is retired or is in another live topic is a 400 whose problems are listed one a line (`rejected`). Either ends with `Nothing was changed.`

A call that got no answer (a timeout, a cut connection, a 5xx) ends with `It is not known whether the topic went live: call list_topics to see which version is live.`

## The start-of-session note

`.claude/settings.json` runs `cli/session-start.ts` as a `SessionStart` hook when Claude Code starts (the matcher `startup`, so not on resume or clear). Its one line of output is added to what Claude sees:

```
3 new results since Fri 4 Dec
3 new results (none synced yet)
study: could not check for new results (STUDY_OWNER_TOKEN is not set)
```

- It reads the results file and the session, asks the site from the same overlap as `sync_results`, reads every page, and counts the ids that the file does not have. The day is the newest synced `received`, in your local time.
- **It changes nothing**: no file is written (the cookies that come back are ignored), and the site only sees GET requests.
- It stops after `HOOK_TIMEOUT_MS` (5 seconds; the hook's own `timeout` is 10), and **it always exits 0**, so a start of Claude Code never waits on it or fails because of it. The reason in a fault line is the first sentence of the error, never a secret.
- To run it by hand, from the repo root, with the token exported: `CLAUDE_PROJECT_DIR="$PWD" "$PWD"/node_modules/.bin/tsx "$PWD"/packages/mcp/src/cli/session-start.ts`, which is the command of the hook.

## Files and their modes

| File                                 | Mode                             | Written by                                                  |
| ------------------------------------ | -------------------------------- | ----------------------------------------------------------- |
| the session file                     | 0600, in a folder made with 0700 | `study-login`; the server, when the site renews the cookies |
| `results/events.jsonl`               | the mode it has; 0644 when new   | `sync_results`                                              |
| `.deploy/owner-token`                | 0600                             | the deploy ([deploy.md](deploy.md))                         |
| `.mcp.json`, `.claude/settings.json` | committed; no secret in them     | you                                                         |

The session file is `$STUDY_SESSION_FILE` (an absolute path) when it is set, else `$XDG_CONFIG_HOME/joes-learning-app/session.json`, else `~/.config/joes-learning-app/session.json`. It is `{site, cookies, savedAt}`, with only the `CloudFront-*` cookies. It is read from the open file: **a file that anyone but its owner can read or write is refused** (`chmod 600` it, or log in again), and so is one that belongs to another user. It is written through a temporary file with mode 0600 that is renamed over it; the folder is made with mode 0700 when it is missing, and a folder that is already there keeps its mode.

## Errors

Every fault is a `StudyError` with a `kind` and a message that says what is wrong and what to do. A message never holds the owner token, a cookie or the passcode, and is never made from the message of a system error (where a header or an address could be repeated).

| Kind            | When                                                                                                                                           | What to do                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `config`        | no `STUDY_OWNER_TOKEN`, a token that cannot go in a header, or a site that is not allowed                                                      | Export the token from `.deploy/owner-token` and start `claude` again.                |
| `not-signed-in` | no session file, a damaged one, or the site shows its login page (a 403, a redirect)                                                           | `npm run study-login`. No restart is needed.                                         |
| `bad-token`     | the API answered 401                                                                                                                           | The token is old or wrong. Export it again; after `new-owner-token` allow 5 minutes. |
| `rate-limited`  | 429: too many wrong tries                                                                                                                      | Wait 15 minutes. A right token is never locked out, so look for a wrong token.       |
| `conflict`      | 409: an old feed version, a version that is not above the live (or stored) one, a feed or topics that changed, an item that a live topic lists | Read again (`get_feed`, `list_items`) and ask again. Nothing was changed.            |
| `rejected`      | 400, or a local rule: a bad input, a folder outside `content/`                                                                                 | Read the message: it says where.                                                     |
| `not-found`     | 404, or a folder or an entry file that is not there                                                                                            | Check the id or the folder.                                                          |
| `unavailable`   | the site, S3 or the table cannot be reached; a timeout (15 seconds a request, 120 for an upload); a 5xx                                        | Try again in a moment. A sync wrote nothing; a publish did not change what is live.  |
| `unexpected`    | an answer that is not what the API documents, or an upload address that is not https                                                           | A fault of the site or of this client: look at the message.                          |
| `local-file`    | a results file with a bad line, a session file that others can read, a file that cannot be written                                             | The message names the file, and the line. Nothing was changed.                       |
| `check-failed`  | `check-item` refused the folder, or could not run                                                                                              | Fix each `FAIL` line, then publish again. Nothing was sent.                          |

Any other error is `internal error: this is a fault of the study server`; it is logged to stderr with its name and its stack frames, not its message.

## The two secrets

- **The owner token** (`STUDY_OWNER_TOKEN`) is 32 random bytes in base64url; the Lambda keeps only its SHA-256. To replace it: `npm run deploy -- new-owner-token --profile deploy`, which writes the new `.deploy/owner-token`; export it again and start `claude` again. The old one works for up to 5 minutes more ([gate.md](gate.md#the-owner-token)).
- **The login cookies** are signed with the site's signing key. To replace that key: `npm run deploy -- new-keys --profile deploy`. **Every device is logged out, and `npm run study-login` must be run again.** To change the passcode, see [deploy.md](deploy.md#the-passcode); the session stays valid, since the cookies do not hold it.

Nothing else is secret: the site's address is public, and the session file holds only cookies that the site gave.

## The code

| File                                                  | Job                                                                                                                                                      |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main.ts`                                             | The entry that Claude Code starts. Only the protocol goes to stdout.                                                                                     |
| `server.ts`                                           | `createServer`: the tools, with `registerTool`, their descriptions, hints and inputs.                                                                    |
| `context.ts`                                          | Reads the environment and the session on each call; saves renewed cookies.                                                                               |
| `client.ts`, `client-errors.ts`                       | The one place that sends the cookies and the token, and turns an answer or a fault into a result or a `StudyError`.                                      |
| `results.ts`, `results-file.ts`, `results-summary.ts` | `sync_results`: the pages, the dedupe, the write, the summary.                                                                                           |
| `tools.ts`, `item-tools.ts`, `topic-tools.ts`         | `get_feed`, `set_feed`, `list_items`, `retire_item`, `list_topics`, `retire_topic`, and `runTool`, which makes an answer from a result or an error.      |
| `publish-topic.ts`                                    | `publish_topic`: the id, the topic file through `item-folder.ts` and `safe-read.ts`, the schema, then one call.                                          |
| `publish.ts`, `item-folder.ts`, `upload.ts`           | `publish_item`: the folder rule, the order of the steps, the upload to S3.                                                                               |
| `safe-read.ts`                                        | `readRegularFile`: opens `manifest.json` and the entry file without following a link, with a size limit, and takes the kind and size from the open file. |
| `session.ts`, `cookies.ts`, `site.ts`, `config.ts`    | The session file, the cookies, the rule for the site's address, the environment.                                                                         |
| `cli/login.ts`, `cli/passcode.ts`                     | `npm run study-login`, and the passcode read from stdin.                                                                                                 |
| `cli/session-start.ts`                                | The start-of-session note.                                                                                                                               |
| `testing/`                                            | The fake site for the tests: the edge, the owner routes, an S3 upload form, and the ways they fail. Tests only.                                          |

## Tests

`npm test -w packages/mcp`. Every tool is tried against a fake of the site, on loopback, that does what CloudFront and the Lambda do: the login page for a request with no cookies, a 401 for a wrong token, the rules of a POST, pages and cursors, and an upload form that refuses a file that does not come last.

- `failures.test.ts` calls each of the nine tools through an MCP client against ten faults (the site down, a timeout, 503, 429, no token, a wrong token, no session, a damaged one, one that others can read, cookies that the gate refuses). Each must be an error answer that names the cause, holds no secret, and changes nothing: not the results file, the session file, the feed, the live items or the topics, and nothing is uploaded. The topic tools are also called with no fault, to show that the call itself is good.
- `results*.test.ts`, `publish*.test.ts` (`publish-topic.test.ts` for topics) and the tests of the commands break each step and check the same.
- `server-stdio.test.ts` and the `*-process.test.ts` files start `main.ts`, the login and the note as child processes, as Claude Code and you do.
- `wiring.test.ts` reads `.mcp.json` and `.claude/settings.json`: the server name, that each path exists, that no value is a secret, and that git tracks `settings.json` and nothing of `.claude/worktrees`.

## Not proven on AWS

Like the rest of the site ([gate.md](gate.md#not-proven-on-aws)), this client has only run against the fake. What the fake assumes and the first real run must check: that CloudFront shows the login page as a 403 (or a 200) for a request with no cookies, that a POST with `x-amz-content-sha256` passes the Lambda URL, that S3 takes the form as `docs/api.md` describes it, and that the cookies of the login are accepted by CloudFront on the owner routes.

## The SDK

`@modelcontextprotocol/sdk` is pinned to 1.32.2 ([dependencies.md](dependencies.md)). That is the legacy line: since 27 Jul 2026 the main line is v2 (`@modelcontextprotocol/server` and `client`), and v1.x is promised bug and security fixes for at least six months. Only the non-deprecated calls are used (`McpServer`, `registerTool`, the stdio transport). Move to v2 before January 2027.
