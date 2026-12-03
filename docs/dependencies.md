# Dependencies

Every dependency is checked before it goes in. Its row is added in the same commit as the dependency.

## How a dependency is picked

- It must be maintained. Evidence: the date of its latest release (`npm view <pkg> time`), the number of stable releases in the last 12 months, and the last push to its repository (GitHub API).
- It must have no known vulnerability. Evidence: the OSV database (`api.osv.dev`, npm ecosystem) for that exact version, and `npm audit` for the whole tree. The date of each check is in the row.
- The version is pinned exactly (`save-exact=true` in `.npmrc`). The lockfile is committed.
- The version is the newest release that was at least 7 days old on 3 Dec 2026. A release that is only hours old has had little time for the community to find a problem or a compromise. The tree was resolved with `npm install --before=2026-11-27`.
- Direct dependencies only are listed. `npm audit` covers the rest of the tree.

## Runtime

Node.js 26, set as `engines.node` (`>=26.0.0 <27.0.0`) in `package.json` and in `.nvmrc`.

- Why: it is the newest LTS that AWS Lambda runs. The AWS Lambda runtimes page lists `nodejs26.x` as supported (checked 3 Dec 2026). nodejs.org lists Node 26 "Lithium" as the Latest LTS.
- Maintenance: the latest release is v26.14.0 (30 Nov 2026). The nodejs/node repository was pushed on 3 Dec 2026.
- CVE check (3 Dec 2026): **open item.** nodejs.org announced a security release for the 26.x, 24.x and 22.x lines on or shortly after 9 Dec 2026. The highest severity is HIGH. No CVE ids are published yet. Take the new 26.x release when it is out. Lambda patches its own `nodejs26.x` runtime.

## Packages

| Package | Version | Where | Purpose | Last release | Maintenance | CVE check |
| ------- | ------- | ----- | ------- | ------------ | ----------- | --------- |
| `typescript` | 6.0.3 (released 2026-04-16) | root, dev | Strict type checking (`tsc`) for every package. | 7.0.2, 2026-07-08 | 3 stable releases in 12 months; microsoft/TypeScript pushed 2026-12-03. Pinned to 6.0.3, not 7.0.2: `typescript-eslint` 8.74.0 declares the peer range `typescript >=4.8.4 <6.1.0`. Move to 7.x when it supports it. | 2026-12-03: OSV none for 6.0.3; `npm audit` 0 vulnerabilities. |
| `vitest` | 5.1.2 (released 2026-11-25) | root, dev | Unit test runner. The root config runs every package as one Vitest project. | 5.1.2, 2026-11-25 | 28 stable releases in 12 months; vitest-dev/vitest pushed 2026-12-02. Engines `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0` accepts Node 26. | 2026-12-03: OSV none for 5.1.2; `npm audit` 0 vulnerabilities. |
| `@types/node` | 26.6.11 (released 2026-11-26) | root, dev | Node.js types for every package except `app`. Matches the Node 26 runtime. | 26.6.11, 2026-11-26 | 147 stable releases in 12 months; DefinitelyTyped pushed 2026-12-02. | 2026-12-03: OSV none for 26.6.11; `npm audit` 0 vulnerabilities. |
