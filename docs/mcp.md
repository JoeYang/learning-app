# The study MCP server

`packages/mcp` is how a Claude Code session works with the app (design 5.4, Figure 3): it pulls your results, sets your feed and publishes content. It is a stdio MCP server on the official TypeScript SDK, plus two commands: `npm run study-login` and the start-of-session note.

```
Claude Code ──stdio──► packages/mcp (server.ts) ──► client.ts ──HTTPS──► CloudFront ──► Lambda /api/owner/*
                          │                            cookies + x-owner-token
                          ├─► results/events.jsonl      (sync_results: append, each event once)
                          ├─► checkItem (packages/kits) (publish_item: before any request)
                          └─► S3 upload form            (publish_item: no cookie, no token)
```

This page is written in steps, as the code is. The rest is added with the code that it describes.

## Errors

Every fault is a `StudyError` with a `kind` and a message that says what is wrong and what to do. A message never holds the owner token, a cookie or the passcode.

| Kind            | Meaning                                                              |
| --------------- | -------------------------------------------------------------------- |
| `config`        | `STUDY_OWNER_TOKEN` is not set, or the site is not a valid address.  |
| `not-signed-in` | There is no session file, it is damaged, or the cookies are refused. |
| `bad-token`     | The API refused the owner token (401).                               |
| `rate-limited`  | Too many wrong tries (429).                                          |
| `conflict`      | The stored state refuses the write (409).                            |
| `rejected`      | The API or a local rule refused the input (400).                     |
| `not-found`     | There is no such item or folder (404).                               |
| `unavailable`   | The site, S3 or the table cannot be reached; a timeout; a 5xx.       |
| `unexpected`    | The answer was not what the API documents.                           |
| `local-file`    | A local file cannot be read or written, or has the wrong mode.       |
| `check-failed`  | `check-item` refused the folder, so nothing was uploaded.            |

## Constants

| Constant             | Value  | Used for                                            |
| -------------------- | ------ | --------------------------------------------------- |
| `SYNC_OVERLAP_MS`    | 15 min | A sync asks from this long before its newest event. |
| `REQUEST_TIMEOUT_MS` | 15 s   | One request to the API.                             |
| `HOOK_TIMEOUT_MS`    | 5 s    | The whole start-of-session note.                    |
| `UPLOAD_TIMEOUT_MS`  | 120 s  | The upload of one entry file to S3 (up to 25 MiB).  |
