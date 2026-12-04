import { readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { publishItem } from "./publish";
import { minutesPast9 } from "./testing/events";
import type { Reaction } from "./testing/fake-http";
import { failureOf } from "./testing/harness";
import { deckManifest } from "./testing/items";
import { useWorld } from "./testing/world";

const world = useWorld();

const FOLDER = "content/java-observer-deck";
const NOTHING = "Nothing that is live was changed.";

/** Version 1 is live; version 2 is in the folder, ready to publish. */
beforeEach(async () => {
  world.fake.store.items.set("java-observer-deck", {
    manifest: deckManifest({ version: 1 }),
    publishedAt: minutesPast9(0),
    retiredAt: null,
  });
  await world.repo.addItem(deckManifest({ version: 2 }), {
    "deck.html": "<p>version 2</p>",
  });
});

const liveVersion = (): number | undefined =>
  world.fake.store.items.get("java-observer-deck")?.manifest.version;

const confirms = (): number =>
  world.fake.requestsTo("/api/owner/publish/confirm").length;

describe("a fault before the confirm leaves version 1 live", () => {
  const apiFaults: [string, Reaction, string][] = [
    ["the connection is cut", "reset", "unavailable"],
    [
      "the site answers 503",
      { status: 503, body: { error: "down" } },
      "unavailable",
    ],
    [
      "the site answers 429",
      { status: 429, body: { error: "slow" } },
      "rate-limited",
    ],
    [
      "the token is refused",
      { status: 401, body: { error: "no" } },
      "bad-token",
    ],
    ["the answer is broken JSON", "malformed", "unexpected"],
    ["the site shows the login page", "html", "not-signed-in"],
  ];

  it.each(apiFaults)(
    "when the publish call fails: %s",
    async (_name, reaction, kind) => {
      world.fake.fail("/api/owner/publish", reaction);
      const error = await failureOf(publishItem(world.deps(), FOLDER));
      expect(error.kind).toBe(kind);
      expect(error.message).toContain(NOTHING);
      expect(world.fake.uploads.received).toEqual([]);
      expect(confirms()).toBe(0);
      expect(liveVersion()).toBe(1);
    },
  );

  it("when the site is down from the start", async () => {
    await world.fake.stop();
    const error = await failureOf(publishItem(world.deps(), FOLDER));
    expect(error.kind).toBe("unavailable");
    expect(world.fake.uploads.received).toEqual([]);
    expect(liveVersion()).toBe(1);
  });

  it("when S3 refuses the upload, and no confirm is sent", async () => {
    world.fake.uploads.fault = { status: 403, xmlError: "AccessDenied" };
    const error = await failureOf(publishItem(world.deps(), FOLDER));
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain("AccessDenied");
    expect(error.message).toContain(NOTHING);
    expect(confirms()).toBe(0);
    expect(liveVersion()).toBe(1);
  });

  it.each(["reset", "hang"] as const)(
    "when the upload fails: %s",
    async (reaction) => {
      world.fake.uploads.fault = reaction;
      const error = await failureOf(
        publishItem(world.deps({ uploadTimeoutMs: 150 }), FOLDER),
      );
      expect(error.kind).toBe("unavailable");
      expect(error.message).toContain(NOTHING);
      expect(confirms()).toBe(0);
      expect(liveVersion()).toBe(1);
    },
  );

  it("when the upload form is down", async () => {
    await world.fake.uploads.stop();
    const error = await failureOf(publishItem(world.deps(), FOLDER));
    expect(error.kind).toBe("unavailable");
    expect(confirms()).toBe(0);
    expect(liveVersion()).toBe(1);
  });

  it("when the API hands out an upload address that is not https", async () => {
    world.fake.routes.unshift((request) =>
      request.path === "/api/owner/publish"
        ? {
            status: 200,
            body: {
              upload: {
                url: "http://bucket.example.com/upload",
                fields: { key: "k" },
              },
              expiresAt: minutesPast9(10),
            },
          }
        : undefined,
    );
    const error = await failureOf(publishItem(world.deps(), FOLDER));
    expect(error.kind).toBe("unexpected");
    expect(error.message).toContain("https");
    expect(confirms()).toBe(0);
    expect(liveVersion()).toBe(1);
  });

  it("when the entry file is a link that leaves the folder", async () => {
    await writeFile(join(world.repo.root, "secret.html"), "secret");
    const folder = join(world.repo.paths.contentDir, "java-observer-deck");
    await rm(join(folder, "deck.html"));
    await symlink(
      join(world.repo.root, "secret.html"),
      join(folder, "deck.html"),
    );
    const error = await failureOf(publishItem(world.deps(), FOLDER));
    expect(error.kind).toBe("rejected");
    expect(world.fake.uploads.received).toEqual([]);
    expect(confirms()).toBe(0);
    expect(liveVersion()).toBe(1);
  });

  it("when the entry file went missing after the check", async () => {
    await rm(
      join(world.repo.paths.contentDir, "java-observer-deck", "deck.html"),
    );
    const error = await failureOf(publishItem(world.deps(), FOLDER));
    expect(error.kind).toBe("not-found");
    expect(error.message).toContain(NOTHING);
    expect(confirms()).toBe(0);
    expect(liveVersion()).toBe(1);
  });

  it.each([
    ["is not JSON", "{broken"],
    ["is not a manifest", '{"id": 3}'],
    ["is empty", ""],
  ])("when manifest.json %s: no request is made", async (_name, text) => {
    await writeFile(
      join(world.repo.paths.contentDir, "java-observer-deck", "manifest.json"),
      text,
    );
    const error = await failureOf(publishItem(world.deps(), FOLDER));
    expect(error.kind).toBe("local-file");
    expect(world.fake.requests).toEqual([]);
    expect(liveVersion()).toBe(1);
  });
});

describe("a manifest that is not a plain file leaves version 1 live", () => {
  const manifestFile = (): string =>
    join(world.repo.paths.contentDir, "java-observer-deck", "manifest.json");

  it("when manifest.json is a link, even to a file in the folder", async () => {
    const real = join(
      world.repo.paths.contentDir,
      "java-observer-deck",
      "real.json",
    );
    await writeFile(real, await readFile(manifestFile()));
    await rm(manifestFile());
    await symlink(real, manifestFile());
    const error = await failureOf(publishItem(world.deps(), FOLDER));
    expect(error.kind).toBe("local-file");
    expect(error.message).toContain("link");
    expect(world.fake.requests).toEqual([]);
    expect(liveVersion()).toBe(1);
  });

  it("when manifest.json is a link to a device that never ends", async () => {
    await rm(manifestFile());
    await symlink("/dev/zero", manifestFile());
    const error = await failureOf(publishItem(world.deps(), FOLDER));
    expect(error.kind).toBe("local-file");
    expect(world.fake.requests).toEqual([]);
  });

  it("when manifest.json is missing", async () => {
    await rm(manifestFile());
    const error = await failureOf(publishItem(world.deps(), FOLDER));
    expect(error.kind).toBe("local-file");
    expect(error.message).toContain("missing");
    expect(world.fake.requests).toEqual([]);
  });
});

describe("a fault of the confirm", () => {
  it("says that nothing changed when the API refuses it", async () => {
    world.fake.fail("/api/owner/publish/confirm", {
      status: 409,
      body: { error: "the file is missing" },
    });
    const error = await failureOf(publishItem(world.deps(), FOLDER));
    expect(error.kind).toBe("conflict");
    expect(error.message).toContain(NOTHING);
    expect(liveVersion()).toBe(1);
  });

  it.each([
    ["the connection is cut", "reset"],
    ["the answer is broken JSON", "malformed"],
    ["the site answers 503", { status: 503, body: { error: "down" } }],
  ] as [string, Reaction][])(
    "says that it is not known which version is live when %s",
    async (_name, reaction) => {
      world.fake.fail("/api/owner/publish/confirm", reaction);
      const error = await failureOf(publishItem(world.deps(), FOLDER));
      expect(error.message).toContain("not known");
      expect(error.message).toContain("list_items");
      expect(error.message).not.toContain(NOTHING);
    },
  );
});

describe("no secret in any message", () => {
  it("not the token, a cookie or a field of the upload form", async () => {
    const messages: string[] = [];
    world.fake.uploads.fault = { status: 403, xmlError: "AccessDenied" };
    messages.push((await failureOf(publishItem(world.deps(), FOLDER))).message);
    world.fake.uploads.fault = undefined;
    world.fake.fail("/api/owner/publish/confirm", "reset");
    messages.push((await failureOf(publishItem(world.deps(), FOLDER))).message);
    world.fake.heal();
    world.fake.fail("/api/owner/publish", {
      status: 400,
      body: { error: `refused ${world.fake.token}` },
    });
    messages.push((await failureOf(publishItem(world.deps(), FOLDER))).message);
    const secrets = [
      world.fake.token,
      ...Object.values(world.fake.cookies),
      world.fake.uploads.url,
    ];
    for (const message of messages) {
      for (const secret of secrets) {
        expect(message).not.toContain(secret);
      }
    }
  });
});
