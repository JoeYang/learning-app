import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeSite } from "../testing/fake-site";
import { listen } from "../testing/listen";
import { smallDeck } from "../testing/deck";
import type { Io } from "./io";
import { main, USAGE, type BuildItemDeps } from "./build-item";

const PASSCODE = "pass-SECRET-123456";
const TOKEN = "token-SECRET-654321";

let root: string;
let site: FakeSite;
let sources: Map<string, unknown>;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "build-item-cli-"));
  site = new FakeSite();
  site.passcode = PASSCODE;
  site.token = TOKEN;
  sources = new Map();
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const env = () => ({
  STUDY_SITE_URL: "https://study.example.com",
  STUDY_PASSCODE: PASSCODE,
  STUDY_OWNER_TOKEN: TOKEN,
});

/** Runs `main` over the fake site, with sources that a test gives by name, and collects what it printed. */
async function cli(argv: string[], over: BuildItemDeps = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const io: Io = {
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  };
  const code = await main(argv, io, {
    env: env(),
    cwd: root,
    fetch: site.fetch,
    sleep: () => Promise.resolve(),
    load: (path) => {
      const source = sources.get(path);
      if (source instanceof Error) return Promise.reject(source);
      return Promise.resolve(source);
    },
    check: () => Promise.resolve({ ok: true, problems: [] }),
    ...over,
  });
  return { code, out, err, text: [...out, ...err].join("\n") };
}

const give = (name: string, source: unknown) => {
  sources.set(join(root, name), source);
  return name;
};

describe("build-item: a good build exits 0", () => {
  it("builds a deck into content/<id>, and prints one summary line", async () => {
    const r = await cli([give("deck.ts", smallDeck()), "--cache", "cache"]);
    expect(r.code).toBe(0);
    expect(r.err).toEqual([]);
    expect(r.out).toHaveLength(1);
    expect(r.out[0]).toMatch(
      /^build-item: .*content\/small-deck {2}\d+\.\d MB {2}7 slides {2}\d+ min {2}\(7 spoken, 0 from the cache\)$/,
    );
    expect(await readdir(join(root, "content", "small-deck"))).toEqual([
      "index.html",
      "manifest.json",
    ]);
  });

  it("builds a listen, and says chapters", async () => {
    const r = await cli([give("listen.ts", listen()), "--cache", "cache"]);
    expect(r.code).toBe(0);
    expect(r.out[0]).toMatch(/3 chapters/);
    expect(await readdir(join(root, "content", "try-listen"))).toEqual([
      "listen.mp3",
      "manifest.json",
    ]);
  });

  it("puts the item in --out, which can be relative to the working folder or absolute", async () => {
    const file = give("deck.ts", smallDeck());
    expect(
      (await cli([file, "--out", "somewhere/else", "--cache", "cache"])).code,
    ).toBe(0);
    expect(await readdir(join(root, "somewhere", "else"))).toContain(
      "manifest.json",
    );
    const absolute = join(root, "absolute");
    expect(
      (await cli([file, "--out", absolute, "--cache", "cache"])).code,
    ).toBe(0);
    expect(await readdir(absolute)).toContain("manifest.json");
  });

  it("reads clips from the cache the second time, and logs in only when it speaks", async () => {
    const file = give("deck.ts", smallDeck());
    await cli([file, "--cache", "cache"]);
    const requests = site.requests.length;
    const again = await cli([file, "--cache", "cache"]);
    expect(again.out[0]).toMatch(/\(0 spoken, 7 from the cache\)/);
    expect(site.requests).toHaveLength(requests);
  });

  it("prints the usage and exits 0 for --help", async () => {
    const r = await cli(["--help"]);
    expect(r.code).toBe(0);
    expect(r.out).toEqual([USAGE]);
  });
});
