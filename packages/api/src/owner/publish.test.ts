import { publishAnswerSchema } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bucket,
  callPublish,
  now,
  publishWorld,
  uploadTo,
} from "../testing/owner-world";
import { sampleListen, sampleManifest, sampleQuiz } from "../testing/sample";

const page = Buffer.from("<!doctype html><title>An item</title>");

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
