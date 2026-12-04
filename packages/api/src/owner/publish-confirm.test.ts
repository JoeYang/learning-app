import {
  ITEM_MAX_BYTES,
  MANIFEST_MAX_BYTES,
  confirmAnswerSchema,
  ownerItemsSchema,
  type Manifest,
} from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  callConfirm,
  callPublish,
  now,
  ownerRequest,
  publishWorld,
  uploadTo,
} from "../testing/owner-world";
import { sampleListen, sampleManifest, sampleQuiz } from "../testing/sample";
import { getOwnerItems } from "./items";

type World = ReturnType<typeof publishWorld>;

const page = Buffer.from("<!doctype html><title>An item</title>");
const old = "2026-12-01T00:00:00.000Z";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
});
afterEach(() => {
  vi.useRealTimers();
});

const v = (version: number, over: Record<string, unknown> = {}) =>
  sampleManifest({
    id: "a-1",
    version,
    title: `Version ${String(version)}`,
    ...over,
  });

/** Version 1 is live, as it was published earlier. */
async function withOldLive(): Promise<World> {
  const w = publishWorld();
  await w.store.putLiveItem(v(1), old);
  return w;
}

/** Publishes a manifest and posts the entry file to the form, as Claude's side does. */
async function publishAndUpload(w: World, manifest: Manifest, bytes = page) {
  const answer = await callPublish(w, manifest);
  expect(answer.status).toBe(200);
  if (manifest.kind !== "quiz") {
    uploadTo(w, answer, bytes);
  }
  return answer;
}

const ownerList = async (w: World) =>
  ownerItemsSchema.parse(
    (await getOwnerItems(ownerRequest("GET", "/api/owner/items"), w.deps)).body,
  ).items;

/** The old version is the one that is live: in the phone's index and in the owner's list. */
async function expectOldLive(w: World): Promise<void> {
  expect(await w.study.listItems()).toEqual([
    { manifest: v(1), publishedAt: old },
  ]);
  const [item, ...rest] = await ownerList(w);
  expect(rest).toEqual([]);
  expect(item).toMatchObject({
    id: "a-1",
    version: 1,
    title: "Version 1",
    publishedAt: old,
    retired: false,
  });
}

describe("POST /api/owner/publish/confirm: a publish that is finished", () => {
  it("makes the new version live once the file is uploaded: in the phone's index and in the owner's list", async () => {
    const w = await withOldLive();
    await publishAndUpload(w, v(2));
    const answer = await callConfirm(w, { id: "a-1", version: 2 });
    expect(answer.status).toBe(200);
    expect(confirmAnswerSchema.parse(answer.body)).toEqual({
      id: "a-1",
      version: 2,
      publishedAt: now.toISOString(),
    });
    expect(await w.study.listItems()).toEqual([
      { manifest: v(2), publishedAt: now.toISOString() },
    ]);
    expect((await ownerList(w))[0]).toMatchObject({
      version: 2,
      title: "Version 2",
      publishedAt: now.toISOString(),
    });
  });

  it("keeps the files of the old version where they are", async () => {
    const w = publishWorld();
    await publishAndUpload(w, v(1));
    await callConfirm(w, { id: "a-1", version: 1 });
    await publishAndUpload(w, v(2));
    await callConfirm(w, { id: "a-1", version: 2 });
    expect([...w.s3.objects.keys()].sort()).toEqual([
      "items/a-1/1/index.html",
      "items/a-1/1/manifest.json",
      "items/a-1/2/index.html",
      "items/a-1/2/manifest.json",
    ]);
  });

  it("makes a first version live, and a quiz with no file to upload", async () => {
    const w = publishWorld();
    await publishAndUpload(w, sampleQuiz({ id: "q-1", version: 1 }));
    expect((await callConfirm(w, { id: "q-1", version: 1 })).status).toBe(200);
    expect((await w.study.listItems()).map((i) => i.manifest.id)).toEqual([
      "q-1",
    ]);
  });

  it("makes a listen item live with its audio file", async () => {
    const w = publishWorld();
    await publishAndUpload(
      w,
      sampleListen({ id: "l-1", version: 1 }),
      Buffer.from("ID3"),
    );
    expect((await callConfirm(w, { id: "l-1", version: 1 })).status).toBe(200);
    expect(w.s3.objects.get("items/l-1/1/talk.mp3")?.contentType).toBe(
      "audio/mpeg",
    );
  });

  it("makes a retired item live again with a new version", async () => {
    const w = await withOldLive();
    await w.store.retireItem("a-1", "2026-12-02T00:00:00.000Z");
    expect(await w.study.listItems()).toEqual([]);
    await publishAndUpload(w, v(2));
    expect((await callConfirm(w, { id: "a-1", version: 2 })).status).toBe(200);
    expect((await w.study.listItems()).map((i) => i.manifest.version)).toEqual([
      2,
    ]);
    expect((await ownerList(w))[0]).toMatchObject({
      retired: false,
      retiredAt: null,
      version: 2,
    });
  });

  it("writes nothing to S3: a confirm only reads", async () => {
    const w = await withOldLive();
    await publishAndUpload(w, v(2));
    w.s3.sent.length = 0;
    await callConfirm(w, { id: "a-1", version: 2 });
    expect(w.s3.sent.sort()).toEqual(["GetObjectCommand", "HeadObjectCommand"]);
  });

  it("goes to the highest version when two confirms of different versions arrive at once", async () => {
    const w = await withOldLive();
    await publishAndUpload(w, v(2));
    await publishAndUpload(w, v(3));
    const answers = await Promise.all([
      callConfirm(w, { id: "a-1", version: 2 }),
      callConfirm(w, { id: "a-1", version: 3 }),
    ]);
    for (const answer of answers) {
      expect([200, 409]).toContain(answer.status);
    }
    expect(answers[1].status).toBe(200);
    expect((await w.study.listItems()).map((i) => i.manifest.version)).toEqual([
      3,
    ]);
  });

  it("lets exactly one of two confirms of the same version win", async () => {
    const w = await withOldLive();
    await publishAndUpload(w, v(2));
    const answers = await Promise.all([
      callConfirm(w, { id: "a-1", version: 2 }),
      callConfirm(w, { id: "a-1", version: 2 }),
    ]);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 409]);
    expect((await w.study.listItems()).map((i) => i.manifest.version)).toEqual([
      2,
    ]);
  });
});

describe("POST /api/owner/publish/confirm: an upload that is not good leaves the old version live", () => {
  /** Each case: how the publish went wrong, what a confirm says, and a word its answer holds. */
  const cases: [string, (w: World) => Promise<void>, number, string][] = [
    [
      "the entry never uploaded",
      async (w) => {
        await callPublish(w, v(2));
      },
      409,
      "was not uploaded",
    ],
    [
      "only manifest.json written, and S3 says 404 for the file",
      async (w) => {
        w.s3.missingIs = 404;
        await callPublish(w, v(2));
      },
      409,
      "was not uploaded",
    ],
    [
      "a confirm with no publish",
      () => Promise.resolve(),
      409,
      "was not published",
    ],
    [
      "the entry too big",
      async (w) => {
        await callPublish(w, v(2));
        w.s3.objects.set("items/a-1/2/index.html", {
          body: Buffer.alloc(ITEM_MAX_BYTES + 1, "x"),
          contentType: "text/html; charset=utf-8",
        });
      },
      409,
      "bytes",
    ],
    [
      "the entry empty",
      async (w) => {
        await callPublish(w, v(2));
        w.s3.objects.set("items/a-1/2/index.html", {
          body: Buffer.alloc(0),
          contentType: "text/html; charset=utf-8",
        });
      },
      409,
      "0 bytes",
    ],
    [
      "the entry of the wrong type",
      async (w) => {
        await callPublish(w, v(2));
        w.s3.objects.set("items/a-1/2/index.html", {
          body: page,
          contentType: "application/x-sh",
        });
      },
      409,
      "type",
    ],
    [
      "the entry with no type",
      async (w) => {
        await callPublish(w, v(2));
        w.s3.objects.set("items/a-1/2/index.html", {
          body: page,
          contentType: undefined,
        });
      },
      409,
      "type",
    ],
    [
      "an upload that came after the form expired",
      async (w) => {
        const answer = await callPublish(w, v(2));
        expect(() => {
          uploadTo(w, answer, page, new Date(now.getTime() + 11 * 60_000));
        }).toThrow(/expired/);
      },
      409,
      "was not uploaded",
    ],
    [
      "a manifest on S3 that is not JSON",
      async (w) => {
        await publishAndUpload(w, v(2));
        w.s3.objects.set("items/a-1/2/manifest.json", {
          body: Buffer.from("{oops"),
          contentType: "application/json",
        });
      },
      409,
      "not valid",
    ],
    [
      "a manifest on S3 that fails the schema",
      async (w) => {
        await publishAndUpload(w, v(2));
        w.s3.objects.set("items/a-1/2/manifest.json", {
          body: Buffer.from(JSON.stringify({ ...v(2), entry: "../x.html" })),
          contentType: "application/json",
        });
      },
      409,
      "entry",
    ],
    [
      "a manifest on S3 of another item",
      async (w) => {
        await publishAndUpload(w, v(2));
        w.s3.objects.set("items/a-1/2/manifest.json", {
          body: Buffer.from(
            JSON.stringify(sampleManifest({ id: "b-1", version: 2 })),
          ),
          contentType: "application/json",
        });
      },
      409,
      "not the one of",
    ],
    [
      "a manifest on S3 of another version",
      async (w) => {
        await publishAndUpload(w, v(2));
        w.s3.objects.set("items/a-1/2/manifest.json", {
          body: Buffer.from(JSON.stringify(v(5))),
          contentType: "application/json",
        });
      },
      409,
      "not the one of",
    ],
    [
      "a manifest on S3 that is over the cap",
      async (w) => {
        await publishAndUpload(w, v(2));
        w.s3.objects.set("items/a-1/2/manifest.json", {
          body: Buffer.alloc(MANIFEST_MAX_BYTES + 1, "x"),
          contentType: "application/json",
        });
      },
      503,
      "item files",
    ],
    [
      "S3 down at the confirm",
      async (w) => {
        await publishAndUpload(w, v(2));
        w.s3.down = true;
      },
      503,
      "item files",
    ],
    [
      "S3 failing to say what the file is",
      async (w) => {
        await publishAndUpload(w, v(2));
        w.s3.failing.add("HeadObjectCommand");
      },
      503,
      "item files",
    ],
    [
      "S3 failing to give the manifest",
      async (w) => {
        await publishAndUpload(w, v(2));
        w.s3.failing.add("GetObjectCommand");
      },
      503,
      "item files",
    ],
    [
      "the write of the index failing",
      async (w) => {
        await publishAndUpload(w, v(2));
        w.fake.failWith = new Error("connect ECONNREFUSED");
      },
      503,
      "study data",
    ],
    [
      "a newer version already live",
      async (w) => {
        await publishAndUpload(w, v(2));
        await w.store.putLiveItem(v(3), "2026-12-10T00:00:00.000Z");
      },
      409,
      "3",
    ],
  ];

  it.each(cases)("%s", async (name, setup, status, words) => {
    const w = await withOldLive();
    await setup(w);
    w.log.mockClear();
    const answer = await callConfirm(w, { id: "a-1", version: 2 });
    expect(answer.status).toBe(status);
    expect(JSON.stringify(answer.body)).toContain(words);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    w.fake.failWith = undefined;
    w.s3.down = false;
    w.s3.failing.clear();
    if (name === "a newer version already live") {
      expect(
        (await w.study.listItems()).map((i) => i.manifest.version),
      ).toEqual([3]);
    } else {
      await expectOldLive(w);
    }
  });

  it("says the second confirm of a version that is live is not above it, and keeps the first confirm's time", async () => {
    const w = await withOldLive();
    await publishAndUpload(w, v(2));
    await callConfirm(w, { id: "a-1", version: 2 });
    vi.setSystemTime(new Date(now.getTime() + 60_000));
    const again = await callConfirm(w, { id: "a-1", version: 2 });
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ version: 2 });
    expect(await w.study.listItems()).toEqual([
      { manifest: v(2), publishedAt: now.toISOString() },
    ]);
  });

  it("is a 503 that is logged once, with the fault, and names no bucket or key", async () => {
    const w = await withOldLive();
    await publishAndUpload(w, v(2));
    w.s3.down = true;
    w.log.mockClear();
    const answer = await callConfirm(w, { id: "a-1", version: 2 });
    expect(answer.status).toBe(503);
    expect(w.log).toHaveBeenCalledOnce();
    expect(JSON.stringify(answer.body)).not.toContain("items/");
  });

  it("does not look at the entry of a quiz, and a quiz is live without one", async () => {
    const w = publishWorld();
    await callPublish(w, sampleQuiz({ id: "q-1", version: 1 }));
    w.s3.sent.length = 0;
    expect((await callConfirm(w, { id: "q-1", version: 1 })).status).toBe(200);
    expect(w.s3.sent).toEqual(["GetObjectCommand"]);
  });
});

describe("POST /api/owner/publish/confirm: what it refuses before it asks anyone", () => {
  it.each([
    ["no body", {}, "id"],
    ["an id that is not a slug", { id: "A b", version: 2 }, "id"],
    ["an id that climbs out of its folder", { id: "../b-1", version: 2 }, "id"],
    ["a version of 0", { id: "a-1", version: 0 }, "version"],
    ["a version that is not whole", { id: "a-1", version: 1.5 }, "version"],
    ["a version that is text", { id: "a-1", version: "2" }, "version"],
    [
      "a key that is not allowed",
      { id: "a-1", version: 2, force: true },
      "force",
    ],
  ])(
    "refuses %s with a 400 that says where, and calls neither S3 nor the table",
    async (_name, body, where) => {
      const w = await withOldLive();
      w.s3.sent.length = 0;
      w.fake.sent.length = 0;
      const answer = await callConfirm(w, body);
      expect(answer.status).toBe(400);
      expect(JSON.stringify(answer.body)).toContain(
        where === "force" ? "send" : where,
      );
      expect(w.s3.sent).toEqual([]);
      expect(w.fake.sent).toEqual([]);
    },
  );
});
