import { describe, expect, it } from "vitest";
import { publishItem } from "./publish";
import { minutesPast9 } from "./testing/events";
import { failureOf } from "./testing/harness";
import { deckManifest, quizManifest } from "./testing/items";
import { useWorld } from "./testing/world";

const world = useWorld();

const DECK_HTML = "<!doctype html><title>deck</title><p>slides</p>";

describe("publishItem: a quiz", () => {
  it("is posted and confirmed, with no upload, and then it is live", async () => {
    const { fake, repo } = world;
    await repo.addItem(quizManifest());
    const text = await publishItem(world.deps(), "content/java-observer-1");
    expect(text).toContain("Published java-observer-1 version 1");
    expect(text).toContain("A quiz has no file to upload.");
    expect(fake.requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      "POST /api/owner/publish",
      "POST /api/owner/publish/confirm",
    ]);
    expect(fake.uploads.received).toEqual([]);
    expect(fake.store.items.get("java-observer-1")?.manifest.version).toBe(1);
    expect(fake.store.items.get("java-observer-1")?.retiredAt).toBeNull();
  });

  it("replaces the live version when its version is higher", async () => {
    const { fake, repo } = world;
    fake.store.items.set("java-observer-1", {
      manifest: quizManifest({ version: 1 }),
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
    await repo.addItem(quizManifest({ version: 2 }));
    await publishItem(world.deps(), "content/java-observer-1");
    expect(fake.store.items.get("java-observer-1")?.manifest.version).toBe(2);
  });

  it("posts the manifest as it is in the folder", async () => {
    await world.repo.addItem(quizManifest());
    await publishItem(world.deps(), "content/java-observer-1");
    expect(JSON.parse(world.fake.requests[0]?.body ?? "")).toEqual({
      manifest: quizManifest(),
    });
  });
});

describe("publishItem: a deck", () => {
  it("is posted, uploaded with the form, and confirmed, in that order", async () => {
    const { fake, repo } = world;
    await repo.addItem(deckManifest(), { "deck.html": DECK_HTML });
    const text = await publishItem(world.deps(), "content/java-observer-deck");
    expect(text).toContain(
      `Uploaded deck.html (${String(DECK_HTML.length)} bytes).`,
    );
    expect(fake.requests.map((r) => r.path)).toEqual([
      "/api/owner/publish",
      "/api/owner/publish/confirm",
    ]);
    expect(fake.uploads.received).toHaveLength(1);
    expect(fake.uploads.received[0]?.file?.bytes.toString()).toBe(DECK_HTML);
    expect(fake.store.items.get("java-observer-deck")?.manifest.version).toBe(
      1,
    );
  });

  it("carries no cookie, no token and nothing of the login in the upload", async () => {
    const { fake, repo } = world;
    await repo.addItem(deckManifest(), { "deck.html": DECK_HTML });
    await publishItem(world.deps(), "content/java-observer-deck");
    const upload = fake.uploads.received[0];
    expect(upload?.headers.cookie).toBeUndefined();
    expect(upload?.headers["x-owner-token"]).toBeUndefined();
    const everything = JSON.stringify([upload?.headers, upload?.fields]);
    expect(everything).not.toContain(fake.token);
    for (const value of Object.values(fake.cookies)) {
      expect(everything).not.toContain(value);
    }
  });
});

describe("publishItem: a version that is not above the live one", () => {
  it("is refused with the live version, and nothing is uploaded", async () => {
    const { fake, repo } = world;
    fake.store.items.set("java-observer-deck", {
      manifest: deckManifest({ version: 3 }),
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
    await repo.addItem(deckManifest({ version: 3 }), {
      "deck.html": DECK_HTML,
    });
    const error = await failureOf(
      publishItem(world.deps(), "content/java-observer-deck"),
    );
    expect(error.kind).toBe("conflict");
    expect(error.message).toContain("not above 3");
    expect(error.message).toContain("Nothing that is live was changed.");
    expect(fake.uploads.received).toEqual([]);
    expect(fake.store.items.get("java-observer-deck")?.manifest.version).toBe(
      3,
    );
  });
});
