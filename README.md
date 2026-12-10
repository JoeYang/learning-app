# Joe's Learning App

A learning app for the iPhone: short study sessions, grouped into topics that Claude makes for you. The design is on the design page, `.lavish/learning-app-design.html`.

The app has a login gate, Home (the topics in progress, each with Resume), a Library of topics (each with a page of its phases and items, and Continue), a Progress screen and a session player that queues each answer as an event and plays with no signal the items that were downloaded (Download and Remove on the items; see [docs/offline.md](docs/offline.md)). A study MCP server lets a Claude Code session sync results and publish items. Terraform and a deploy command put it on AWS. Each part has a page in `docs/`, listed below. [docs/first-session.md](docs/first-session.md) is the run sheet for the first real session on the iPhone.

## Layout

```
packages/
  schema/   one definition of the manifest, topics, bridge messages and events
  app/      the phone app
  api/      the Lambda: the login gate (docs/gate.md), the study routes and the owner API (docs/api.md)
  mcp/      the study MCP server for Claude Code, and `study-login` (docs/mcp.md)
  kits/     item checker, bridge script, starter templates, builders for narrated decks and listens
tools/      the deploy command (docs/deploy.md), the dev site of `npm run dev` (docs/app.md) and the iPhone spike page (tools/spike)
infra/      Terraform for AWS: CloudFront, S3, the Lambda, DynamoDB
content/    the study items, the Java their slides show, and the tests of both (docs/content.md)
results/    the events synced from the phone (events.jsonl); not in the repo yet, the first sync creates it
e2e/        Playwright tests at iPhone size and desktop size: Chromium every run, WebKit before a deploy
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

| Command                                                                        | What it does                                                                                                                                                                         |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm test`                                                                     | Vitest in every package, in `tools` and in `content`, four test files at a time                                                                                                      |
| `npm test -w packages/<name>`                                                  | Vitest in one package                                                                                                                                                                |
| `npm run e2e`                                                                  | Playwright in Chromium, at iPhone (390 x 844) and desktop size, four browsers at a time: the everyday run                                                                            |
| `npm run e2e:all`                                                              | The same in WebKit too, and the spike page's tests: run it before a deploy                                                                                                           |
| `npm run lint`                                                                 | Typecheck, ESLint and a Prettier check                                                                                                                                               |
| `npm run typecheck`                                                            | `tsc` in every package, in `e2e/` and on the root config files                                                                                                                       |
| `npm run format`                                                               | Prettier rewrites every file                                                                                                                                                         |
| `npm run audit`                                                                | `npm audit`; fails on any finding                                                                                                                                                    |
| `npm run dev`                                                                  | The app at http://127.0.0.1:5173 with the items and topics of `content/`, on a local copy of the site; nothing talks to AWS (docs/app.md, "Run it locally")                          |
| `npm run dev -w packages/app`                                                  | The app alone, with no content and no API: the dev server of the e2e tests, which give it another port                                                                               |
| `npm run new-item -- --kind deck\|quiz\|listen\|html --id <id> [--topic <id>]` | Writes `content/<id>`, a new item that already passes `check-item`. With `--topic`, it also adds the item to the last phase of `content/topics/<id>.json`                            |
| `npm run check-item <folder>`                                                  | Checks an item folder, in headless Chromium for a deck or html item. Exit 0 passed, 1 refused, 2 usage or environment error                                                          |
| `npm run check-topic <file>`                                                   | Checks a topic file: the schema, and that each of its items has a folder. Exit 0 passed, 1 refused, 2 usage or environment error                                                     |
| `npm run build-item <source.ts> [-- --out <dir>] [--silent]`                   | Builds a narrated deck or listen from a TypeScript source into `content/<id>`. Speech comes from the owner API and is cached. Exit 0 built, 1 problems, 2 usage or environment error |
| `npm run study-login -- --site https://<domain>`                               | Signs in to the site with the passcode (read from stdin) and saves the session for the study MCP server                                                                              |
| `npm run deploy -- --profile NAME --dry-run`                                   | Every step of the deploy to AWS; changes nothing on AWS                                                                                                                              |
| `npm run deploy -- --profile NAME`                                             | The deploy; asks before it applies. Also `publish`, `set-passcode FILE`, `new-keys`, `new-owner-token`                                                                               |

## Docs

- [docs/first-session.md](docs/first-session.md): the run sheet for the first study session on the real site and the iPhone, step by step, with the result of each.
- [docs/gate.md](docs/gate.md): how the login gate works, its rules, and what the infrastructure must provide.
- [docs/api.md](docs/api.md): the routes behind the gate: the phone's (events in, items, topics and progress out, and a topic reset) and the owner's (results, items, publish, retire, speech, and the topics: list, publish, retire, reset), each with its answers, and the table layout.
- [docs/deploy.md](docs/deploy.md): what is on AWS, how to deploy, the order of a deploy that takes a route away (the feed server of #36 goes only after the app of #35), how to set the passcode and the owner token, and what only the person can run.
- [docs/toolchain.md](docs/toolchain.md): how the workspaces, TypeScript, Vitest, Playwright, lint and format fit together.
- [docs/schema.md](docs/schema.md): the records in `packages/schema`, their fields and their limits.
- [docs/content-format.md](docs/content-format.md): how to make a study item that the app accepts: the manifest, the bridge, the one-file rule, the limits and the checker. Read it before you make content.
- [.claude/skills/make-study-item/SKILL.md](.claude/skills/make-study-item/SKILL.md): the project skill that tells a Claude Code session to read the guide, start from a template and run the checker before it says an item is done.
- [docs/kits.md](docs/kits.md): the code in `packages/kits`: the checker, the bridge script, the templates, the builders and the three commands.
- [docs/mcp.md](docs/mcp.md): the study MCP server in `packages/mcp`: how to set it up (`study-login`, the owner token), its tools (`sync_results`, `list_items`, `publish_item`, `retire_item`, `list_topics`, `publish_topic`, `retire_topic`), the note at the start of a session, its files, its errors and its two secrets.
- [docs/app.md](docs/app.md): the phone app in `packages/app`: the routes, Home, the Library, the topic page and the Progress screen, the topic model and the catalog hook, the session rules, the item host and its message rules, the start message, the IndexedDB layout (the saved session and the outbox), Night, and how to run its tests.
- [docs/dependencies.md](docs/dependencies.md): every dependency, with its version, its last release and its CVE check.
- [docs/offline.md](docs/offline.md): the service worker, saving for offline, the outbox, the status line, the wake lock and how they are tested.
- [docs/spike-checklist.md](docs/spike-checklist.md): the throwaway page at `/spike/` that tests offline play, sound and the lock screen on the iPhone (design Section 6, R1 to R4), and the steps to run it.
