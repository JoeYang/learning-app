import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dataBlock } from "../deck/render";
import type { Run } from "../narration/edge-tts";
import { FakeSite } from "../testing/fake-site";
import { smallDeck } from "../testing/deck";
import { silentMp3 } from "../templates/silent-mp3";
import type { Io } from "./io";
import { main, type BuildItemDeps } from "./build-item";

let root: string;
let site: FakeSite;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "build-item-engine-"));
  site = new FakeSite();
  site.passcode = "pass-SECRET-123456";
  site.token = "token-SECRET-654321";
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/** A fake `edge-tts`: it writes silence where `--write-media` says, and notes each voice. */
function fakeRun() {
  const voices: string[] = [];
  const run: Run = async (_file, args) => {
    const at = (flag: string) => args[args.indexOf(flag) + 1] ?? "";
    voices.push(at("--voice"));
    await writeFile(at("--write-media"), silentMp3(1));
    return { code: 0, timedOut: false, stderr: "" };
  };
  return { run, voices };
}

async function cli(
  source: unknown,
  argv: string[] = [],
  over: BuildItemDeps = {},
) {
  const out: string[] = [];
  const err: string[] = [];
  const io: Io = {
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  };
  const code = await main(
    [
      "deck.ts",
      ...(argv.includes("--silent") ? [] : ["--cache", "cache"]),
      ...argv,
    ],
    io,
    {
      // No STUDY_* variable: an edge-tts build must not need one.
      env: {},
      cwd: root,
      fetch: site.fetch,
      sleep: () => Promise.resolve(),
      load: () => Promise.resolve(source),
      check: () => Promise.resolve({ ok: true, problems: [] }),
      ...over,
    },
  );
  return { code, out, err };
}

describe("build-item: the speech engine", () => {
  it("builds an edge-tts source with no STUDY_* variable and no owner API request", async () => {
    const f = fakeRun();
    const r = await cli(
      smallDeck({ engine: "edge-tts", voice: "en-GB-ThomasNeural" }),
      [],
      { run: f.run },
    );
    expect(r.code).toBe(0);
    expect(r.err).toEqual([]);
    expect(site.requests).toHaveLength(0);
    expect(f.voices).toHaveLength(4); // 7 slides, 3 of them quiet questions
    expect(new Set(f.voices)).toEqual(new Set(["en-GB-ThomasNeural"]));
  });

  it("names the engine and the voice in the data block", async () => {
    const f = fakeRun();
    await cli(
      smallDeck({ engine: "edge-tts", voice: "en-GB-RyanNeural" }),
      [],
      {
        run: f.run,
      },
    );
    const html = await readFile(
      join(root, "content", "small-deck", "index.html"),
      "utf8",
    );
    const json = /id="deck-data">(.*?)<\/script>/s.exec(html)?.[1] ?? "{}";
    const data = JSON.parse(json) as { narration: unknown };
    expect(data.narration).toEqual({
      engine: "edge-tts",
      voice: "en-GB-RyanNeural",
    });
    expect(dataBlock({ narration: "silent" })).toContain('"silent"');
  });

  it("still uses the owner client for a source with no engine", async () => {
    const r = await cli(smallDeck(), [], { env: {} });
    // No STUDY_* variable, so the owner client refuses to start: it was asked for.
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toMatch(/STUDY_SITE_URL/);
  });

  it("builds a Polly source through the owner API, as before", async () => {
    const r = await cli(smallDeck(), [], {
      env: {
        STUDY_SITE_URL: "https://study.example.com",
        STUDY_PASSCODE: "pass-SECRET-123456",
        STUDY_OWNER_TOKEN: "token-SECRET-654321",
      },
    });
    expect(r.code).toBe(0);
    expect(site.requests.length).toBeGreaterThan(0);
  });

  it("refuses a voice of the other engine before any speech", async () => {
    const f = fakeRun();
    const polly = await cli(smallDeck({ voice: "en-GB-RyanNeural" }), [], {
      run: f.run,
    });
    expect(polly.code).toBe(1);
    expect(polly.out.join("\n")).toMatch(
      /FAIL deck: the voice "en-GB-RyanNeural"/,
    );
    const edge = await cli(
      smallDeck({ engine: "edge-tts", voice: "Olivia" }),
      [],
      { run: f.run },
    );
    expect(edge.code).toBe(1);
    expect(edge.out.join("\n")).toMatch(/FAIL deck: the voice "Olivia"/);
    expect(f.voices).toEqual([]);
    expect(site.requests).toHaveLength(0);
  });

  it("exits 2 with a plain message when uvx is missing", async () => {
    const run: Run = () =>
      Promise.reject(Object.assign(new Error("spawn uvx"), { code: "ENOENT" }));
    const r = await cli(smallDeck({ engine: "edge-tts" }), [], { run });
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toMatch(/uvx was not found. Install uv/);
    expect(site.requests).toHaveLength(0);
  });

  it("keeps --silent as it was for an edge-tts source: no process, and a data block that says silent", async () => {
    const f = fakeRun();
    const out = join(root, "silent-out");
    const r = await cli(smallDeck({ engine: "edge-tts" }), ["--out", out], {
      run: f.run,
    });
    expect(r.code).toBe(0);
    expect(f.voices).toHaveLength(4); // 7 slides, 3 of them quiet questions
    const silent = await cli(
      smallDeck({ engine: "edge-tts" }),
      ["--out", out, "--silent"],
      { run: f.run },
    );
    expect(silent.code).toBe(0);
    expect(f.voices).toHaveLength(4); // 7 slides, 3 of them quiet questions
    const html = await readFile(join(out, "index.html"), "utf8");
    expect(html).toContain('"narration":"silent"');
  });
});
