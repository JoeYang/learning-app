import { S3Client } from "@aws-sdk/client-s3";
import type { Topic } from "@joes-learning-app/schema";
import { vi } from "vitest";
import { DynamoStore } from "../dynamo-store";
import { DynamoOwnerStore } from "../owner/dynamo-owner-store";
import type { OwnerDeps } from "../owner/deps";
import {
  PUBLISH_PATH,
  postConfirm,
  postPublish,
  type PublishDeps,
} from "../owner/publish";
import { S3Uploads, presignWith } from "../owner/s3-uploads";
import type { OwnerStore, PutTopicResult } from "../store";
import type { Answer, Request } from "../types";
import { FakeDynamo } from "./fake-dynamo";
import { FakeS3, type FormToPost } from "./fake-s3";

export const table = "study-site";
export const bucket = "learning-app-123456789012";

/** The server's time in every owner test: when a route reads the clock, this is what it gets. */
export const now = new Date("2026-12-12T06:30:00.000Z");

/** The owner routes on a fake table, with the phone's own store beside them to set up and to look. */
export function ownerWorld() {
  const fake = new FakeDynamo(table);
  // DynamoDB gives a page of up to 1 MB: 501 events of under 1 KB each, as a page asks for.
  fake.pageSize = 1000;
  const log = vi.fn();
  const store = new DynamoOwnerStore(fake, table, log);
  const study = new DynamoStore(fake, table, log);
  const deps: OwnerDeps = { store, now: () => now, log };
  return { fake, store, study, log, deps };
}

// Keys made up for the tests: they only sign a form, and nothing is sent anywhere.
const signer = new S3Client({
  region: "ap-southeast-2",
  credentials: {
    accessKeyId: "AKIAFAKEKEYFORTESTS0",
    secretAccessKey: "fake-secret-access-key-for-tests-only",
    sessionToken: "fake-session-token-for-tests",
  },
});

/** The owner world, with S3 in memory beside it and the real S3 adapter over it. */
export function publishWorld() {
  const world = ownerWorld();
  const s3 = new FakeS3(bucket);
  const uploads = new S3Uploads(s3, presignWith(signer), bucket, world.log);
  const deps: PublishDeps = { ...world.deps, uploads };
  return { ...world, s3, uploads, deps };
}

/** The publish route, called with a manifest. */
export function callPublish(
  world: { deps: PublishDeps },
  manifest: unknown,
): Promise<Answer> {
  return postPublish(
    ownerRequest("POST", PUBLISH_PATH, { body: { manifest } }),
    world.deps,
  );
}

/** The confirm route, called with the id and version that were published. */
export function callConfirm(
  world: { deps: PublishDeps },
  body: Record<string, unknown>,
): Promise<Answer> {
  return postConfirm(
    ownerRequest("POST", `${PUBLISH_PATH}/confirm`, { body }),
    world.deps,
  );
}

/**
 * What Claude's side does with an answer to a publish: it posts the file to the form
 * that the answer holds, with S3 (here, the fake) checking the form's policy.
 */
export function uploadTo(
  world: { s3: FakeS3 },
  answer: Answer,
  bytes: Buffer,
  at: Date = now,
): void {
  const { upload } = answer.body as { upload: FormToPost | null };
  if (upload === null) {
    throw new Error("the answer holds no form");
  }
  world.s3.postForm(upload, bytes, at);
}

/** A request for an owner route, as the gate hands it over after its checks. */
export function ownerRequest(
  method: string,
  path: string,
  options: {
    query?: Record<string, string>;
    body?: Record<string, unknown>;
  } = {},
): Request {
  return {
    method,
    path,
    headers: { "x-forwarded-for": "203.0.113.7" },
    cookies: [],
    query: options.query ?? {},
    ...(options.body === undefined ? {} : { body: options.body }),
  };
}

/** Puts a topic live at the topics revision there is now, as a publish that met no other write does. */
export async function putTopic(
  store: OwnerStore,
  topic: Topic,
  at: string,
): Promise<PutTopicResult> {
  return store.putLiveTopic(topic, at, await store.topicsRevision());
}

/** Makes every call to the table fail, as a table that is down would. */
export function breakTable(fake: FakeDynamo): void {
  fake.failWith = new Error("connect ECONNREFUSED");
}
