# Schema

`packages/schema` is the one definition of the content format and the data records. The app, the API, the MCP server and the checker import it by name (`@joes-learning-app/schema`), so they cannot drift apart. This follows decision 5.2 and Section 3 on the design page. It is written with zod (`zod` 4.6.7, see [dependencies.md](dependencies.md)). Each record has a validator (a zod schema) and a type inferred from it. Types and validators only: there is no API and no UI here.

Rules that hold for every record:

- Objects are strict. An unknown key is refused.
- A validator never changes its input. Nothing is trimmed or defaulted.
- Every limit is in one constant, `LIMITS` in `src/common.ts`. A text of exactly the limit passes; one character over is refused. Lengths count UTF-16 code units (`String.length`).
- Only the current zod 4 API is used: `z.strictObject`, `z.uuid()`, `z.iso.datetime()` and the `error` option. No deprecated zod call is used.

## Shared pieces (`src/common.ts`)

| Name           | Rule                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `slugId`       | Lowercase letters and digits, joined by single hyphens, at most 64 (`LIMITS.slug`). No leading or trailing hyphen. For example `obs-3`.     |
| `uuid`         | A UUID (`z.uuid()`).                                                                                                                        |
| `utcTimestamp` | An ISO 8601 time in UTC that ends in `Z`, such as `2026-12-04T09:30:00.123Z`. An offset (`+10:00`), a missing `Z` or a bad date is refused. |
| bounded text   | A string of at most N characters that is not blank (not only spaces). Used for every title, prompt, option and reason.                      |

## Limits (`LIMITS`)

| Key            | Value | Used for                         |
| -------------- | ----- | -------------------------------- |
| `slug`         | 64    | an item id, a question id        |
| `entry`        | 100   | the entry file name              |
| `title`        | 120   | the item title                   |
| `track`        | 60    | the track name                   |
| `prompt`       | 500   | a question prompt                |
| `option`       | 200   | one answer option                |
| `why`          | 500   | the reason shown after an answer |
| `optionsMin`   | 2     | the fewest options in a question |
| `optionsMax`   | 6     | the most options in a question   |
| `questionsMax` | 30    | the most questions in an item    |
| `minutesMin`   | 1     | the shortest item, in minutes    |
| `minutesMax`   | 60    | the longest item, in minutes     |
