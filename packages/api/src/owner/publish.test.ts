import {
  ITEM_MAX_BYTES,
  MANIFEST_MAX_BYTES,
  manifestSchema,
  publishAnswerSchema,
} from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bucket,
  callPublish,
  now,
  ownerRequest,
  publishWorld,
  uploadTo,
} from "../testing/owner-world";
import { sampleListen, sampleManifest, sampleQuiz } from "../testing/sample";
import { UploadError } from "./ports";
import { PUBLISH_BODY_MAX, PUBLISH_PATH, postPublish } from "./publish";

const page = Buffer.from("<!doctype html><title>An item</title>");

/** A manifest as an object without one of its keys. */
const without = (manifest: object, key: string) =>
  Object.fromEntries(Object.entries(manifest).filter(([name]) => name !== key));

// The signer reads the clock to date the form: the tests set it to the server's time.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/owner/publish", () => {
  it("writes manifest.json and answers a form for exactly the entry file, which S3 takes", async () => {
    const w = publishWorld();
    const manifest = sampleManifest({ id: "a-1", version: 1 });
    const answer = await callPublish(w, manifest);
    expect(answer.status).toBe(200);
    const body = publishAnswerSchema.parse(answer.body);
    expect(body.upload?.fields.key).toBe("items/a-1/1/index.html");
    expect(new URL(body.upload?.url ?? "").hostname).toBe(
      `${bucket}.s3.ap-southeast-2.amazonaws.com`,
    );
    expect(body.expiresAt).toBe("2026-12-12T06:40:00.000Z");
    expect(
      JSON.parse(
        w.s3.objects.get("items/a-1/1/manifest.json")?.body.toString("utf8") ??
          "",
      ),
    ).toEqual(manifest);
    uploadTo(w, answer, page);
    expect(w.s3.objects.get("items/a-1/1/index.html")?.body).toEqual(page);
  });

  it("changes nothing that is live: the phone's index and the owner's list are as they were", async () => {
    const w = publishWorld();
    await w.store.putLiveItem(
      sampleManifest({ id: "a-1", version: 1 }),
      "2026-12-01T00:00:00.000Z",
    );
    await callPublish(w, sampleManifest({ id: "a-1", version: 2 }));
    await callPublish(w, sampleManifest({ id: "b-1", version: 1 }));
    expect(await w.study.listItems()).toEqual([
      {
        manifest: sampleManifest({ id: "a-1", version: 1 }),
        publishedAt: "2026-12-01T00:00:00.000Z",
      },
    ]);
    expect((await w.store.listAllItems()).map((i) => i.manifest.id)).toEqual([
      "a-1",
    ]);
    expect(w.fake.sent.filter((n) => n === "PutItemCommand")).toHaveLength(1);
  });

  it("gives a quiz no form, and writes its manifest", async () => {
    const w = publishWorld();
    const answer = await callPublish(w, sampleQuiz({ id: "q-1", version: 1 }));
    expect(answer.status).toBe(200);
    const body = publishAnswerSchema.parse(answer.body);
    expect(body.upload).toBeNull();
    expect(body.expiresAt).toBe("2026-12-12T06:40:00.000Z");
    expect([...w.s3.objects.keys()]).toEqual(["items/q-1/1/manifest.json"]);
  });

  it("fixes the type of the file by the kind of the item: html, or audio", async () => {
    const w = publishWorld();
    const listen = await callPublish(
      w,
      sampleListen({ id: "l-1", version: 1 }),
    );
    expect(publishAnswerSchema.parse(listen.body).upload?.fields).toMatchObject(
      {
        key: "items/l-1/1/talk.mp3",
        "Content-Type": "audio/mpeg",
      },
    );
    const html = await callPublish(
      w,
      sampleManifest({
        id: "h-1",
        version: 1,
        kind: "html",
        entry: "page.html",
      }),
    );
    expect(publishAnswerSchema.parse(html.body).upload?.fields).toMatchObject({
      key: "items/h-1/1/page.html",
      "Content-Type": "text/html; charset=utf-8",
    });
  });

  it("starts a new version in a folder of its own, and keeps the old version's files", async () => {
    const w = publishWorld();
    const first = await callPublish(
      w,
      sampleManifest({ id: "a-1", version: 1 }),
    );
    uploadTo(w, first, page);
    await w.store.putLiveItem(
      sampleManifest({ id: "a-1", version: 1 }),
      "2026-12-01T00:00:00.000Z",
    );
    const second = await callPublish(
      w,
      sampleManifest({ id: "a-1", version: 2 }),
    );
    uploadTo(w, second, page);
    expect([...w.s3.objects.keys()].sort()).toEqual([
      "items/a-1/1/index.html",
      "items/a-1/1/manifest.json",
      "items/a-1/2/index.html",
      "items/a-1/2/manifest.json",
    ]);
  });

  it("lets the same version be published again before it is confirmed, and starts over", async () => {
    const w = publishWorld();
    await callPublish(
      w,
      sampleManifest({ id: "a-1", version: 1, title: "First try" }),
    );
    const again = await callPublish(
      w,
      sampleManifest({ id: "a-1", version: 1, title: "Second try" }),
    );
    expect(again.status).toBe(200);
    expect(
      w.s3.objects.get("items/a-1/1/manifest.json")?.body.toString("utf8"),
    ).toContain("Second try");
  });

  it("takes a version above a retired one, which the confirm then makes live again", async () => {
    const w = publishWorld();
    await w.store.putLiveItem(
      sampleManifest({ id: "a-1", version: 1 }),
      "2026-12-01T00:00:00.000Z",
    );
    await w.store.retireItem("a-1", "2026-12-02T00:00:00.000Z");
    expect(
      (await callPublish(w, sampleManifest({ id: "a-1", version: 2 }))).status,
    ).toBe(200);
  });

  it.each([
    ["the same version", 3],
    ["a lower version", 2],
  ])(
    "refuses %s as the live one with a 409 that says it, and writes nothing to S3",
    async (_name, version) => {
      const w = publishWorld();
      await w.store.putLiveItem(
        sampleManifest({ id: "a-1", version: 3 }),
        "2026-12-01T00:00:00.000Z",
      );
      const answer = await callPublish(
        w,
        sampleManifest({ id: "a-1", version }),
      );
      expect(answer.status).toBe(409);
      expect(answer.body).toMatchObject({ version: 3 });
      expect(String(answer.body.error)).toContain("live");
      expect(w.s3.objects.size).toBe(0);
      expect(w.s3.sent).toEqual([]);
    },
  );

  it("refuses the version of a retired item too, and says that it is retired", async () => {
    const w = publishWorld();
    await w.store.putLiveItem(
      sampleManifest({ id: "a-1", version: 3 }),
      "2026-12-01T00:00:00.000Z",
    );
    await w.store.retireItem("a-1", "2026-12-02T00:00:00.000Z");
    const answer = await callPublish(
      w,
      sampleManifest({ id: "a-1", version: 3 }),
    );
    expect(answer.status).toBe(409);
    expect(String(answer.body.error)).toContain("retired");
    expect(w.s3.objects.size).toBe(0);
  });
});

describe("POST /api/owner/publish: what it refuses", () => {
  it.each([
    ["no manifest", undefined, "manifest"],
    ["a manifest that is not an object", "text", "manifest"],
    [
      "an entry in a folder",
      { ...sampleManifest({ id: "a-1" }), entry: "a/b.html" },
      "manifest.entry",
    ],
    [
      "an entry that is a URL",
      { ...sampleManifest({ id: "a-1" }), entry: "https://x.example/a.html" },
      "manifest.entry",
    ],
    [
      "a version of 0",
      { ...sampleManifest({ id: "a-1" }), version: 0 },
      "manifest.version",
    ],
    [
      "a fractional version",
      { ...sampleManifest({ id: "a-1" }), version: 1.5 },
      "manifest.version",
    ],
    [
      "an id that is not a slug",
      { ...sampleManifest({ id: "a-1" }), id: "../a" },
      "manifest.id",
    ],
    [
      "a kind that does not exist",
      { ...sampleManifest({ id: "a-1" }), kind: "video" },
      "manifest.kind",
    ],
    [
      "a quiz with no questions",
      { ...sampleQuiz(), questions: [] },
      "manifest.questions",
    ],
    [
      "a quiz with an entry",
      { ...sampleQuiz(), entry: "index.html" },
      "manifest",
    ],
    [
      "a deck with no entry",
      without(sampleManifest({ id: "a-1" }), "entry"),
      "manifest",
    ],
    [
      "a key that is not allowed",
      { ...sampleManifest({ id: "a-1" }), secret: "x" },
      "manifest",
    ],
  ])(
    "refuses %s with a 400 that says where, and writes nothing",
    async (_name, manifest, where) => {
      const w = publishWorld();
      const answer = await callPublish(w, manifest);
      expect(answer.status).toBe(400);
      expect(JSON.stringify(answer.body)).toContain(where);
      expect(w.s3.sent).toEqual([]);
      expect(w.fake.rows.size).toBe(0);
    },
  );

  it("refuses an extra key beside the manifest", async () => {
    const w = publishWorld();
    const answer = await postPublish(
      ownerRequest("POST", PUBLISH_PATH, {
        body: { manifest: sampleManifest({ id: "a-1" }), force: true },
      }),
      w.deps,
    );
    expect(answer.status).toBe(400);
    expect(w.s3.sent).toEqual([]);
  });

  it("has a body cap that leaves room for a manifest of the largest size and its envelope, and no more than that", () => {
    expect(PUBLISH_BODY_MAX).toBeGreaterThan(MANIFEST_MAX_BYTES);
    expect(PUBLISH_BODY_MAX).toBeLessThan(MANIFEST_MAX_BYTES + 4096);
    expect(ITEM_MAX_BYTES).toBeGreaterThan(PUBLISH_BODY_MAX);
  });

  it("is a 503 that changes nothing, when S3 is down; and the old version is still live", async () => {
    const w = publishWorld();
    await w.store.putLiveItem(
      sampleManifest({ id: "a-1", version: 1 }),
      "2026-12-01T00:00:00.000Z",
    );
    w.s3.down = true;
    const answer = await callPublish(
      w,
      sampleManifest({ id: "a-1", version: 2 }),
    );
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain(bucket);
    expect(w.log).toHaveBeenCalledOnce();
    expect((await w.study.listItems()).map((i) => i.manifest.version)).toEqual([
      1,
    ]);
  });

  it("is a 503 that writes nothing to S3, when the table is down", async () => {
    const w = publishWorld();
    w.fake.failWith = new Error("connect ECONNREFUSED");
    const answer = await callPublish(
      w,
      sampleManifest({ id: "a-1", version: 1 }),
    );
    expect(answer.status).toBe(503);
    expect(w.s3.sent).toEqual([]);
  });

  it("is a 503 when the form cannot be signed: only manifest.json is written, and nothing is live", async () => {
    const w = publishWorld();
    const deps = {
      ...w.deps,
      uploads: {
        writeManifest: (m: Parameters<typeof w.uploads.writeManifest>[0]) =>
          w.uploads.writeManifest(m),
        readManifest: (id: string, version: number) =>
          w.uploads.readManifest(id, version),
        headEntry: (file: Parameters<typeof w.uploads.headEntry>[0]) =>
          w.uploads.headEntry(file),
        presignEntry: () =>
          Promise.reject(new UploadError("S3 did not answer: Error")),
      },
    };
    const answer = await postPublish(
      ownerRequest("POST", PUBLISH_PATH, {
        body: { manifest: sampleManifest({ id: "a-1", version: 1 }) },
      }),
      deps,
    );
    expect(answer.status).toBe(503);
    expect([...w.s3.objects.keys()]).toEqual(["items/a-1/1/manifest.json"]);
    expect(await w.study.listItems()).toEqual([]);
  });

  it("leaves a fault of its own to be a plain 500 up the line", async () => {
    const w = publishWorld();
    w.deps.store.readItem = () => Promise.reject(new RangeError("bug"));
    await expect(
      callPublish(w, sampleManifest({ id: "a-1", version: 1 })),
    ).rejects.toThrow(RangeError);
  });

  it("never puts the form's fields in the log", async () => {
    const w = publishWorld();
    w.s3.down = true;
    await callPublish(w, sampleManifest({ id: "a-1", version: 1 }));
    expect(JSON.stringify(w.log.mock.calls)).not.toContain("X-Amz-Signature");
  });

  it("is checked against the schema once more: what it wrote is a manifest", async () => {
    const w = publishWorld();
    await callPublish(w, sampleManifest({ id: "a-1", version: 1 }));
    const text =
      w.s3.objects.get("items/a-1/1/manifest.json")?.body.toString("utf8") ??
      "";
    expect(manifestSchema.safeParse(JSON.parse(text)).success).toBe(true);
  });
});
