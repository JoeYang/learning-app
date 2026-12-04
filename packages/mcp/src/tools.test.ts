import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFeed, runTool, setFeed } from "./tools";
import { minutesPast9 } from "./testing/events";
import { FakeApi } from "./testing/fake-api";
import { clientFor, failureOf } from "./testing/harness";
import { deckManifest, quizManifest } from "./testing/items";
import { StudyError } from "./types";

let fake: FakeApi;
beforeEach(async () => {
  fake = await FakeApi.start();
  for (const manifest of [quizManifest(), deckManifest()]) {
    fake.store.items.set(manifest.id, {
      manifest,
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
  }
});
afterEach(async () => {
  await fake.close();
});

const client = () => clientFor(fake);

const entries = [
  {
    item: "java-observer-1",
    rank: 1,
    why: "Start here.",
    warmup: [{ item: "java-observer-deck", q: "obs-3" }],
  },
  { item: "java-observer-deck", rank: 2, why: "Then the slides.", warmup: [] },
];

describe("runTool", () => {
  it("answers ok and the text of a task that works", async () => {
    expect(await runTool(() => Promise.resolve("done"))).toEqual({
      ok: true,
      text: "done",
    });
  });

  it("answers not ok and the message of a StudyError", async () => {
    expect(
      await runTool(() =>
        Promise.reject(new StudyError("not-found", "no item x")),
      ),
    ).toEqual({ ok: false, text: "no item x" });
  });

  it("says internal error for anything else, and logs the name and the frames but not the message", async () => {
    const log = vi.fn();
    const outcome = await runTool(
      () => Promise.reject(new TypeError("token abc-123456 is bad")),
      log,
    );
    expect(outcome).toEqual({
      ok: false,
      text: "internal error: this is a fault of the study server, not of the request. See its log (stderr).",
    });
    const logged = log.mock.calls.map((call) => String(call[0])).join("\n");
    expect(logged).toContain("TypeError");
    expect(logged).not.toContain("abc-123456");
  });

  it("copes with a thing that is not an error", async () => {
    const outcome = await runTool(
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      () => Promise.reject("boom"),
      vi.fn(),
    );
    expect(outcome.ok).toBe(false);
    expect(outcome.text).toContain("internal error");
  });
});

describe("getFeed", () => {
  it("says that the feed is empty before one is set, with the JSON to start from", async () => {
    const text = await getFeed(client());
    expect(text).toContain("version 0");
    expect(text).toContain("empty");
    expect(text).toContain("no phone has fetched it");
    expect(text).toContain('{"version":0,"entries":[]}');
  });

  it("lists each entry with its place, its reason and its warm-up", async () => {
    fake.store.feed = { version: 3, entries };
    fake.store.fetchedAt = minutesPast9(7);
    const text = await getFeed(client());
    expect(text).toContain("version 3");
    expect(text).toContain(`last fetched by the phone ${minutesPast9(7)}`);
    expect(text).toContain("1. java-observer-1: Start here.");
    expect(text).toContain("warm-up: java-observer-deck/obs-3");
    expect(text).toContain("2. java-observer-deck: Then the slides.");
  });

  it("ends with the JSON that set_feed takes, with the version that was read", async () => {
    fake.store.feed = { version: 3, entries };
    const text = await getFeed(client());
    const json = text.split("\n").at(-1) ?? "";
    expect(JSON.parse(json)).toEqual({ version: 3, entries });
  });

  it("passes on a fault of the site", async () => {
    fake.fail("/api/owner/feed", { status: 503, body: { error: "down" } });
    expect((await failureOf(getFeed(client()))).kind).toBe("unavailable");
  });
});

describe("setFeed", () => {
  it("sets the feed, and says the version and the number of entries", async () => {
    const text = await setFeed(client(), { version: 0, entries });
    expect(text).toContain("version 1");
    expect(text).toContain("2 entries");
    expect(fake.store.feed).toEqual({ version: 1, entries });
  });

  it("refuses an input that is not a feed before it calls the API, and lists each problem", async () => {
    const error = await failureOf(
      setFeed(client(), {
        version: -1,
        entries: [{ item: "A B", rank: 0, why: "", warmup: [] }],
      }),
    );
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain("version");
    expect(error.message).toContain("entries.0.item");
    expect(error.message.split("\n").length).toBeGreaterThan(2);
    expect(fake.requests).toEqual([]);
  });

  it.each([
    ["nothing", undefined],
    ["a string", "text"],
    ["an array", []],
    ["an extra key", { version: 0, entries: [], other: 1 }],
  ])("refuses %s before it calls the API", async (_name, input) => {
    const error = await failureOf(setFeed(client(), input));
    expect(error.kind).toBe("rejected");
    expect(fake.requests).toEqual([]);
  });

  it("refuses a feed with two entries of one rank, before it calls the API", async () => {
    const error = await failureOf(
      setFeed(client(), {
        version: 0,
        entries: [
          { item: "a-1", rank: 1, why: "x", warmup: [] },
          { item: "b-1", rank: 1, why: "y", warmup: [] },
        ],
      }),
    );
    expect(error.message).toContain("ranks must be unique");
    expect(fake.requests).toEqual([]);
  });

  it("says the current version, and to call get_feed again, on a 409", async () => {
    fake.store.feed = { version: 4, entries: [] };
    const error = await failureOf(setFeed(client(), { version: 2, entries }));
    expect(error.kind).toBe("conflict");
    expect(error.message).toContain("version 4");
    expect(error.message).toContain("not 2");
    expect(error.message).toContain("get_feed");
    expect(fake.store.feed.version).toBe(4);
  });

  it("lists each entry that the API refuses on a 400", async () => {
    const error = await failureOf(
      setFeed(client(), {
        version: 0,
        entries: [
          { item: "no-such-item", rank: 1, why: "x", warmup: [] },
          {
            item: "java-observer-1",
            rank: 2,
            why: "y",
            warmup: [{ item: "java-observer-deck", q: "no-such-q" }],
          },
        ],
      }),
    );
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain(
      "- entries.0.item: no live item no-such-item",
    );
    expect(error.message).toContain("- entries.1.warmup.0.q");
    expect(fake.store.feed.version).toBe(0);
  });

  it("passes on a fault of the site", async () => {
    fake.fail("/api/owner/feed", "reset");
    expect(
      (await failureOf(setFeed(client(), { version: 0, entries }))).kind,
    ).toBe("unavailable");
  });
});
