# Toolchain

One language (TypeScript) and one package manager (npm) from the phone to the Lambda to the MCP server. This follows decision 5.7 on the design page. Bazel is not used: the rule is one build tool per language, and there is one language.

## Node and npm

- `.nvmrc` and `engines.node` in `package.json` name Node 26, the newest LTS that AWS Lambda runs (`nodejs26.x`).
- `.npmrc` sets `save-exact=true` (every version is pinned) and `engine-strict=true` (a wrong Node version fails `npm install` and `npm ci`).
- The lockfile, `package-lock.json`, is committed. Use `npm ci` to install from it.
- `docs/dependencies.md` has a row for every direct dependency. Add the row in the same commit as the dependency.

## Workspaces

The root `package.json` is private and lists `packages/*` and `tools` as workspaces. `tools` is the deploy command (see [deploy.md](deploy.md)); it is not a package of the app. The five packages are `@joes-learning-app/schema`, `app`, `api`, `mcp` and `kits`. Each one:

- exports `./src/index.ts` (the source, with no build step), so a package can import another one by name (`app`, `api`, `mcp` and `kits` import `@joes-learning-app/schema` this way, with the version `*`; see [schema.md](schema.md));
- has its own `typecheck` and `test` scripts, so `npm test -w packages/<name>` runs only that package;
- has a `tsconfig.json` that extends `tsconfig.base.json`, and a `vitest.config.ts` that names its Vitest project.

`e2e/` is a plain folder, not a workspace. It has its own `tsconfig.json`.

## TypeScript

`tsconfig.base.json` holds every setting. It turns on `strict` and also `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax` and `isolatedModules`. `moduleDetection: force` makes every file a module. Module resolution is `Bundler`, and `noEmit` is on: Vite and Vitest transform the code, and `tsc` only checks it.

Each `tsconfig.json` extends the base and adds only what differs: `packages/app` adds the DOM library and no Node types; the other packages and `e2e/` add Node types. The root `tsconfig.json` covers the root config files (`vitest.config.ts` and `playwright.config.ts`).

`npm run typecheck` runs `tsc` in every workspace, then in `e2e/`, then at the root.

TypeScript is on 6.0.x because `typescript-eslint` does not yet accept 7.x (see `docs/dependencies.md`).

## Vitest

Unit tests sit beside their code as `*.test.ts`. Each package has a `vitest.config.ts` with `test.name` set to the package name. The root `vitest.config.ts` lists `packages/*` and `tools` as projects, so `npm test` runs `vitest run` once over all six. `tools/vitest.setup.ts` makes every function of `node:child_process`, and `fetch`, refuse and note the call, so that no test of the deploy can start `aws` or `terraform` or reach the network; a test that makes such a call fails, even when the code under test catches the error. Inside a package, `npm test -w packages/<name>` runs only that package's tests.

## Playwright

`playwright.config.ts` has four projects: `chromium-iphone`, `webkit-iphone`, `chromium-desktop` and `webkit-desktop`.

- iPhone projects use the Playwright `iPhone 14` device with the viewport set to its screen size, 390 x 844. (The device's own viewport, 390 x 664, leaves out Safari's toolbars.)
- Desktop projects use `Desktop Chrome` and `Desktop Safari` (1280 x 720).
- `webServer` starts the app's dev server on the fixed port 5180 before the tests and never reuses a server that is already running.
- Tests are in `e2e/`. `e2e/app-shell.spec.ts` checks the home screen, the Night theme and the viewport size of each project. The player is tested by `e2e/session.spec.ts`, `e2e/item-sandbox.spec.ts` and `e2e/resume.spec.ts` (see [app.md](app.md)). `e2e/login.spec.ts` drives the login page (`packages/app/public/login.html`) against a stand-in for `/api/login`, including the page that a sandbox gives no origin.

`npx playwright install chromium webkit` downloads the browsers. See `docs/dependencies.md` for what WebKit needs on Linux.

## Lint and format

- `eslint.config.js` is a flat config: `@eslint/js` recommended, then `typescript-eslint` strict and stylistic type-checked rules (for example, no floating promises), then `eslint-config-prettier` last. Typed rules use each file's nearest `tsconfig.json` (the project service). Plain JavaScript files get no typed rules.
- `.prettierrc.json` is empty: Prettier defaults. `.prettierignore` skips `.lavish/`, `.claude/worktrees/` and the lockfile. Prettier also skips what `.gitignore` lists.
- `npm run lint` runs `npm run typecheck`, `eslint .` and `prettier --check .`. `npm run format` runs `prettier --write .`.

## Audit

`npm run audit` runs `npm audit` and fails on any finding. It checks the whole tree, including packages that are not direct dependencies. It needs the network.

## Out of scope for now

There is no Workbox and no saved item yet. `packages/app` is a React app with hash routes (see [app.md](app.md)), and it has the login page, `public/login.html`. `packages/schema` (see [schema.md](schema.md)), `packages/api`, which holds the login gate and the study routes (see [gate.md](gate.md) and [api.md](api.md)), `packages/kits` (see [kits.md](kits.md)) and `packages/mcp`, the study MCP server (see [mcp.md](mcp.md)), hold their own code.
