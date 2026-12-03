# Joe's Learning App

A learning app for the iPhone: a feed of short sessions that Claude orders for you. The design is on the design page, `.lavish/learning-app-design.html`.

This repo holds the toolchain and the schema so far. There is no app feature yet. `packages/schema` holds the zod definitions of the records. The other packages have a placeholder `src/index.ts` and a test, and `packages/app` also has a placeholder page.

## Layout

```
packages/
  schema/   one definition of the manifest, bridge messages, events and feed
  app/      the phone app
  api/      the Lambda
  mcp/      the study MCP server for Claude Code
  kits/     deck and quiz builders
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

| Command                       | What it does                                                         |
| ----------------------------- | -------------------------------------------------------------------- |
| `npm test`                    | Vitest in every package                                              |
| `npm test -w packages/<name>` | Vitest in one package                                                |
| `npm run e2e`                 | Playwright in Chromium and WebKit, at iPhone (390 x 844) and desktop |
| `npm run lint`                | Typecheck, ESLint and a Prettier check                               |
| `npm run typecheck`           | `tsc` in every package, in `e2e/` and on the root config files       |
| `npm run format`              | Prettier rewrites every file                                         |
| `npm run audit`               | `npm audit`; fails on any finding                                    |
| `npm run dev -w packages/app` | The placeholder page at http://127.0.0.1:5173                        |

## Docs

- [docs/toolchain.md](docs/toolchain.md): how the workspaces, TypeScript, Vitest, Playwright, lint and format fit together.
- [docs/schema.md](docs/schema.md): the records in `packages/schema`, their fields and their limits.
- [docs/dependencies.md](docs/dependencies.md): every dependency, with its version, its last release and its CVE check.
