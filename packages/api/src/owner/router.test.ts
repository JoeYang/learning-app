import {
  confirmAnswerSchema,
  feedSchema,
  ownerItemsSchema,
  publishAnswerSchema,
  resultsPageSchema,
  retireAnswerSchema,
  setFeedAnswerSchema,
  speechAnswerSchema,
} from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { now, uploadTo } from "../testing/owner-world";
import { ownerSite, sendToSite } from "../testing/owner-site";
import { answerEvent, sampleEntry, sampleManifest } from "../testing/sample";
import { isOwnerPath } from "./router";

type Site = ReturnType<typeof ownerSite>;

const page = Buffer.from("<!doctype html><title>An item</title>");

const manifest = sampleManifest({ id: "a-1", version: 1 });

// The signer reads the clock to date a form: the tests set it to the server's time.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
});

afterEach(() => {
  vi.useRealTimers();
});

const owner = (
  site: Site,
  method: string,
  path: string,
  options: Parameters<typeof sendToSite>[3] = {},
) => sendToSite(site, method, path, options);

describe("the owner routes, end to end through the gate", () => {
  it("answers each route, from a request with the right token", async () => {
    const s = ownerSite();
    await s.study.putEvent(
      answerEvent({ received: "2026-12-04T09:30:00.123Z" }),
    );

    const results = await owner(s, "GET", "/api/owner/results");
    expect(results.status).toBe(200);
    expect(resultsPageSchema.parse(results.body).events).toHaveLength(1);

    const feed0 = await owner(s, "GET", "/api/owner/feed");
    expect(feedSchema.parse(feed0.body).version).toBe(0);

    const published = await owner(s, "POST", "/api/owner/publish", {
      body: { manifest },
    });
    expect(published.status).toBe(200);
    const form = publishAnswerSchema.parse(published.body);
    expect(form.upload?.fields.key).toBe("items/a-1/1/index.html");
    uploadTo(s, { status: 200, body: published.body }, page);

    const confirmed = await owner(s, "POST", "/api/owner/publish/confirm", {
      body: { id: "a-1", version: 1 },
    });
    expect(confirmAnswerSchema.parse(confirmed.body)).toMatchObject({
      id: "a-1",
      version: 1,
    });

    const items = await owner(s, "GET", "/api/owner/items");
    expect(ownerItemsSchema.parse(items.body).items.map((i) => i.id)).toEqual([
      "a-1",
    ]);

    const set = await owner(s, "POST", "/api/owner/feed", {
      body: { version: 0, entries: [sampleEntry("a-1", 1)] },
    });
    expect(setFeedAnswerSchema.parse(set.body)).toEqual({ version: 1 });

    const speech = await owner(s, "POST", "/api/owner/speech", {
      body: { text: "Ciao.", voice: "Bianca" },
    });
    expect(speechAnswerSchema.parse(speech.body).format).toBe("mp3");

    const retired = await owner(s, "POST", "/api/owner/retire", {
      body: { id: "a-1" },
    });
    expect(retireAnswerSchema.parse(retired.body)).toEqual({
      id: "a-1",
      retired: true,
    });
    expect(await s.study.listItems()).toEqual([]);
    expect((await s.study.readFeed()).entries).toEqual([]);
  });

  it("answers with the headers of every answer: JSON, not cached, not sniffed", async () => {
    const s = ownerSite();
    const out = await owner(s, "GET", "/api/owner/feed");
    expect(out.headers).toEqual({
      "content-type": "application/json",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
  });

  it("does not touch the phone's routes: they need no token", async () => {
    const s = ownerSite();
    for (const path of ["/api/feed", "/api/items"]) {
      const out = await owner(s, "GET", path, { token: null });
      expect(out.status).toBe(200);
    }
    expect(Object.keys(s.tries.used())).toEqual([]);
  });

  it("sends every address under /api/owner/ to the owner routes, and only those", () => {
    expect(isOwnerPath("/api/owner/feed")).toBe(true);
    expect(isOwnerPath("/api/owner/")).toBe(true);
    for (const path of [
      "/api/owner",
      "/api/ownerx",
      "/api/feed",
      "/API/OWNER/feed",
      "api/owner/feed",
      "",
    ]) {
      expect(isOwnerPath(path)).toBe(false);
    }
  });
});
