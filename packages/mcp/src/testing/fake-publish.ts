import { randomBytes } from "node:crypto";
import {
  confirmInputSchema,
  publishInputSchema,
  retireInputSchema,
  type Manifest,
} from "@joes-learning-app/schema";
import type { FakeApi } from "./fake-api";
import { say, type Answer, type RecordedRequest } from "./fake-http";
import { reasonOf } from "./fake-owner";
import { liveTopicsListing } from "./fake-topics";

/** The owner routes that publish and retire, over the fake's store, with the form of the upload. */

const UPLOAD_MINUTES = 10;

const TYPES: Readonly<Record<string, string>> = {
  html: "text/html; charset=utf-8",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
};

const entryOf = (manifest: Manifest): string | undefined =>
  "entry" in manifest ? manifest.entry : undefined;

function publish(fake: FakeApi, request: RecordedRequest): Answer {
  const input = publishInputSchema.safeParse(JSON.parse(request.body));
  if (!input.success) {
    return say(400, `send {"manifest": {...}}; ${reasonOf(input.error)}`);
  }
  const { manifest } = input.data;
  const live = fake.store.items.get(manifest.id);
  if (live !== undefined && live.manifest.version >= manifest.version) {
    return {
      status: 409,
      body: {
        error: `version ${String(manifest.version)} is not above ${String(live.manifest.version)}, the version of ${manifest.id} that is live; publish a higher version`,
        version: live.manifest.version,
      },
    };
  }
  const entry = entryOf(manifest);
  const fields =
    entry === undefined
      ? null
      : {
          key: `items/${manifest.id}/${String(manifest.version)}/${entry}`,
          "Content-Type": TYPES[entry.split(".").at(-1) ?? ""] ?? "text/plain",
          policy: randomBytes(12).toString("base64"),
          "x-amz-signature": randomBytes(12).toString("hex"),
        };
  fake.store.pending.set(`${manifest.id}/${String(manifest.version)}`, {
    manifest,
    fields,
    uploadedBytes: null,
  });
  return {
    status: 200,
    body: {
      upload: fields === null ? null : { url: fake.uploads.url, fields },
      expiresAt: new Date(
        fake.now().getTime() + UPLOAD_MINUTES * 60_000,
      ).toISOString(),
    },
  };
}

function confirm(fake: FakeApi, request: RecordedRequest): Answer {
  const input = confirmInputSchema.safeParse(JSON.parse(request.body));
  if (!input.success) {
    return say(400, `send {"id", "version"}; ${reasonOf(input.error)}`);
  }
  const { id, version } = input.data;
  const key = `${id}/${String(version)}`;
  const pending = fake.store.pending.get(key);
  if (pending === undefined) {
    return say(409, `no publish was made for ${id} version ${String(version)}`);
  }
  if (pending.fields !== null && pending.uploadedBytes === null) {
    return say(409, "the entry file was not uploaded");
  }
  const live = fake.store.items.get(id);
  if (live !== undefined && live.manifest.version >= version) {
    return say(409, `version ${String(version)} is not above the live one`);
  }
  const publishedAt = fake.now().toISOString();
  fake.store.items.set(id, {
    manifest: pending.manifest,
    publishedAt,
    retiredAt: null,
  });
  fake.store.pending.delete(key);
  return { status: 200, body: { id, version, publishedAt } };
}

function retire(fake: FakeApi, request: RecordedRequest): Answer {
  const input = retireInputSchema.safeParse(JSON.parse(request.body));
  if (!input.success) {
    return say(400, `send {"id": <item>}; ${reasonOf(input.error)}`);
  }
  const { id } = input.data;
  const topics = liveTopicsListing(fake.store, id);
  if (topics.length > 0) {
    return {
      status: 409,
      body: {
        error: `${id} is in the live topic "${topics.join('", "')}": publish a version of the topic without it, or retire the topic, first; nothing was changed`,
        topics,
      },
    };
  }
  const item = fake.store.items.get(id);
  if (item === undefined) {
    return say(404, `there is no item ${id}`);
  }
  item.retiredAt ??= fake.now().toISOString();
  const { version, entries } = fake.store.feed;
  const kept = entries.filter(
    (entry) => entry.item !== id && entry.warmup.every((w) => w.item !== id),
  );
  if (kept.length !== entries.length) {
    fake.store.feed = { version: version + 1, entries: kept };
  }
  return { status: 200, body: { id, retired: true } };
}

/** Adds the publish, confirm and retire routes to the fake. */
export function installPublishRoutes(fake: FakeApi): void {
  fake.routes.push((request) => {
    const route = `${request.method} ${request.path}`;
    switch (route) {
      case "POST /api/owner/publish":
        return publish(fake, request);
      case "POST /api/owner/publish/confirm":
        return confirm(fake, request);
      case "POST /api/owner/retire":
        return retire(fake, request);
      default:
        return undefined;
    }
  });
}
