import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import { FakeS3, type FormToPost } from "./fake-s3";

const bucket = "learning-app-123";
const now = new Date("2026-12-12T06:30:00.000Z");

const put = (key: string, body: string, contentType?: string) =>
  new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: body,
    ...(contentType === undefined ? {} : { ContentType: contentType }),
  });
const get = (key: string) => new GetObjectCommand({ Bucket: bucket, Key: key });
const head = (key: string) =>
  new HeadObjectCommand({ Bucket: bucket, Key: key });

/** A form with a policy of the given conditions, as the presigner makes one. */
function formWith(
  conditions: unknown[],
  over: Record<string, string> = {},
  expiration = "2026-12-12T06:40:00Z",
): FormToPost {
  const policy = Buffer.from(
    JSON.stringify({ expiration, conditions }),
  ).toString("base64");
  return {
    url: `https://${bucket}.s3.ap-southeast-2.amazonaws.com/`,
    fields: {
      key: "items/a-1/1/index.html",
      "Content-Type": "text/html",
      Policy: policy,
      "X-Amz-Signature": "ab".repeat(32),
      ...over,
    },
  };
}
const usual = [
  { key: "items/a-1/1/index.html" },
  ["content-length-range", 1, 10],
  ["eq", "$Content-Type", "text/html"],
];

describe("FakeS3: the objects", () => {
  it("gives back what was put, with its size and type, and the text", async () => {
    const s3 = new FakeS3(bucket);
    await s3.send(put("items/a-1/1/index.html", "hello", "text/html"));
    const headed = await s3.send(head("items/a-1/1/index.html"));
    expect([headed.ContentLength, headed.ContentType]).toEqual([
      5,
      "text/html",
    ]);
    const got = await s3.send(get("items/a-1/1/index.html"));
    expect(await got.Body?.transformToString()).toBe("hello");
  });

  it("puts over an object with the same key", async () => {
    const s3 = new FakeS3(bucket);
    await s3.send(put("k", "one"));
    await s3.send(put("k", "three"));
    expect((await s3.send(head("k"))).ContentLength).toBe(5);
  });

  it("answers 403 for an object that is not there, as S3 does for a caller that may not list the bucket", async () => {
    const s3 = new FakeS3(bucket);
    const error = await s3.send(head("nope")).catch((e: unknown) => e);
    expect(error).toMatchObject({
      name: "Forbidden",
      $metadata: { httpStatusCode: 403 },
    });
    expect(await s3.send(get("nope")).catch((e: unknown) => e)).toMatchObject({
      name: "AccessDenied",
      $metadata: { httpStatusCode: 403 },
    });
  });

  it("answers 404 for it, as S3 does for a caller that may list", async () => {
    const s3 = new FakeS3(bucket);
    s3.missingIs = 404;
    expect(await s3.send(head("nope")).catch((e: unknown) => e)).toMatchObject({
      name: "NotFound",
      $metadata: { httpStatusCode: 404 },
    });
    expect(await s3.send(get("nope")).catch((e: unknown) => e)).toMatchObject({
      name: "NoSuchKey",
      $metadata: { httpStatusCode: 404 },
    });
  });

  it("fails only the commands it was told to, while the others work", async () => {
    const s3 = new FakeS3(bucket);
    await s3.send(put("k", "x"));
    s3.failing.add("HeadObjectCommand");
    expect(await s3.send(head("k")).catch((e: unknown) => e)).toMatchObject({
      name: "ServiceUnavailable",
    });
    expect((await s3.send(get("k"))).ContentLength).toBe(1);
    s3.failing.clear();
    expect((await s3.send(head("k"))).ContentLength).toBe(1);
  });

  it("answers to the one bucket it was given", async () => {
    const s3 = new FakeS3(bucket);
    const other = new PutObjectCommand({
      Bucket: "other",
      Key: "k",
      Body: "x",
    });
    expect(await s3.send(other).catch((e: unknown) => e)).toMatchObject({
      name: "NoSuchBucket",
    });
    expect(s3.objects.size).toBe(0);
  });

  it("fails every call while it is down, and with the fault it was given, and writes nothing", async () => {
    const s3 = new FakeS3(bucket);
    s3.down = true;
    expect(await s3.send(put("k", "x")).catch((e: unknown) => e)).toMatchObject(
      {
        name: "ServiceUnavailable",
        $metadata: { httpStatusCode: 503 },
      },
    );
    s3.down = false;
    s3.failWith = new Error("socket hang up");
    await expect(s3.send(get("k"))).rejects.toThrow("socket hang up");
    s3.failWith = undefined;
    expect(s3.objects.size).toBe(0);
    expect(s3.sent).toEqual(["PutObjectCommand", "GetObjectCommand"]);
  });
});

describe("FakeS3: posting a form", () => {
  it("stores the file under the form's key, with the form's type, when the policy holds", () => {
    const s3 = new FakeS3(bucket);
    s3.postForm(formWith(usual), Buffer.from("hello"), now);
    expect(s3.objects.get("items/a-1/1/index.html")).toEqual({
      body: Buffer.from("hello"),
      contentType: "text/html",
    });
  });

  it("refuses a file that is over the size range, or under it, and stores nothing", () => {
    const s3 = new FakeS3(bucket);
    expect(() => {
      s3.postForm(formWith(usual), Buffer.alloc(11), now);
    }).toThrow(/outside the size/);
    expect(() => {
      s3.postForm(formWith(usual), Buffer.alloc(0), now);
    }).toThrow(/outside the size/);
    s3.postForm(formWith(usual), Buffer.alloc(10), now);
    expect(s3.objects.size).toBe(1);
  });

  it("refuses a form after its expiry, and one an instant before it is taken", () => {
    const s3 = new FakeS3(bucket);
    expect(() => {
      s3.postForm(
        formWith(usual),
        Buffer.from("x"),
        new Date("2026-12-12T06:40:00Z"),
      );
    }).toThrow(/expired/);
    s3.postForm(
      formWith(usual),
      Buffer.from("x"),
      new Date("2026-12-12T06:39:59Z"),
    );
    expect(s3.objects.size).toBe(1);
  });

  it("refuses a field that is not what the policy says, whatever the field", () => {
    const s3 = new FakeS3(bucket);
    for (const over of [
      { key: "items/a-1/9/index.html" },
      { "Content-Type": "application/x-sh" },
    ]) {
      expect(() => {
        s3.postForm(formWith(usual, over), Buffer.from("x"), now);
      }).toThrow(/Policy condition failed/);
    }
    expect(s3.objects.size).toBe(0);
  });

  it("takes starts-with as a condition, and refuses a form with no signature or for another bucket", () => {
    const s3 = new FakeS3(bucket);
    const prefix = [["starts-with", "$key", "items/a-1/"]];
    s3.postForm(formWith(prefix), Buffer.from("x"), now);
    expect(() => {
      s3.postForm(
        formWith([["starts-with", "$key", "items/b-1/"]]),
        Buffer.from("x"),
        now,
      );
    }).toThrow(/Policy condition failed/);
    expect(() => {
      s3.postForm(
        formWith(usual, { "X-Amz-Signature": "" }),
        Buffer.from("x"),
        now,
      );
    }).toThrow(/no signature/);
    expect(() => {
      s3.postForm(
        { ...formWith(usual), url: "https://other.s3.amazonaws.com/" },
        Buffer.from("x"),
        now,
      );
    }).toThrow(/another bucket/);
  });
});
