import { createHash } from "node:crypto";
import {
  MANIFEST_MAX_BYTES,
  TOPIC_MAX_BYTES,
  confirmAnswerSchema,
  feedSchema,
  ownerItemsSchema,
  publishAnswerSchema,
  resultsPageSchema,
  retireAnswerSchema,
  setFeedAnswerSchema,
  publishTopicAnswerSchema,
  resetTopicAnswerSchema,
  speechAnswerSchema,
  topicsIndexSchema,
} from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { now, putTopic, uploadTo } from "../testing/owner-world";
import {
  ownerSite,
  ownerToken,
  sendToSite,
  siteEvent,
} from "../testing/owner-site";
import {
  answerEvent,
  sampleEntry,
  sampleManifest,
  sampleQuiz,
  sampleTopic,
} from "../testing/sample";
import { respond } from "../respond";
import { OWNER_RESET_TOPIC_PATH, RESET_TOPIC_PATH } from "../reset";
import { PUBLISH_BODY_MAX } from "./publish";
import { isOwnerPath } from "./router";
import {
  PUBLISH_TOPIC_BODY_MAX,
  PUBLISH_TOPIC_PATH,
  RETIRE_TOPIC_PATH,
} from "./topics";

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

  it("publishes a topic, which the phone's list then shows, and retires it", async () => {
    const s = ownerSite();
    await s.store.putLiveItem(sampleManifest(), "2026-12-04T08:00:00.000Z");
    await s.store.putLiveItem(sampleQuiz(), "2026-12-04T08:00:00.000Z");
    const topic = sampleTopic();
    const out = await owner(s, "POST", PUBLISH_TOPIC_PATH, { body: { topic } });
    expect(publishTopicAnswerSchema.parse(out.body)).toMatchObject({
      id: topic.id,
      version: 1,
    });
    const list = await owner(s, "GET", "/api/topics", { token: null });
    expect(topicsIndexSchema.parse(list.body).topics[0]?.topic).toEqual(topic);
    const owners = await owner(s, "GET", "/api/owner/topics");
    expect(owners.body).toEqual(list.body);
    const noToken = await owner(s, "GET", "/api/owner/topics", { token: null });
    expect(noToken.status).toBe(401);

    const retired = await owner(s, "POST", RETIRE_TOPIC_PATH, {
      body: { id: topic.id },
    });
    expect(retireAnswerSchema.parse(retired.body)).toEqual({
      id: topic.id,
      retired: true,
    });
    const after = await owner(s, "GET", "/api/topics", { token: null });
    expect(after.body).toEqual({ topics: [] });
  });

  it("resets a topic at the owner's address with the token, and at the phone's without one, by the same rules", async () => {
    const s = ownerSite();
    await s.store.putLiveItem(sampleManifest(), "2026-12-04T08:00:00.000Z");
    await s.store.putLiveItem(sampleQuiz(), "2026-12-04T08:00:00.000Z");
    await putTopic(s.store, sampleTopic(), "2026-12-04T08:00:00.000Z");
    const items = sampleTopic().phases.flatMap((phase) => phase.items);
    const owners = await owner(s, "POST", OWNER_RESET_TOPIC_PATH, {
      body: { id: "java-patterns" },
    });
    expect(resetTopicAnswerSchema.parse(owners.body).items).toEqual(items);
    const phones = await owner(s, "POST", RESET_TOPIC_PATH, {
      body: { id: "java-patterns" },
      token: null,
    });
    expect(resetTopicAnswerSchema.parse(phones.body).items).toEqual(items);
    const unknown = await owner(s, "POST", OWNER_RESET_TOPIC_PATH, {
      body: { id: "no-such-topic" },
    });
    expect(unknown.status).toBe(404);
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
    for (const path of ["/api/items", "/api/topics", "/api/progress"]) {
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
      "/api/items",
      "/API/OWNER/feed",
      "api/owner/feed",
      "",
    ]) {
      expect(isOwnerPath(path)).toBe(false);
    }
  });
});

describe("the owner token, on a route that reads and on a route that writes", () => {
  const routes: [string, string, Record<string, unknown> | undefined][] = [
    ["GET", "/api/owner/items", undefined],
    ["POST", "/api/owner/retire", { id: "a-1" }],
  ];

  it.each(routes)(
    "%s %s: a missing token is a 401, counted, with nothing changed",
    async (method, path, body) => {
      const s = ownerSite();
      await s.store.putLiveItem(manifest, "2026-12-01T00:00:00.000Z");
      const before = structuredClone([...s.fake.rows]);
      const out = await owner(s, method, path, {
        token: null,
        ...(body === undefined ? {} : { body }),
      });
      expect(out.status).toBe(401);
      expect(Object.values(s.tries.used())).toEqual([1, 1]);
      expect([...s.fake.rows]).toEqual(before);
    },
  );

  it.each(routes)(
    "%s %s: a wrong token is a 401 that says nothing of the right one",
    async (method, path, body) => {
      const s = ownerSite();
      const out = await owner(s, method, path, {
        token: "zzz-distinct-guess",
        ...(body === undefined ? {} : { body }),
      });
      expect(out.status).toBe(401);
      expect(JSON.stringify(out.body)).not.toContain(ownerToken);
      expect(JSON.stringify(out.body)).not.toContain("zzz-distinct-guess");
    },
  );

  it.each(routes)(
    "%s %s: a token that is the stored hash is wrong",
    async (method, path, body) => {
      const s = ownerSite();
      const hash = createHash("sha256").update(ownerToken).digest("hex");
      const out = await owner(s, method, path, {
        token: hash,
        ...(body === undefined ? {} : { body }),
      });
      expect(out.status).toBe(401);
    },
  );

  it.each(routes)(
    "%s %s: 30 wrong tokens at once count exactly 5, and the rest are a 429",
    async (method, path, body) => {
      const s = ownerSite();
      const outs = await Promise.all(
        Array.from({ length: 30 }, () =>
          owner(s, method, path, {
            token: "wrong",
            ...(body === undefined ? {} : { body }),
          }),
        ),
      );
      expect(outs.filter((o) => o.status === 401)).toHaveLength(5);
      expect(outs.filter((o) => o.status === 429)).toHaveLength(25);
      expect(outs.map((o) => o.status)).not.toContain(403);
      // The right token is never locked out.
      const right = await owner(
        s,
        method,
        path,
        body === undefined ? {} : { body },
      );
      expect([200, 404]).toContain(right.status);
    },
  );

  it.each(routes)(
    "%s %s: no owner token stored is a 503, and nothing is counted",
    async (method, path, body) => {
      const s = ownerSite({ ownerTokenHash: null });
      const out = await owner(
        s,
        method,
        path,
        body === undefined ? {} : { body },
      );
      expect(out.status).toBe(503);
      expect(s.tries.calls).toEqual([]);
    },
  );

  it.each(routes)(
    "%s %s: a store of counts that is down is a 503 for a wrong token, and no obstacle for the right one",
    async (method, path, body) => {
      const s = ownerSite();
      s.tries.down = true;
      expect(
        (
          await owner(s, method, path, {
            token: "wrong",
            ...(body === undefined ? {} : { body }),
          })
        ).status,
      ).toBe(503);
      expect([200, 404]).toContain(
        (await owner(s, method, path, body === undefined ? {} : { body }))
          .status,
      );
    },
  );

  it("checks the token before it looks at the address: an address that does not exist is a 401 without it, a 404 with it", async () => {
    const s = ownerSite();
    expect(
      (await owner(s, "GET", "/api/owner/nope", { token: null })).status,
    ).toBe(401);
    expect((await owner(s, "GET", "/api/owner/nope")).status).toBe(404);
    expect((await owner(s, "GET", "/api/owner/")).status).toBe(404);
    expect((await owner(s, "GET", "/api/owner/feed/")).status).toBe(404);
    expect((await owner(s, "GET", "/api/owner/FEED")).status).toBe(404);
  });

  it("checks the token before the method: a wrong method is a 401 without the token, a 405 with it", async () => {
    const s = ownerSite();
    expect(
      (await owner(s, "DELETE", "/api/owner/feed", { token: null })).status,
    ).toBe(401);
    expect((await owner(s, "DELETE", "/api/owner/feed")).status).toBe(405);
  });
});

describe("the methods of the owner routes", () => {
  it.each([
    ["POST", "/api/owner/results", "GET"],
    ["POST", "/api/owner/items", "GET"],
    ["GET", "/api/owner/publish", "POST"],
    ["GET", "/api/owner/publish/confirm", "POST"],
    ["GET", "/api/owner/retire", "POST"],
    ["GET", "/api/owner/speech", "POST"],
    ["DELETE", "/api/owner/feed", "GET or POST"],
    ["PUT", "/api/owner/feed", "GET or POST"],
  ])(
    "answers a %s to %s with a 405 that names what it takes",
    async (method, path, takes) => {
      const s = ownerSite();
      const out = await owner(
        s,
        method,
        path,
        method === "POST" ? { body: {} } : {},
      );
      expect(out.status).toBe(405);
      expect(out.body).toEqual({ error: `this address takes ${takes} only` });
    },
  );

  it.each(["HEAD", "OPTIONS", "PATCH", "TRACE", ""])(
    "answers the method %j to an owner address with a 405, and never a 403",
    async (method) => {
      const s = ownerSite();
      const out = await owner(s, method, "/api/owner/items");
      expect(out.status).toBe(405);
    },
  );

  it("reads a method in any case as the same method", async () => {
    const s = ownerSite();
    expect((await owner(s, "get", "/api/owner/items")).status).toBe(200);
  });
});

describe("the owner token, on the topic routes", () => {
  const routes: [string, string, Record<string, unknown> | undefined][] = [
    ["GET", "/api/owner/topics", undefined],
    ["POST", PUBLISH_TOPIC_PATH, { topic: sampleTopic({ version: 2 }) }],
    ["POST", RETIRE_TOPIC_PATH, { id: "java-patterns" }],
    ["POST", OWNER_RESET_TOPIC_PATH, { id: "java-patterns" }],
  ];

  /** A site with the sample topic live, and the items it lists. */
  async function withTopic(): Promise<Site> {
    const s = ownerSite();
    const at = "2026-12-01T00:00:00.000Z";
    await s.store.putLiveItem(sampleManifest(), at);
    await s.store.putLiveItem(sampleQuiz(), at);
    await putTopic(s.store, sampleTopic(), at);
    return s;
  }

  it.each(routes)(
    "%s %s: a missing or a wrong token is a 401, counted, and the topic and its items are as they were",
    async (method, path, body) => {
      const s = await withTopic();
      const before = structuredClone([...s.fake.rows]);
      for (const token of [null, "zzz-distinct-guess"]) {
        const out = await owner(s, method, path, {
          token,
          ...(body === undefined ? {} : { body }),
        });
        expect(out.status).toBe(401);
        expect(JSON.stringify(out.body)).not.toContain(ownerToken);
      }
      expect(Object.values(s.tries.used())).toEqual([2, 2]);
      expect([...s.fake.rows]).toEqual(before);
    },
  );

  it.each(routes)(
    "%s %s: the right token is taken",
    async (method, path, body) => {
      const s = await withTopic();
      const out = await owner(
        s,
        method,
        path,
        body === undefined ? {} : { body },
      );
      expect(out.status).toBe(200);
    },
  );
});

describe("the rules of the gate for a POST, on each owner route that takes one", () => {
  const posts: [string, Record<string, unknown>][] = [
    ["/api/owner/feed", { version: 0, entries: [] }],
    ["/api/owner/publish", { manifest }],
    ["/api/owner/publish/confirm", { id: "a-1", version: 1 }],
    ["/api/owner/retire", { id: "a-1" }],
    ["/api/owner/speech", { text: "Ciao" }],
    [PUBLISH_TOPIC_PATH, { topic: sampleTopic() }],
    [RETIRE_TOPIC_PATH, { id: "java-patterns" }],
    [OWNER_RESET_TOPIC_PATH, { id: "java-patterns" }],
  ];

  it.each(posts)(
    "%s: a content type that is text is a 415, and nothing is called",
    async (path, body) => {
      const s = ownerSite();
      s.fake.sent.length = 0;
      const out = await owner(s, "POST", path, {
        body,
        headers: { "content-type": "text/plain" },
      });
      expect(out.status).toBe(415);
      expect(s.fake.sent).toEqual([]);
      expect(s.polly.calls).toEqual([]);
    },
  );

  it.each(posts)("%s: another origin is a 400", async (path, body) => {
    const s = ownerSite();
    const out = await owner(s, "POST", path, {
      body,
      headers: { origin: "https://evil.example" },
    });
    expect(out.status).toBe(400);
    expect(JSON.stringify(out.body)).toContain("origin");
  });

  it.each(posts)(
    "%s: a body hash that does not match is a 400",
    async (path, body) => {
      const s = ownerSite();
      const out = await owner(s, "POST", path, {
        body,
        headers: { "x-amz-content-sha256": "0".repeat(64) },
      });
      expect(out.status).toBe(400);
      expect(JSON.stringify(out.body)).toContain("x-amz-content-sha256");
    },
  );

  it.each(posts)(
    "%s: a body hash that matches is taken",
    async (path, body) => {
      const s = ownerSite();
      // The items that the sample topic lists, so that its publish is not refused for them.
      await s.store.putLiveItem(sampleManifest(), "2026-12-04T08:00:00.000Z");
      await s.store.putLiveItem(sampleQuiz(), "2026-12-04T08:00:00.000Z");
      const text = JSON.stringify(body);
      const out = await owner(s, "POST", path, {
        text,
        headers: {
          "x-amz-content-sha256": createHash("sha256")
            .update(text)
            .digest("hex"),
        },
      });
      expect(out.status).not.toBe(400);
    },
  );

  const bigger = ["/api/owner/publish", PUBLISH_TOPIC_PATH];
  it.each(posts.filter(([path]) => !bigger.includes(path)))(
    "%s: a body over 64 KiB is a 400, with no token needed to be told",
    async (path) => {
      const s = ownerSite();
      const text = JSON.stringify({ note: "x".repeat(70_000) });
      for (const token of [undefined, null] as const) {
        const out = await owner(s, "POST", path, {
          text,
          ...(token === null ? { token } : {}),
        });
        expect(out).toMatchObject({
          status: 400,
          body: { error: "the request is too large" },
        });
      }
    },
  );

  it("/api/owner/publish: takes a body over 64 KiB, up to the manifest cap and its envelope, and refuses one byte more", async () => {
    const s = ownerSite();
    const fill = (size: number) =>
      `{"a":"${"x".repeat(size - '{"a":""}'.length)}"}`;
    const ok = await owner(s, "POST", "/api/owner/publish", {
      text: fill(PUBLISH_BODY_MAX),
    });
    expect(ok.status).toBe(400);
    expect(ok.body.error).not.toBe("the request is too large");
    const over = await owner(s, "POST", "/api/owner/publish", {
      text: fill(PUBLISH_BODY_MAX + 1),
    });
    expect(over.body).toEqual({ error: "the request is too large" });
    expect(PUBLISH_BODY_MAX).toBeGreaterThan(MANIFEST_MAX_BYTES);
  });

  it("/api/owner/topics/publish: takes a body over 64 KiB, up to the topic cap and its envelope, and refuses one byte more", async () => {
    const s = ownerSite();
    const fill = (size: number) =>
      `{"a":"${"x".repeat(size - '{"a":""}'.length)}"}`;
    const ok = await owner(s, "POST", PUBLISH_TOPIC_PATH, {
      text: fill(PUBLISH_TOPIC_BODY_MAX),
    });
    expect(ok.status).toBe(400);
    expect(ok.body.error).not.toBe("the request is too large");
    const over = await owner(s, "POST", PUBLISH_TOPIC_PATH, {
      text: fill(PUBLISH_TOPIC_BODY_MAX + 1),
    });
    expect(over.body).toEqual({ error: "the request is too large" });
    expect(PUBLISH_TOPIC_BODY_MAX).toBeGreaterThan(TOPIC_MAX_BYTES);
    expect(PUBLISH_TOPIC_BODY_MAX).toBeLessThanOrEqual(PUBLISH_BODY_MAX);
  });

  it.each(posts)(
    "%s: the rules come before the token, as they do for the login: a bad POST with no token is not a 401",
    async (path, body) => {
      const s = ownerSite();
      const out = await owner(s, "POST", path, {
        body,
        token: null,
        headers: { "content-type": "text/plain" },
      });
      expect(out.status).toBe(415);
      expect(s.tries.calls).toEqual([]);
    },
  );
});

describe("a fault inside an owner route", () => {
  it("is a plain 500 that shows nothing of it, and is logged", async () => {
    const s = ownerSite();
    s.store.listAllItems = () =>
      Promise.reject(new RangeError("secret detail"));
    const out = await respond(siteEvent("GET", "/api/owner/items"), s.deps);
    expect(out.statusCode).toBe(500);
    expect(out.body).not.toContain("secret");
    expect(s.log).toHaveBeenCalledWith(
      "the request failed",
      expect.any(RangeError),
    );
  });
});
