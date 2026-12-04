import {
  ITEM_MAX_BYTES,
  MANIFEST_MAX_BYTES,
  confirmInputSchema,
  manifestSchema,
  publishInputSchema,
  type ConfirmAnswer,
  type Manifest,
  type PublishAnswer,
} from "@joes-learning-app/schema";
import { reasonOf } from "../events";
import { say } from "../respond";
import type { Answer, Request } from "../types";
import type { OwnerDeps } from "./deps";
import {
  UPLOAD_EXPIRES_SECONDS,
  contentTypeOf,
  type ItemFile,
  type Uploads,
} from "./ports";
import { orOwnerUnavailable } from "./unavailable";

/** What the publish routes need: the owner store, and S3 for the files of an item. */
export interface PublishDeps extends OwnerDeps {
  readonly uploads: Uploads;
}

/** The path of the publish route. */
export const PUBLISH_PATH = "/api/owner/publish";

/**
 * The most bytes that a POST to the publish route may have: a manifest of the largest
 * size there is, and the envelope around it. Every other route keeps 64 KiB.
 */
export const PUBLISH_BODY_MAX = MANIFEST_MAX_BYTES + 1024;

/** The file of the manifest's entry, as the place on S3. */
function entryOf(manifest: Manifest): ItemFile | undefined {
  return manifest.kind === "quiz"
    ? undefined
    : { id: manifest.id, version: manifest.version, file: manifest.entry };
}

/**
 * POST /api/owner/publish {manifest}: the first of the two calls of a publish. It checks
 * the manifest against the schema (400, with the first issue), refuses a version that is
 * not above the item's live one, even a retired one (409, with the live version), writes
 * `manifest.json` to `items/<id>/<version>/` and answers a form for exactly the entry
 * file: its key, 1 byte to the item cap, its type, 10 minutes. A quiz has no entry file,
 * so its `upload` is null. **Nothing here changes what is live**: only a confirm does, so
 * a publish that is never finished leaves the old version where it was. Publishing the
 * same version again before it is confirmed is allowed and starts over. A fault of the
 * store or of S3 is a 503.
 */
export function postPublish(
  request: Request,
  { store, uploads, now, log }: PublishDeps,
): Promise<Answer> {
  return orOwnerUnavailable(async () => {
    const input = publishInputSchema.safeParse(request.body ?? {});
    if (!input.success) {
      return say(400, `send {"manifest": {...}}; ${reasonOf(input.error)}`);
    }
    const { manifest } = input.data;
    const live = await store.readItem(manifest.id);
    if (live !== undefined && live.manifest.version >= manifest.version) {
      return {
        status: 409,
        body: {
          error: `version ${String(manifest.version)} is not above ${String(live.manifest.version)}, the version of ${manifest.id} that is ${live.retiredAt === null ? "live" : "retired"}; publish a higher version`,
          version: live.manifest.version,
        },
      };
    }
    await uploads.writeManifest(manifest);
    const entry = entryOf(manifest);
    const form =
      entry === undefined ? undefined : await uploads.presignEntry(entry);
    const body: PublishAnswer = {
      upload:
        form === undefined
          ? null
          : { url: form.url, fields: { ...form.fields } },
      expiresAt:
        form?.expiresAt ??
        new Date(now().getTime() + UPLOAD_EXPIRES_SECONDS * 1000).toISOString(),
    };
    return { status: 200, body };
  }, log);
}

/** A refusal of a confirm: the upload is not what was published. */
const notReady = (why: string): Answer => say(409, why);

/**
 * POST /api/owner/publish/confirm {id, version}: the second call, and the only one that
 * changes what is live. It reads `manifest.json` back from S3 and checks it again against
 * the schema and against the id and version asked for; for an item with an entry file it
 * checks that the file is there, 1 byte to the item cap, with the type that its extension
 * fixes; and only then does the one write that makes the version live, which is refused
 * unless the version is above the live one. Whatever is wrong is a 409 that says what, and
 * the old version stays live. A fault of S3 or of the store is a 503, with the same result.
 */
export function postConfirm(
  request: Request,
  { store, uploads, now, log }: PublishDeps,
): Promise<Answer> {
  return orOwnerUnavailable(async () => {
    const input = confirmInputSchema.safeParse(request.body ?? {});
    if (!input.success) {
      return say(
        400,
        `send {"id": <item>, "version": <n>}; ${reasonOf(input.error)}`,
      );
    }
    const { id, version } = input.data;
    const where = `${id} version ${String(version)}`;
    const text = await uploads.readManifest(id, version);
    if (text === undefined) {
      return notReady(`${where} was not published: publish it first`);
    }
    const manifest = manifestOf(text);
    if (typeof manifest === "string") {
      return notReady(
        `the manifest of ${where} on S3 is not valid: ${manifest}`,
      );
    }
    if (manifest.id !== id || manifest.version !== version) {
      return notReady(`the manifest on S3 is not the one of ${where}`);
    }
    const entry = entryOf(manifest);
    if (entry !== undefined) {
      const found = await uploads.headEntry(entry);
      if (found === undefined) {
        return notReady(
          `${entry.file} of ${where} was not uploaded: post the file to the form from the publish, within 10 minutes, or publish again`,
        );
      }
      if (found.size < 1 || found.size > ITEM_MAX_BYTES) {
        return notReady(
          `${entry.file} of ${where} is ${String(found.size)} bytes, and a file must be 1 to ${String(ITEM_MAX_BYTES)}`,
        );
      }
      if (found.contentType !== contentTypeOf(entry.file)) {
        return notReady(
          `${entry.file} of ${where} has the type ${JSON.stringify(found.contentType)}, and it must be ${JSON.stringify(contentTypeOf(entry.file))}`,
        );
      }
    }
    const at = now().toISOString();
    const result = await store.putLiveItem(manifest, at);
    if (result.result === "conflict") {
      return {
        status: 409,
        body: {
          error: `version ${String(result.version)} of ${id} is live, and ${String(version)} is not above it`,
          version: result.version,
        },
      };
    }
    const body: ConfirmAnswer = { id, version, publishedAt: at };
    return { status: 200, body };
  }, log);
}

/** The manifest in a text, or why it is not one (never the text). */
function manifestOf(text: string): Manifest | string {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return "it is not JSON";
  }
  const parsed = manifestSchema.safeParse(json);
  return parsed.success ? parsed.data : reasonOf(parsed.error);
}
