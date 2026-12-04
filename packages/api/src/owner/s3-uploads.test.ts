import { S3Client } from "@aws-sdk/client-s3";
import { MANIFEST_MAX_BYTES } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeS3 } from "../testing/fake-s3";
import { sampleManifest } from "../testing/sample";
import { UploadError } from "./ports";
import { S3Uploads, presignWith, type ObjectsClient } from "./s3-uploads";

const bucket = "learning-app-123456789012";

const now = new Date("2026-12-12T06:30:00.000Z");

// A client with keys made up for these tests: it only signs, and sends nothing anywhere.
const secret = "fake-secret-access-key-for-tests-only";

const signer = new S3Client({
  region: "ap-southeast-2",
  credentials: {
    accessKeyId: "AKIAFAKEKEYFORTESTS0",
    secretAccessKey: secret,
    sessionToken: "fake-session-token-for-tests",
  },
});

function setup() {
  const s3 = new FakeS3(bucket);
  const log = vi.fn();
  const uploads = new S3Uploads(s3, presignWith(signer), bucket, log);
  return { s3, log, uploads };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("S3Uploads: the manifest", () => {
  it("is a client the real S3 client can stand in for", () => {
    const real: ObjectsClient = new S3Client({ region: "ap-southeast-2" });
    expect(typeof real.send).toBe("function");
  });

  it("writes the manifest as JSON at items/<id>/<version>/manifest.json, and reads back the same text", async () => {
    const { s3, uploads } = setup();
    const manifest = sampleManifest({ id: "a-1", version: 2 });
    await uploads.writeManifest(manifest);
    const stored = s3.objects.get("items/a-1/2/manifest.json");
    expect(stored?.contentType).toBe("application/json");
    expect(JSON.parse(stored?.body.toString("utf8") ?? "")).toEqual(manifest);
    expect(await uploads.readManifest("a-1", 2)).toBe(JSON.stringify(manifest));
  });

  it("writes only that key, and writes the same key again for the same version", async () => {
    const { s3, uploads } = setup();
    await uploads.writeManifest(sampleManifest({ id: "a-1", version: 2 }));
    await uploads.writeManifest(
      sampleManifest({ id: "a-1", version: 2, title: "Again" }),
    );
    expect([...s3.objects.keys()]).toEqual(["items/a-1/2/manifest.json"]);
    expect(await uploads.readManifest("a-1", 2)).toContain("Again");
  });

  it("keeps each version in a folder of its own", async () => {
    const { s3, uploads } = setup();
    await uploads.writeManifest(sampleManifest({ id: "a-1", version: 1 }));
    await uploads.writeManifest(sampleManifest({ id: "a-1", version: 2 }));
    expect([...s3.objects.keys()].sort()).toEqual([
      "items/a-1/1/manifest.json",
      "items/a-1/2/manifest.json",
    ]);
  });

  it.each([403, 404] as const)(
    "reads a manifest that is not there as missing, when S3 answers %i",
    async (status) => {
      const { s3, uploads } = setup();
      s3.missingIs = status;
      expect(await uploads.readManifest("a-1", 2)).toBeUndefined();
    },
  );

  it("logs a 403 that it read as missing, naming the key and nothing of the account", async () => {
    const { s3, uploads, log } = setup();
    await uploads.readManifest("a-1", 2);
    expect(log).toHaveBeenCalledOnce();
    const message = String(log.mock.calls[0]?.[0]);
    expect(message).toContain("items/a-1/2/manifest.json");
    expect(message).not.toContain(bucket);
    s3.missingIs = 404;
    log.mockClear();
    await uploads.readManifest("a-1", 2);
    expect(log).not.toHaveBeenCalled();
  });

  it("reads a manifest of exactly the cap, and refuses one a byte over without reading it", async () => {
    const { s3, uploads } = setup();
    s3.objects.set("items/a-1/2/manifest.json", {
      body: Buffer.alloc(MANIFEST_MAX_BYTES, "x"),
      contentType: "application/json",
    });
    expect(await uploads.readManifest("a-1", 2)).toHaveLength(
      MANIFEST_MAX_BYTES,
    );
    s3.objects.set("items/a-1/2/manifest.json", {
      body: Buffer.alloc(MANIFEST_MAX_BYTES + 1, "x"),
      contentType: "application/json",
    });
    await expect(uploads.readManifest("a-1", 2)).rejects.toBeInstanceOf(
      UploadError,
    );
  });

  it("refuses to write a manifest that is over the cap", async () => {
    const { s3, uploads } = setup();
    const huge = {
      ...sampleManifest({ id: "a-1", version: 2 }),
      title: "x".repeat(MANIFEST_MAX_BYTES),
    };
    await expect(uploads.writeManifest(huge)).rejects.toBeInstanceOf(
      UploadError,
    );
    expect(s3.objects.size).toBe(0);
  });
});
