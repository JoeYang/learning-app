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
