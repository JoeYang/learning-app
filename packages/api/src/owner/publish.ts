import {
  MANIFEST_MAX_BYTES,
  publishInputSchema,
  type Manifest,
  type PublishAnswer,
} from "@joes-learning-app/schema";
import { reasonOf } from "../events";
import { say } from "../respond";
import type { Answer, Request } from "../types";
import type { OwnerDeps } from "./deps";
import { UPLOAD_EXPIRES_SECONDS, type ItemFile, type Uploads } from "./ports";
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
