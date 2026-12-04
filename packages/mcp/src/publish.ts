import { readFile, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import type { CheckResult } from "@joes-learning-app/kits";
import {
  MANIFEST_MAX_BYTES,
  confirmAnswerSchema,
  manifestSchema,
  publishAnswerSchema,
  type Manifest,
} from "@joes-learning-app/schema";
import { resolveItemFolder } from "./item-folder";
import { codeOf } from "./session";
import { issueLines } from "./tools";
import { StudyError, type OwnerClient, type Paths } from "./types";
import { uploadEntry } from "./upload";

export interface PublishDeps {
  readonly client: OwnerClient;
  readonly paths: Paths;
  /** The checker of `packages/kits`: `check-item`. A test gives a fake. */
  readonly checkItem: (folder: string) => Promise<CheckResult>;
  /** `fetch` for the upload, unless a test gives its own. */
  readonly fetch?: typeof fetch;
  /** The time the upload may take, unless a test gives its own. */
  readonly uploadTimeoutMs?: number;
}

const UNCHANGED = "Nothing that is live was changed.";
const UNKNOWN =
  "It is not known whether the new version went live: call list_items to see which version is live.";

/** The same error with a note at the end of its message, keeping its kind, status and body. */
function withNote(error: StudyError, note: string): StudyError {
  return new StudyError(error.kind, `${error.message} ${note}`, {
    ...(error.status === undefined ? {} : { status: error.status }),
    body: error.body,
  });
}

/** A line of a problem on one line, as `check-item` prints it. */
const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

/** `FAIL <check>: <message>` for each problem, or the reason that the check could not run. */
async function runCheck(deps: PublishDeps, folder: string): Promise<void> {
  let result: CheckResult;
  try {
    result = await deps.checkItem(folder);
  } catch (error) {
    throw new StudyError(
      "check-failed",
      `check-item could not run (${error instanceof Error ? oneLine(error.message) : "unknown fault"}), so nothing was sent or uploaded.`,
    );
  }
  if (!result.ok) {
    throw new StudyError(
      "check-failed",
      [
        ...result.problems.map(
          (problem) => `FAIL ${problem.check}: ${oneLine(problem.message)}`,
        ),
        `check-item refused ${basename(folder)}, so nothing was sent or uploaded.`,
      ].join("\n"),
    );
  }
}

async function readManifest(folder: string): Promise<Manifest> {
  const file = join(folder, "manifest.json");
  let text: string;
  try {
    if ((await stat(file)).size > MANIFEST_MAX_BYTES) {
      throw new StudyError(
        "local-file",
        "manifest.json is bigger than the most that a manifest may be.",
      );
    }
    text = await readFile(file, "utf8");
  } catch (error) {
    if (error instanceof StudyError) {
      throw error;
    }
    throw new StudyError(
      "local-file",
      `manifest.json of ${basename(folder)} could not be read (${codeOf(error)}).`,
    );
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new StudyError(
      "local-file",
      `manifest.json of ${basename(folder)} is not JSON.`,
    );
  }
  const parsed = manifestSchema.safeParse(value);
  if (!parsed.success) {
    throw new StudyError(
      "local-file",
      `manifest.json of ${basename(folder)} is not a valid manifest:\n${issueLines(
        parsed.error,
      )
        .map((line) => `- ${line}`)
        .join("\n")}`,
    );
  }
  return parsed.data;
}

/**
 * The `publish_item` tool. In this order, and each step only when the one before passed:
 *
 * 1. the folder must be a direct child of `content/` (links followed);
 * 2. `check-item` runs, and when it refuses, its problems are the answer, one `FAIL` line each,
 *    and no request is made;
 * 3. the manifest is read and posted to `publish`, which changes nothing that is live;
 * 4. for an item with an entry file, the file is uploaded with the form that came back, with no
 *    cookie and no token (a quiz has no file);
 * 5. `confirm` makes the version live. It is the only call that changes what is live.
 *
 * So a fault in step 3 or 4 leaves what was live as it was. A fault in step 5 that gave no
 * answer says that it is not known, and to look at `list_items`.
 */
export async function publishItem(
  deps: PublishDeps,
  folder: string,
): Promise<string> {
  const real = await resolveItemFolder(deps.paths, folder);
  await runCheck(deps, real);
  const manifest = await readManifest(real);

  let published;
  try {
    published = await deps.client.post(
      "/api/owner/publish",
      { manifest },
      publishAnswerSchema,
    );
  } catch (error) {
    throw error instanceof StudyError ? withNote(error, UNCHANGED) : error;
  }

  let uploaded = "A quiz has no file to upload.";
  if (published.upload !== null) {
    if (!("entry" in manifest)) {
      throw new StudyError(
        "unexpected",
        `the API gave an upload form for ${manifest.id}, which has no entry file. ${UNCHANGED}`,
      );
    }
    try {
      const bytes = await uploadEntry({
        form: published.upload,
        folder: real,
        entry: manifest.entry,
        ...(deps.fetch === undefined ? {} : { fetch: deps.fetch }),
        ...(deps.uploadTimeoutMs === undefined
          ? {}
          : { timeoutMs: deps.uploadTimeoutMs }),
      });
      uploaded = `Uploaded ${manifest.entry} (${String(bytes)} bytes).`;
    } catch (error) {
      throw error instanceof StudyError ? withNote(error, UNCHANGED) : error;
    }
  }

  try {
    const live = await deps.client.post(
      "/api/owner/publish/confirm",
      { id: manifest.id, version: manifest.version },
      confirmAnswerSchema,
    );
    return `Published ${live.id} version ${String(live.version)}: it went live at ${live.publishedAt}. ${uploaded}`;
  } catch (error) {
    if (!(error instanceof StudyError)) {
      throw error;
    }
    const unknown = error.kind === "unavailable" || error.kind === "unexpected";
    throw withNote(error, unknown ? UNKNOWN : UNCHANGED);
  }
}
