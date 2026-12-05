# Joe's Learning App

A learning app for the iPhone: a feed of short sessions that Claude orders for you. The design is on the design page, `.lavish/learning-app-design.html`.

This repo holds the toolchain, the schema, the tools for study content, the login gate, the study routes, the owner API, the deploy to AWS and a throwaway iPhone test page (the spike) so far. `packages/app` is the phone app. Its session player runs a study session (a warm-up, one item, a check and a done screen) from `#/start/<item>`, resumes it where it stopped, and queues each answer as an event in IndexedDB (see [docs/app.md](docs/app.md)); the home screen is today's feed (Claude's order, each card with its reason, and the app's own order when Claude has not set one), with a Library and a Progress screen and a two-pane layout on wide screens; it keeps the app shell offline with a service worker, saves the top 3 sessions at each open with signal, sends the answers it queued, and keeps the screen on while a deck plays (see [docs/offline.md](docs/offline.md)). `packages/schema` holds the zod definitions of the records. `packages/kits` holds the item checker, the bridge script, the starter templates and the builders of narrated decks and listens. `packages/api` holds the login gate (see [docs/gate.md](docs/gate.md)) and the routes that store events and serve the feed and the items (see [docs/api.md](docs/api.md)). The owner API, under `/api/owner/*`, is how Claude reads results, sets the feed, publishes and retires items and makes speech with Amazon Polly, with an owner token and no AWS keys (see [docs/api.md](docs/api.md) and [docs/gate.md](docs/gate.md)). `packages/mcp` is the study MCP server that lets a Claude Code session pull your results, set your feed and publish content with those routes, with `npm run study-login` to sign in once (see [docs/mcp.md](docs/mcp.md)). `tools` holds the deploy command and the spike page, and `infra` the Terraform (see [docs/deploy.md](docs/deploy.md)). The other packages have a placeholder `src/index.ts` and a test, and `packages/app` also has the login page.

## Layout

```
packages/
  schema/   one definition of the manifest, bridge messages, events and feed
  app/      the phone app
  api/      the Lambda: the login gate (docs/gate.md), the study routes and the owner API (docs/api.md)
  mcp/      the study MCP server for Claude Code, and `study-login` (docs/mcp.md)
  kits/     item checker, bridge script, starter templates, builders for narrated decks and listens
tools/      the deploy command (docs/deploy.md) and the iPhone spike page (tools/spike)
infra/      Terraform for AWS: CloudFront, S3, the Lambda, DynamoDB
content/    the study items, the Java their slides show, and the tests of both (docs/content.md)
e2e/        Playwright tests: Chromium and WebKit, iPhone size and desktop size
docs/       one file per part
```

TypeScript everywhere, npm workspaces, no Bazel.

## Setup

```
nvm install
npm ci
npx playwright install chromium webkit
```

You also need a JDK 21 or newer, because the content tests compile and run the Java of the decks, and [uv](https://docs.astral.sh/uv/) to narrate a deck with the `edge-tts` engine (build only, not test).

`nvm install` reads `.nvmrc` (Node 26, the newest LTS that AWS Lambda runs). WebKit on Linux needs system libraries: see [docs/dependencies.md](docs/dependencies.md).

## Commands

| Command                                                         | What it does                                                                                                                                                                         |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm test`                                                      | Vitest in every package and in `tools`                                                                                                                                               |
| `npm test -w packages/<name>`                                   | Vitest in one package                                                                                                                                                                |
| `npm run e2e`                                                   | Playwright in Chromium and WebKit, at iPhone (390 x 844) and desktop                                                                                                                 |
| `npm run lint`                                                  | Typecheck, ESLint and a Prettier check                                                                                                                                               |
| `npm run typecheck`                                             | `tsc` in every package, in `e2e/` and on the root config files                                                                                                                       |
| `npm run format`                                                | Prettier rewrites every file                                                                                                                                                         |
| `npm run audit`                                                 | `npm audit`; fails on any finding                                                                                                                                                    |
| `npm run dev -w packages/app`                                   | The app at http://127.0.0.1:5173 (start a session at `#/start/<item>`)                                                                                                               |
| `npm run new-item -- --kind deck\|quiz\|listen\|html --id <id>` | Writes `content/<id>`, a new item that already passes `check-item`                                                                                                                   |
| `npm run check-item <folder>`                                   | Checks an item folder, in headless Chromium for a deck or html item. Exit 0 passed, 1 refused, 2 usage or environment error                                                          |
| `npm run build-item <source.ts> [-- --out <dir>] [--silent]`    | Builds a narrated deck or listen from a TypeScript source into `content/<id>`. Speech comes from the owner API and is cached. Exit 0 built, 1 problems, 2 usage or environment error |
| `npm run study-login -- --site https://<domain>`                | Signs in to the site with the passcode (read from stdin) and saves the session for the study MCP server                                                                              |
| `npm run deploy -- --profile NAME --dry-run`                    | Every step of the deploy to AWS; changes nothing on AWS                                                                                                                              |
| `npm run deploy -- --profile NAME`                              | The deploy; asks before it applies. Also `publish`, `set-passcode FILE`, `new-keys`, `new-owner-token`                                                                               |

## Docs

- [docs/gate.md](docs/gate.md): how the login gate works, its rules, and what the infrastructure must provide.
- [docs/api.md](docs/api.md): the routes behind the gate: the phone's (events in, feed and items out) and the owner's (results, feed, items, publish, retire, speech), each with its answers, and the table layout.
- [docs/deploy.md](docs/deploy.md): what is on AWS, how to deploy, how to set the passcode and the owner token, and what only the person can run.
- [docs/toolchain.md](docs/toolchain.md): how the workspaces, TypeScript, Vitest, Playwright, lint and format fit together.
- [docs/schema.md](docs/schema.md): the records in `packages/schema`, their fields and their limits.
- [docs/content-format.md](docs/content-format.md): how to make a study item that the app accepts: the manifest, the bridge, the one-file rule, the limits and the checker. Read it before you make content.
- [.claude/skills/make-study-item/SKILL.md](.claude/skills/make-study-item/SKILL.md): the project skill that tells a Claude Code session to read the guide, start from a template and run the checker before it says an item is done.
- [docs/kits.md](docs/kits.md): the code in `packages/kits`: the checker, the bridge script, the templates, the builders and the three commands.
- [docs/mcp.md](docs/mcp.md): the study MCP server in `packages/mcp`: how to set it up (`study-login`, the owner token), its six tools (`sync_results`, `get_feed`, `set_feed`, `list_items`, `publish_item`, `retire_item`), the note at the start of a session, its files, its errors and its two secrets.
- [docs/app.md](docs/app.md): the phone app in `packages/app`: the routes, the feed, the fallback rules, the Library and Progress screens, the session rules, the item host and its message rules, the start message, the IndexedDB layout (the saved session and the outbox), Night, and how to run its tests.
- [docs/dependencies.md](docs/dependencies.md): every dependency, with its version, its last release and its CVE check.
- [docs/offline.md](docs/offline.md): the service worker, saving for offline, the outbox, the status line, the wake lock and how they are tested.
- [docs/spike-checklist.md](docs/spike-checklist.md): the throwaway page at `/spike/` that tests offline play, sound and the lock screen on the iPhone (design Section 6, R1 to R4), and the steps to run it.
