import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { manifestSchema } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildItem } from "../builder/build-item";
import { checkItem } from "../check/check-item";
import { validateDeck } from "../deck/validate";
import { mp3Info } from "../narration/mp3";
import { validateListen } from "../listen/validate";
import { FakeSite } from "../testing/fake-site";
import { ownerClient, ownerSpeaker } from "../owner/client";
import type { DeckSource } from "../types";
import deck from "./observer-deck";
import listen from "./observer-listen";

let root: string;
let site: FakeSite;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "samples-"));
  site = new FakeSite();
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/** The real owner client and speaker, over the fake site: nothing leaves this machine. */
function speaker() {
  return ownerSpeaker(
    ownerClient({
      siteUrl: "https://study.example.com",
      passcode: site.passcode,
      token: site.token,
      fetch: site.fetch,
      sleep: () => Promise.resolve(),
    }),
  );
}

/** Builds a sample into a folder of the temp folder, with the cache folder that a test chooses. */
function build(
  source: Parameters<typeof buildItem>[0],
  out: string,
  cache = "cache",
) {
  return buildItem(source, {
    outDir: join(root, out),
    speaker: speaker(),
    cacheDir: join(root, cache),
  });
}

describe("the samples are sound", () => {
  it("has no problem in the deck or the listen", () => {
    expect(validateDeck(deck)).toEqual([]);
    expect(validateListen(listen)).toEqual([]);
  });

  it("uses every helper of a deck: 7 slides, with a figure, a table, steps, columns and code, and 2 questions", () => {
    expect(deck.slides).toHaveLength(7);
    const markup = deck.slides
      .map((s) => (s.kind === "content" ? s.html : ""))
      .join("\n");
    for (const part of [
      "pp-env--definition",
      "pp-env--note",
      "pp-env--example",
      "<svg",
      "pp-fig",
      "pp-table",
      "<ol>",
      'class="cols"',
      "<pre><code>",
      "pp-hl",
    ]) {
      expect(markup).toContain(part);
    }
    expect(deck.slides.filter((s) => s.kind === "question")).toHaveLength(2);
  });

  it("has a listen of 3 chapters and 2 questions", () => {
    expect(listen.chapters).toHaveLength(3);
    expect(listen.questions).toHaveLength(2);
  });
});

describe("the samples build, and pass check-item", () => {
  it("builds the deck into a folder that the checker passes", async () => {
    const result = await build(deck, "deck");
    expect(await readdir(result.path)).toEqual(
      ["index.html", "manifest.json"].sort(),
    );
    const checked = await checkItem(result.path);
    expect(checked.problems).toEqual([]);
    expect(checked.ok).toBe(true);
    const manifest = manifestSchema.parse(
      JSON.parse(await readFile(join(result.path, "manifest.json"), "utf8")),
    );
    expect(manifest.kind).toBe("deck");
    expect(
      manifest.kind === "deck" ? manifest.questions?.map((q) => q.id) : [],
    ).toEqual(["observer-1", "observer-2"]);
    // 7 slides; the 2 question slides are not spoken.
    expect(result).toMatchObject({ count: 7, spoken: 5, cached: 0 });
  }, 60_000);

  it("builds the listen into a folder that the checker passes", async () => {
    const result = await build(listen, "listen");
    expect(await readdir(result.path)).toEqual(["listen.mp3", "manifest.json"]);
    const checked = await checkItem(result.path);
    expect(checked.problems).toEqual([]);
    const manifest = manifestSchema.parse(
      JSON.parse(await readFile(join(result.path, "manifest.json"), "utf8")),
    );
    expect(manifest.kind === "listen" ? manifest.chapters?.[0]?.at : -1).toBe(
      0,
    );
    const audio = await readFile(join(result.path, "listen.mp3"));
    expect(mp3Info(audio).seconds).toBeGreaterThan(3);
    expect(result).toMatchObject({ count: 3, spoken: 3, cached: 0 });
  }, 60_000);
});

describe("the narration is cached", () => {
  it("sends no request at all when the deck is built again with the same cache: no login, no speech", async () => {
    await build(deck, "first");
    expect(site.logins).toHaveLength(1);
    expect(site.speeches).toHaveLength(5);
    const before = site.requests.length;

    const again = await build(deck, "second");
    expect(site.requests).toHaveLength(before);
    expect(again).toMatchObject({ spoken: 0, cached: 5 });
  }, 60_000);

  it("sends no request at all when the listen is built again", async () => {
    await build(listen, "first");
    const before = site.requests.length;
    const again = await build(listen, "second");
    expect(site.requests).toHaveLength(before);
    expect(again).toMatchObject({ spoken: 0, cached: 3 });
  });

  it("makes exactly one speech call when one narration changes", async () => {
    await build(deck, "first");
    const before = site.speeches.length;
    const changed: DeckSource = {
      ...deck,
      slides: deck.slides.map((slide, i) =>
        i === 4
          ? { ...slide, say: `${slide.say ?? ""} Take your time.` }
          : slide,
      ),
    };
    const again = await build(changed, "second");
    expect(site.speeches.length - before).toBe(1);
    expect(again).toMatchObject({ spoken: 1, cached: 4 });
  }, 60_000);

  it("logs in once for that one call, with the passcode and the token", async () => {
    await build(deck, "first");
    const logins = site.logins.length;
    const changed: DeckSource = {
      ...deck,
      slides: deck.slides.map((slide, i) =>
        i === 0 ? { ...slide, say: `${slide.say ?? ""} Welcome.` } : slide,
      ),
    };
    await build(changed, "second");
    expect(site.logins.length - logins).toBe(1);
  }, 60_000);

  it("speaks again every slide when the voice changes", async () => {
    await build(deck, "first");
    const before = site.speeches.length;
    await build({ ...deck, voice: "Joanna" }, "second");
    expect(site.speeches.length - before).toBe(5); // every spoken slide: the 2 questions have no sound
  }, 60_000);

  it("does not read the cache of another folder", async () => {
    await build(deck, "first", "cache-a");
    const before = site.speeches.length;
    await build(deck, "second", "cache-b");
    expect(site.speeches.length - before).toBe(5);
  }, 60_000);
});
