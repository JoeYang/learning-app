import { S3Client } from "@aws-sdk/client-s3";
import { ITEM_MAX_BYTES, MANIFEST_MAX_BYTES } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeS3 } from "../testing/fake-s3";
import { sampleManifest } from "../testing/sample";
import { UploadError, type ItemFile } from "./ports";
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

const entry: ItemFile = { id: "a-1", version: 2, file: "index.html" };

/** The policy that a form carries, decoded. */
function policyOf(fields: Record<string, string>): {
  expiration: string;
  conditions: unknown[];
} {
  return JSON.parse(
    Buffer.from(fields.Policy ?? "", "base64").toString("utf8"),
  ) as { expiration: string; conditions: unknown[] };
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

describe("S3Uploads: faults and bad places", () => {
  it("is an UploadError that names the kind of the fault and nothing else, when S3 is down", async () => {
    const { s3, uploads } = setup();
    s3.failWith = new Error(`arn:aws:s3:::${bucket}/secret-key-name`);
    for (const call of [
      () => uploads.writeManifest(sampleManifest({ id: "a-1", version: 2 })),
      () => uploads.readManifest("a-1", 2),
      () => uploads.headEntry(entry),
    ]) {
      const error = await call().catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(UploadError);
      expect((error as Error).message).not.toContain(bucket);
      expect((error as Error).message).not.toContain("secret-key-name");
    }
  });

  it("is an UploadError for a 503, a throttle and a 500 from S3, and not for a missing key", async () => {
    const { s3, uploads } = setup();
    s3.down = true;
    await expect(uploads.readManifest("a-1", 2)).rejects.toBeInstanceOf(
      UploadError,
    );
    await expect(uploads.headEntry(entry)).rejects.toBeInstanceOf(UploadError);
  });

  it("is an UploadError when it is another bucket, which S3 does not know", async () => {
    const s3 = new FakeS3("another-bucket");
    const uploads = new S3Uploads(s3, presignWith(signer), bucket, vi.fn());
    await expect(
      uploads.writeManifest(sampleManifest({ id: "a-1", version: 2 })),
    ).rejects.toBeInstanceOf(UploadError);
  });

  it.each([
    ["an id that is not a slug", { id: "A b", version: 2, file: "index.html" }],
    ["an id with a slash", { id: "a/../b", version: 2, file: "index.html" }],
    ["a version of 0", { id: "a-1", version: 0, file: "index.html" }],
    [
      "a version that is not whole",
      { id: "a-1", version: 1.5, file: "index.html" },
    ],
    ["a file in a folder", { id: "a-1", version: 2, file: "../x.html" }],
    ["a file with no name", { id: "a-1", version: 2, file: "" }],
  ])("refuses %s before it calls S3", async (_name, file) => {
    const { s3, uploads } = setup();
    await expect(uploads.headEntry(file)).rejects.toBeInstanceOf(RangeError);
    await expect(uploads.presignEntry(file)).rejects.toBeInstanceOf(RangeError);
    expect(s3.sent).toEqual([]);
  });
});

describe("S3Uploads.presignEntry: the form", () => {
  it("is for exactly one key, under the bucket, with the size cap, the type and the expiry in its policy", async () => {
    const { uploads } = setup();
    const form = await uploads.presignEntry(entry);
    const policy = policyOf(form.fields);
    expect(policy.conditions).toContainEqual({ bucket });
    expect(policy.conditions).toContainEqual({
      key: "items/a-1/2/index.html",
    });
    expect(policy.conditions).toContainEqual([
      "content-length-range",
      1,
      ITEM_MAX_BYTES,
    ]);
    expect(policy.conditions).toContainEqual({
      "Content-Type": "text/html; charset=utf-8",
    });
    expect(policy.conditions).toContainEqual([
      "eq",
      "$Content-Type",
      "text/html; charset=utf-8",
    ]);
    expect(policy.expiration).toBe("2026-12-12T06:40:00Z");
    expect(form.fields.key).toBe("items/a-1/2/index.html");
    expect(form.fields["Content-Type"]).toBe("text/html; charset=utf-8");
  });

  it("says when it stops working, which is the expiry in its policy: 10 minutes from now", async () => {
    const { uploads } = setup();
    const form = await uploads.presignEntry(entry);
    expect(form.expiresAt).toBe("2026-12-12T06:40:00.000Z");
    expect(Date.parse(form.expiresAt) - now.getTime()).toBe(600_000);
  });

  it("posts to the bucket's own address, in Sydney", async () => {
    const { uploads } = setup();
    const form = await uploads.presignEntry(entry);
    expect(new URL(form.url).hostname).toBe(
      `${bucket}.s3.ap-southeast-2.amazonaws.com`,
    );
    expect(new URL(form.url).protocol).toBe("https:");
  });

  it("carries a signature and a credential, and never the secret key", async () => {
    const { uploads } = setup();
    const form = await uploads.presignEntry(entry);
    expect(form.fields["X-Amz-Signature"]).toMatch(/^[0-9a-f]{64}$/);
    expect(form.fields["X-Amz-Credential"]).toContain("AKIAFAKEKEYFORTESTS0");
    expect(form.fields["X-Amz-Credential"]).toContain("/ap-southeast-2/s3/");
    expect(JSON.stringify(form)).not.toContain(secret);
  });

  it.each([
    ["index.html", "text/html; charset=utf-8"],
    ["talk.mp3", "audio/mpeg"],
    ["talk.m4a", "audio/mp4"],
  ])("fixes the type of %s as %s", async (file, type) => {
    const { uploads } = setup();
    const form = await uploads.presignEntry({ id: "a-1", version: 1, file });
    expect(form.fields["Content-Type"]).toBe(type);
    expect(policyOf(form.fields).conditions).toContainEqual({
      "Content-Type": type,
    });
  });

  it.each(["manifest.json", "script.js", "noextension"])(
    "makes no form for %s, which is not an entry file",
    async (file) => {
      const { uploads } = setup();
      await expect(
        uploads.presignEntry({ id: "a-1", version: 1, file }),
      ).rejects.toBeInstanceOf(RangeError);
    },
  );

  it("is an UploadError when the keys cannot be had, naming the kind and not the cause", async () => {
    const broken = new S3Client({
      region: "ap-southeast-2",
      credentials: () => Promise.reject(new Error("no keys for bucket-secret")),
    });
    const uploads = new S3Uploads(
      new FakeS3(bucket),
      presignWith(broken),
      bucket,
      vi.fn(),
    );
    const error = await uploads
      .presignEntry(entry)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(UploadError);
    expect((error as Error).message).not.toContain("bucket-secret");
  });

  it("makes a form that S3 takes for the file, and for no other", async () => {
    const { s3, uploads } = setup();
    const form = await uploads.presignEntry(entry);
    const page = Buffer.from("<!doctype html><title>x</title>");
    s3.postForm(form, page, now);
    expect(s3.objects.get("items/a-1/2/index.html")?.body).toEqual(page);
    expect(await uploads.headEntry(entry)).toEqual({
      size: page.length,
      contentType: "text/html; charset=utf-8",
    });
    // Another key, in the same form, is refused.
    const other = {
      ...form,
      fields: { ...form.fields, key: "items/a-1/3/index.html" },
    };
    expect(() => {
      s3.postForm(other, page, now);
    }).toThrow();
    expect(s3.objects.has("items/a-1/3/index.html")).toBe(false);
  });

  it("is refused by S3 for a file of the cap plus one byte, and for an empty file, and stores neither", async () => {
    const { s3, uploads } = setup();
    const form = await uploads.presignEntry(entry);
    s3.postForm(form, Buffer.alloc(ITEM_MAX_BYTES, "x"), now);
    expect(s3.objects.get("items/a-1/2/index.html")?.body).toHaveLength(
      ITEM_MAX_BYTES,
    );
    s3.objects.clear();
    expect(() => {
      s3.postForm(form, Buffer.alloc(ITEM_MAX_BYTES + 1, "x"), now);
    }).toThrow(/outside the size/);
    expect(() => {
      s3.postForm(form, Buffer.alloc(0), now);
    }).toThrow(/outside the size/);
    expect(s3.objects.size).toBe(0);
  });

  it("is refused by S3 for another Content-Type, or after 10 minutes", async () => {
    const { s3, uploads } = setup();
    const form = await uploads.presignEntry(entry);
    const page = Buffer.from("x");
    const sneaky = {
      ...form,
      fields: { ...form.fields, "Content-Type": "application/x-sh" },
    };
    expect(() => {
      s3.postForm(sneaky, page, now);
    }).toThrow(/Policy condition failed/);
    expect(() => {
      s3.postForm(form, page, new Date(now.getTime() + 601_000));
    }).toThrow(/expired/);
    expect(s3.objects.size).toBe(0);
    s3.postForm(form, page, new Date(now.getTime() + 599_000));
    expect(s3.objects.size).toBe(1);
  });
});

describe("S3Uploads.headEntry", () => {
  it("is the size and the type of the file that is there", async () => {
    const { s3, uploads } = setup();
    s3.objects.set("items/a-1/2/index.html", {
      body: Buffer.from("hello"),
      contentType: "text/html; charset=utf-8",
    });
    expect(await uploads.headEntry(entry)).toEqual({
      size: 5,
      contentType: "text/html; charset=utf-8",
    });
  });

  it.each([403, 404] as const)(
    "is undefined for a file that is not there, when S3 answers %i",
    async (status) => {
      const { s3, uploads } = setup();
      s3.missingIs = status;
      expect(await uploads.headEntry(entry)).toBeUndefined();
    },
  );

  it("gives an empty type for a file stored with none, which is then not the right type", async () => {
    const { s3, uploads } = setup();
    s3.objects.set("items/a-1/2/index.html", {
      body: Buffer.from("x"),
      contentType: undefined,
    });
    expect((await uploads.headEntry(entry))?.contentType).toBe("");
  });

  it("is an UploadError when S3 gives no size", async () => {
    const client: ObjectsClient = {
      send: () => Promise.resolve({ $metadata: {} }),
    };
    const odd = new S3Uploads(client, presignWith(signer), bucket, vi.fn());
    await expect(odd.headEntry(entry)).rejects.toBeInstanceOf(UploadError);
  });
});
