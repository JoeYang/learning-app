# Joe's Learning App

A learning app for the iPhone: a feed of short sessions that Claude orders for you. The design is on the design page, `.lavish/learning-app-design.html`.

This repo holds the toolchain, the schema, the tools for study content and the login gate so far. There is no app feature yet. `packages/schema` holds the zod definitions of the records. `packages/kits` holds the item checker, the bridge script and the starter templates. `packages/api` holds the login gate (see [docs/gate.md](docs/gate.md)). The other packages have a placeholder `src/index.ts` and a test, and `packages/app` also has a placeholder page and the login page.

## Layout

```
packages/
  schema/   one definition of the manifest, bridge messages, events and feed
  app/      the phone app
  api/      the Lambda: the login gate (docs/gate.md)
  mcp/      the study MCP server for Claude Code
  kits/     item checker, bridge script, starter templates (the deck builder comes later)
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

`nvm install` reads `.nvmrc` (Node 26, the newest LTS that AWS Lambda runs). WebKit on Linux needs system libraries: see [docs/dependencies.md](docs/dependencies.md).

## Commands

| Command                                                         | What it does                                                                                                                |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                                                      | Vitest in every package                                                                                                     |
| `npm test -w packages/<name>`                                   | Vitest in one package                                                                                                       |
| `npm run e2e`                                                   | Playwright in Chromium and WebKit, at iPhone (390 x 844) and desktop                                                        |
| `npm run lint`                                                  | Typecheck, ESLint and a Prettier check                                                                                      |
| `npm run typecheck`                                             | `tsc` in every package, in `e2e/` and on the root config files                                                              |
| `npm run format`                                                | Prettier rewrites every file                                                                                                |
| `npm run audit`                                                 | `npm audit`; fails on any finding                                                                                           |
| `npm run dev -w packages/app`                                   | The placeholder page at http://127.0.0.1:5173                                                                               |
| `npm run new-item -- --kind deck\|quiz\|listen\|html --id <id>` | Writes `content/<id>`, a new item that already passes `check-item`                                                          |
| `npm run check-item <folder>`                                   | Checks an item folder, in headless Chromium for a deck or html item. Exit 0 passed, 1 refused, 2 usage or environment error |

## Docs

- [docs/gate.md](docs/gate.md): how the login gate works, its rules, and what the infrastructure must provide.
- [docs/toolchain.md](docs/toolchain.md): how the workspaces, TypeScript, Vitest, Playwright, lint and format fit together.
- [docs/schema.md](docs/schema.md): the records in `packages/schema`, their fields and their limits.
- [docs/content-format.md](docs/content-format.md): how to make a study item that the app accepts: the manifest, the bridge, the one-file rule, the limits and the checker. Read it before you make content.
- [.claude/skills/make-study-item/SKILL.md](.claude/skills/make-study-item/SKILL.md): the project skill that tells a Claude Code session to read the guide, start from a template and run the checker before it says an item is done.
- [docs/kits.md](docs/kits.md): the code in `packages/kits`: the checker, the bridge script, the templates and the two commands.
- [docs/dependencies.md](docs/dependencies.md): every dependency, with its version, its last release and its CVE check.
