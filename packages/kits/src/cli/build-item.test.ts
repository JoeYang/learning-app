import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MarkupError } from "../deck/markup";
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

describe("build-item: the look of a deck", () => {
  const phoneTopic = {
    id: "phone-topic",
    version: 1,
    title: "A topic",
    summary: "A topic for the tests.",
    screen: "phone",
    phases: [{ title: "Only phase", items: ["small-deck"] }],
  };

  it("builds a deck that a topic lists in the look of its screen, with the topics next to --out", async () => {
    await mkdir(join(root, "c", "topics"), { recursive: true });
    await writeFile(
      join(root, "c", "topics", "phone-topic.json"),
      JSON.stringify(phoneTopic),
    );
    const r = await cli([
      give("deck.ts", smallDeck()),
      "--cache",
      "cache",
      "--out",
      "c/small-deck",
    ]);
    expect(r.code).toBe(0);
    expect(
      await readFile(join(root, "c", "small-deck", "index.html"), "utf8"),
    ).toContain('data-look="phone"');
  });

  it("builds a deck that no topic lists with no look, and prints the same line", async () => {
    const r = await cli([
      give("deck.ts", smallDeck()),
      "--cache",
      "cache",
      "--out",
      "c/small-deck",
    ]);
    expect(r.code).toBe(0);
    expect(r.out).toHaveLength(1);
    expect(
      await readFile(join(root, "c", "small-deck", "index.html"), "utf8"),
    ).not.toContain("data-look");
  });
});

describe("build-item: content problems exit 1", () => {
  it("prints one FAIL line for each problem, and makes no request", async () => {
    const deck = smallDeck();
    // Slide 2 has narration of spaces only, and slide 4 has none.
    const blank = ["   ", "", ""];
    const slides = deck.slides.map((s, i) =>
      i === 1 || i === 3 ? { ...s, say: blank[i - 1] ?? "" } : s,
    );
    const r = await cli([give("deck.ts", { ...deck, slides }), "--cache", "c"]);
    expect(r.code).toBe(1);
    const fails = r.out.filter((line) => line.startsWith("FAIL "));
    expect(fails.length).toBeGreaterThanOrEqual(2);
    expect(fails.some((line) => line.startsWith("FAIL slide 2: "))).toBe(true);
    expect(fails.some((line) => line.startsWith("FAIL slide 4: "))).toBe(true);
    expect(site.requests).toHaveLength(0);
    await expect(readdir(join(root, "content"))).rejects.toThrow();
  });

  it("stops a listen with no chapters before any request", async () => {
    const r = await cli([give("listen.ts", listen({ chapters: [] }))]);
    expect(r.code).toBe(1);
    expect(r.out.join("\n")).toMatch(/^FAIL /);
    expect(site.requests).toHaveLength(0);
  });

  it("exits 1 when the checker refuses the item, and leaves nothing in content/", async () => {
    const r = await cli([give("deck.ts", smallDeck()), "--cache", "cache"], {
      check: () =>
        Promise.resolve({
          ok: false,
          problems: [{ check: "urls", message: "an outside address" }],
        }),
    });
    expect(r.code).toBe(1);
    expect(r.out).toEqual(["FAIL check urls: an outside address"]);
    // Neither the item nor the temp folder that it was built in is left behind.
    expect(await readdir(join(root, "content"))).toEqual([]);
  });

  it("exits 1 for a source that breaks the markup rules when it loads", async () => {
    const r = await cli([
      give("deck.ts", new MarkupError("a table row has 2 cells, not 3")),
    ]);
    expect(r.code).toBe(1);
    expect(r.out).toEqual(["FAIL markup: a table row has 2 cells, not 3"]);
  });
});

describe("build-item: usage and environment errors exit 2", () => {
  it("exits 2 with the usage when there is no source", async () => {
    const r = await cli([]);
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toContain("give the source file");
    expect(r.err).toContain(USAGE);
  });

  it("exits 2 for two sources, and for an option it does not know", async () => {
    expect((await cli(["a.ts", "b.ts"])).code).toBe(2);
    expect((await cli(["a.ts", "--nope"])).code).toBe(2);
  });

  it("exits 2 when --silent has no --out, and when it has a --cache", async () => {
    const file = give("deck.ts", smallDeck());
    const noOut = await cli([file, "--silent"]);
    expect(noOut.code).toBe(2);
    expect(noOut.err.join("\n")).toContain("--silent needs --out");
    const withCache = await cli([
      file,
      "--silent",
      "--out",
      "o",
      "--cache",
      "c",
    ]);
    expect(withCache.code).toBe(2);
    expect(site.requests).toHaveLength(0);
  });

  it("exits 2 when the source cannot be loaded", async () => {
    const r = await cli(["missing.ts"], {
      load: () => Promise.reject(new Error("Cannot find module")),
    });
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toContain("could not load missing.ts");
  });

  it.each([undefined, null, {}, "text", { slides: "no" }])(
    "exits 2 for a module with no deck or listen: %j",
    async (value) => {
      const r = await cli([give("x.ts", value)]);
      expect(r.code).toBe(2);
      expect(r.err.join("\n")).toContain("no deck or listen");
    },
  );

  it("exits 2, and names each variable, when the environment lacks them", async () => {
    const r = await cli([give("deck.ts", smallDeck())], { env: {} });
    expect(r.code).toBe(2);
    for (const name of [
      "STUDY_SITE_URL",
      "STUDY_PASSCODE",
      "STUDY_OWNER_TOKEN",
    ]) {
      expect(r.err.join("\n")).toContain(name);
    }
    expect(site.requests).toHaveLength(0);
  });

  it("exits 2 when the site cannot be reached, after the tries", async () => {
    site.queue(
      { fault: new TypeError("fetch failed") },
      { fault: new TypeError("fetch failed") },
      { fault: new TypeError("fetch failed") },
    );
    const r = await cli([give("deck.ts", smallDeck()), "--cache", "cache"]);
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toMatch(/^build-item: error: /);
    expect(site.requests).toHaveLength(3);
    await expect(readdir(join(root, "content"))).rejects.toThrow();
  });

  it("exits 2 when the site refuses the passcode", async () => {
    const r = await cli([give("deck.ts", smallDeck()), "--cache", "cache"], {
      env: { ...env(), STUDY_PASSCODE: "not-the-passcode-000" },
    });
    expect(r.code).toBe(2);
    expect(site.logins).toHaveLength(1);
  });

  it("exits 2 when Chromium would not start", async () => {
    const r = await cli([give("deck.ts", smallDeck()), "--cache", "cache"], {
      check: () =>
        Promise.resolve({
          ok: false,
          problems: [
            { check: "browser", message: "Chromium is not installed" },
          ],
        }),
    });
    expect(r.code).toBe(2);
    expect(r.out).toEqual(["FAIL check browser: Chromium is not installed"]);
  });
});

describe("build-item --silent", () => {
  it("builds with no site, no variables and no request, and warns", async () => {
    const out = join(root, "silent-out");
    const r = await cli(
      [give("deck.ts", smallDeck()), "--silent", "--out", out],
      {
        env: {},
        fetch: () => Promise.reject(new Error("a silent build must not fetch")),
      },
    );
    expect(r.code).toBe(0);
    expect(r.err.join("\n")).toMatch(/warning: .*not for publishing/);
    expect(r.out[0]).toMatch(/7 slides/);
    expect(await readdir(out)).toContain("manifest.json");
    expect(site.requests).toHaveLength(0);
  });

  it("builds a silent listen", async () => {
    const out = join(root, "silent-listen");
    const r = await cli(
      [give("listen.ts", listen()), "--silent", "--out", out],
      { env: {} },
    );
    expect(r.code).toBe(0);
    expect(await readdir(out)).toContain("listen.mp3");
  });

  it("does not leave silence in a cache that a later spoken build reads", async () => {
    const file = give("deck.ts", smallDeck());
    await cli([file, "--silent", "--out", join(root, "silent")]);
    const spoken = await cli([file, "--cache", "cache"]);
    expect(spoken.out[0]).toMatch(/\(7 spoken, 0 from the cache\)/);
  });
});

describe("build-item: no secret is printed", () => {
  const SECRETS = [PASSCODE, TOKEN, "policy-value-1", "signature-value-2"];
  const noSecret = (text: string) => {
    for (const secret of SECRETS) expect(text).not.toContain(secret);
  };

  it("prints none on a good build", async () => {
    noSecret((await cli([give("deck.ts", smallDeck()), "--cache", "c"])).text);
  });

  it("prints none when the passcode is refused", async () => {
    const wrong = `${PASSCODE}-wrong`;
    const r = await cli([give("deck.ts", smallDeck()), "--cache", "c"], {
      env: { ...env(), STUDY_PASSCODE: wrong },
    });
    expect(r.code).toBe(2);
    noSecret(r.text);
    expect(r.text).not.toContain(wrong);
  });

  it("prints none when the owner token is refused", async () => {
    const wrong = `${TOKEN}-wrong`;
    const r = await cli([give("deck.ts", smallDeck()), "--cache", "c"], {
      env: { ...env(), STUDY_OWNER_TOKEN: wrong },
    });
    expect(r.code).toBe(2);
    noSecret(r.text);
    expect(r.text).not.toContain(wrong);
  });

  it("prints none when the site is down", async () => {
    site.queue(
      { fault: new Error(`socket closed for ${PASSCODE} and ${TOKEN}`) },
      { fault: new Error("again") },
      { fault: new Error("again") },
    );
    const r = await cli([give("deck.ts", smallDeck()), "--cache", "c"]);
    expect(r.code).toBe(2);
    noSecret(r.text);
  });
});
