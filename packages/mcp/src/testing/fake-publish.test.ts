import { createHash } from "node:crypto";
import {
  OWNER_TOKEN_HEADER,
  confirmAnswerSchema,
  publishAnswerSchema,
  retireAnswerSchema,
} from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { minutesPast9 } from "./events";
import { FakeApi } from "./fake-api";
import { deckManifest, quizManifest } from "./items";

let fake: FakeApi;
beforeEach(async () => {
  fake = await FakeApi.start({ uploads: true });
});
afterEach(async () => {
  await fake.close();
});

function post(path: string, body: unknown): Promise<Response> {
  const text = JSON.stringify(body);
  return fetch(`${fake.url}${path}`, {
    method: "POST",
    headers: {
      cookie: Object.entries(fake.cookies)
        .map(([name, value]) => `${name}=${value}`)
        .join("; "),
      [OWNER_TOKEN_HEADER]: fake.token,
      "content-type": "application/json",
      "x-amz-content-sha256": createHash("sha256").update(text).digest("hex"),
    },
    body: text,
  });
}

/** Posts the form that a publish gave, with these bytes as the file. */
async function upload(
  form: { url: string; fields: Record<string, string> },
  bytes: string,
  fileFirst = false,
): Promise<Response> {
  const data = new FormData();
  const file = new Blob([bytes], { type: "text/html" });
  if (fileFirst) {
    data.append("file", file, "deck.html");
  }
  for (const [name, value] of Object.entries(form.fields)) {
    data.append(name, value);
  }
  if (!fileFirst) {
    data.append("file", file, "deck.html");
  }
  return fetch(form.url, { method: "POST", body: data });
}

async function publishDeck(version = 1) {
  const answer = await post("/api/owner/publish", {
    manifest: deckManifest({ version }),
  });
  expect(answer.status).toBe(200);
  const body = publishAnswerSchema.parse(await answer.json());
  if (body.upload === null) {
    throw new Error("a deck has an upload form");
  }
  return body.upload;
}

describe("POST /api/owner/publish", () => {
  it("answers no form for a quiz", async () => {
    const answer = await post("/api/owner/publish", {
      manifest: quizManifest(),
    });
    expect(answer.status).toBe(200);
    expect(publishAnswerSchema.parse(await answer.json()).upload).toBeNull();
  });

  it("answers a form for exactly the entry file of a deck, good for 10 minutes", async () => {
    fake = await replace(() =>
      FakeApi.start({ uploads: true, now: () => new Date(minutesPast9(0)) }),
    );
    const answer = await post("/api/owner/publish", {
      manifest: deckManifest({ version: 2 }),
    });
    const body = publishAnswerSchema.parse(await answer.json());
    expect(body.upload?.url).toBe(fake.uploads.url);
    expect(body.upload?.fields.key).toBe(
      "items/java-observer-deck/2/deck.html",
    );
    expect(body.upload?.fields["Content-Type"]).toBe(
      "text/html; charset=utf-8",
    );
    expect(body.expiresAt).toBe(minutesPast9(10));
  });

  it("changes nothing that is live", async () => {
    await post("/api/owner/publish", { manifest: quizManifest() });
    expect(fake.store.items.size).toBe(0);
    expect(fake.store.pending.size).toBe(1);
  });

  it("answers 409 with the live version when the version is not above it", async () => {
    fake.store.items.set("java-observer-1", {
      manifest: quizManifest({ version: 3 }),
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
    const answer = await post("/api/owner/publish", {
      manifest: quizManifest({ version: 3 }),
    });
    expect(answer.status).toBe(409);
    expect(await answer.json()).toMatchObject({ version: 3 });
  });

  it("answers 400 to a manifest that is not valid", async () => {
    const answer = await post("/api/owner/publish", { manifest: { id: "x" } });
    expect(answer.status).toBe(400);
  });
});

describe("POST /api/owner/publish/confirm", () => {
  it("makes a quiz live with no upload", async () => {
    await post("/api/owner/publish", { manifest: quizManifest() });
    const answer = await post("/api/owner/publish/confirm", {
      id: "java-observer-1",
      version: 1,
    });
    expect(answer.status).toBe(200);
    expect(confirmAnswerSchema.parse(await answer.json()).version).toBe(1);
    expect(fake.store.items.get("java-observer-1")?.retiredAt).toBeNull();
    expect(fake.store.pending.size).toBe(0);
  });

  it("makes a deck live once its file is uploaded", async () => {
    const form = await publishDeck();
    await upload(form, "<html></html>");
    const answer = await post("/api/owner/publish/confirm", {
      id: "java-observer-deck",
      version: 1,
    });
    expect(answer.status).toBe(200);
    expect(fake.store.items.get("java-observer-deck")?.manifest.version).toBe(
      1,
    );
  });

  it("answers 409, and leaves the old version live, when the file was not uploaded", async () => {
    fake.store.items.set("java-observer-deck", {
      manifest: deckManifest({ version: 1 }),
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
    await publishDeck(2);
    const answer = await post("/api/owner/publish/confirm", {
      id: "java-observer-deck",
      version: 2,
    });
    expect(answer.status).toBe(409);
    expect(fake.store.items.get("java-observer-deck")?.manifest.version).toBe(
      1,
    );
  });

  it("answers 409 when nothing was published for that version, and 400 to a bad body", async () => {
    expect(
      (await post("/api/owner/publish/confirm", { id: "x", version: 1 }))
        .status,
    ).toBe(409);
    expect((await post("/api/owner/publish/confirm", { id: 1 })).status).toBe(
      400,
    );
  });

  it("answers 409 to a second confirm of the same version", async () => {
    await post("/api/owner/publish", { manifest: quizManifest() });
    const confirm = () =>
      post("/api/owner/publish/confirm", { id: "java-observer-1", version: 1 });
    expect((await confirm()).status).toBe(200);
    expect((await confirm()).status).toBe(409);
  });
});

describe("POST /api/owner/retire", () => {
  beforeEach(() => {
    fake.store.items.set("java-observer-1", {
      manifest: quizManifest(),
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
  });

  it("marks the item retired and keeps it, and answers the same twice", async () => {
    for (let i = 0; i < 2; i += 1) {
      const answer = await post("/api/owner/retire", { id: "java-observer-1" });
      expect(answer.status).toBe(200);
      expect(retireAnswerSchema.parse(await answer.json())).toEqual({
        id: "java-observer-1",
        retired: true,
      });
    }
    expect(fake.store.items.get("java-observer-1")?.retiredAt).not.toBeNull();
  });

  it("takes the item out of the feed, at the next version", async () => {
    fake.store.feed = {
      version: 2,
      entries: [{ item: "java-observer-1", rank: 1, why: "x", warmup: [] }],
    };
    await post("/api/owner/retire", { id: "java-observer-1" });
    expect(fake.store.feed).toEqual({ version: 3, entries: [] });
  });

  it("answers 404 for an item that is not there, and 400 for a bad body", async () => {
    expect((await post("/api/owner/retire", { id: "nope" })).status).toBe(404);
    expect((await post("/api/owner/retire", { id: 3 })).status).toBe(400);
  });
});

/** Stops the fake of this file's `beforeEach` and gives the one that `make` starts. */
async function replace(make: () => Promise<FakeApi>): Promise<FakeApi> {
  await fake.close();
  return make();
}
