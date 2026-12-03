# Kits

`packages/kits` holds the tools that make and check study content. This follows decision 5.2 on the design page. The guide for the people and agents who write content is [content-format.md](content-format.md). This file describes the code.

## The checker (`src/check`)

`checkItem(folder)` decides whether an item folder is one that the app can use. It answers a `CheckResult`: `{ ok, problems }`. `ok` is true exactly when `problems` is empty. Each problem is a `CheckProblem`: `{ check, message }`. The checker reports every problem it finds, not only the first.

`check` says which part found the problem:

| `check`     | The part                                                           |
| ----------- | ------------------------------------------------------------------ |
| `folder`    | the folder is missing, or is not a folder                          |
| `manifest`  | `manifest.json` is missing, too big, not JSON, or fails the schema |
| `questions` | a question has no key (`answer`) or no reason (`why`)              |
| `files`     | the folder holds something other than the manifest and the entry   |
| `entry`     | the entry file is missing, or a `listen` entry is not audio        |
| `size`      | a file is over its byte limit                                      |
| `urls`      | the entry points at something outside itself                       |
| `bridge`    | a message has an unknown bridge version, or is malformed           |
| `done`      | the item never called `study.done()`                               |
| `runtime`   | the item threw an error, or asked for an outside URL, when it ran  |
| `browser`   | Chromium would not start                                           |

`CheckOptions` are all optional. `maxBytes` (default `ITEM_MAX_BYTES`, 25 MiB), `timeoutMs` (default 30 000) and `maxClicks` (default 300) set the caps. `executablePath` points at another Chromium binary. Tests use them to set small caps and to make Chromium go missing.
