import {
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
