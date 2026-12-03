import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ITEM_KINDS } from "@joes-learning-app/schema";
import { afterEach, describe, expect, it } from "vitest";
import { checkStatic } from "../check/static";
import { templateFiles } from "../templates";
import { main, USAGE, type Options } from "./new-item";

const temps: string[] = [];
afterEach(async () => {
  await Promise.all(
    temps.splice(0).map((f) => rm(f, { recursive: true, force: true })),
  );
});

async function temp(): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "new-item-"));
  temps.push(folder);
  return folder;
}

/** Runs `main` in a temp folder and collects what it printed. */
async function cli(argv: string[], cwd: string, options: Options = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(
    argv,
    { out: (line) => out.push(line), err: (line) => err.push(line) },
    { cwd, ...options },
  );
  return { code, out, err };
}

const plural = (n: number) => `${String(n)} ${n === 1 ? "file" : "files"}`;

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

describe("new-item, for each kind", () => {
  for (const kind of ITEM_KINDS) {
    it(`writes a folder for a ${kind} that passes the static checks`, async () => {
      const cwd = await temp();
      const dir = join(cwd, "out", "try-item");
      const { code, out, err } = await cli(
        ["--kind", kind, "--id", "try-item", "--dir", dir],
        cwd,
      );
      expect(code).toBe(0);
      expect(err).toEqual([]);
      expect(out).toEqual([
        `new-item: wrote ${dir} (a ${kind} item, ${plural(Object.keys(templateFiles(kind, "try-item")).length)})`,
        `Next: edit the files, then run: npm run check-item ${dir}`,
      ]);
      expect((await readdir(dir)).sort()).toEqual(
        Object.keys(templateFiles(kind, "try-item")).sort(),
      );
      const result = await checkStatic(dir);
      expect(result.problems).toEqual([]);
    });
  }

  it("writes exactly the template's bytes", async () => {
    const cwd = await temp();
    const dir = join(cwd, "listen-item");
    await cli(["--kind", "listen", "--id", "listen-item", "--dir", dir], cwd);
    const expected = templateFiles("listen", "listen-item")["audio.mp3"];
    expect(await readFile(join(dir, "audio.mp3"))).toEqual(expected);
  });
});

describe("new-item, where it writes", () => {
  it("writes to content/<id> under the working folder by default", async () => {
    const cwd = await temp();
    const { code, out } = await cli(["--kind", "quiz", "--id", "my-quiz"], cwd);
    expect(code).toBe(0);
    expect(out[0]).toBe(
      "new-item: wrote content/my-quiz (a quiz item, 1 file)",
    );
    expect(await readdir(join(cwd, "content", "my-quiz"))).toEqual([
      "manifest.json",
    ]);
  });

  it("makes the folders above it", async () => {
    const cwd = await temp();
    const dir = join(cwd, "a", "b", "c", "item");
    expect(
      (await cli(["--kind", "quiz", "--id", "x", "--dir", dir], cwd)).code,
    ).toBe(0);
    expect(await exists(join(dir, "manifest.json"))).toBe(true);
  });

  it("takes the options as --kind=deck too, and in any order", async () => {
    const cwd = await temp();
    const dir = join(cwd, "item");
    const { code } = await cli(
      ["--id=x-1", `--dir=${dir}`, "--kind=quiz"],
      cwd,
    );
    expect(code).toBe(0);
    const manifest = JSON.parse(
      await readFile(join(dir, "manifest.json"), "utf8"),
    ) as { id: string };
    expect(manifest.id).toBe("x-1");
  });
});

describe("new-item, what it refuses", () => {
  /** The refusal leaves nothing: no folder, no file. */
  async function refused(argv: string[], cwd: string, message: RegExp) {
    const { code, out, err } = await cli(argv, cwd);
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(err[0]).toMatch(message);
    expect(await readdir(cwd)).toEqual([]);
  }

  it("refuses a kind that does not exist, and names the kinds", async () => {
    const cwd = await temp();
    await refused(
      ["--kind", "slides", "--id", "try-item"],
      cwd,
      /^new-item: unknown kind "slides"\. The kinds are deck, quiz, listen, html\.$/,
    );
  });

  it("refuses an id that the schema would not accept", async () => {
    const cwd = await temp();
    const ids = [
      "Bad_Id",
      "has space",
      "a--b",
      "-a",
      "a-",
      "",
      "A",
      "é",
      "a".repeat(65),
    ];
    for (const id of ids) {
      await refused(
        ["--kind", "quiz", `--id=${id}`],
        cwd,
        /^new-item: .* is not a valid id: /,
      );
    }
  });

  it("says what is wrong with the id", async () => {
    const cwd = await temp();
    const { err } = await cli(["--kind", "quiz", "--id", "Bad_Id"], cwd);
    expect(err[0]).toBe(
      'new-item: "Bad_Id" is not a valid id: must be lowercase letters and digits, joined by single hyphens.',
    );
  });

  it("refuses a missing kind and a missing id, and prints the usage", async () => {
    const cwd = await temp();
    const noKind = await cli(["--id", "try-item"], cwd);
    expect(noKind.code).toBe(2);
    expect(noKind.err).toEqual([
      "new-item: give --kind: deck, quiz, listen or html.",
      USAGE,
    ]);
    const noId = await cli(["--kind", "deck"], cwd);
    expect(noId.code).toBe(2);
    expect(noId.err).toEqual([
      "new-item: give --id, a slug such as java-observer-1.",
      USAGE,
    ]);
    expect(await readdir(cwd)).toEqual([]);
  });

  it("refuses an option it does not know, and a stray argument", async () => {
    const cwd = await temp();
    const unknown = await cli(["--kind", "quiz", "--id", "x", "--fast"], cwd);
    expect(unknown.code).toBe(2);
    expect(unknown.err[0]).toMatch(/^new-item: .*--fast/);
    const stray = await cli(["--kind", "quiz", "--id", "x", "extra"], cwd);
    expect(stray.code).toBe(2);
    expect(stray.err[0]).toBe('new-item: unexpected argument "extra".');
    expect(await readdir(cwd)).toEqual([]);
  });
});

describe("new-item, help", () => {
  it("prints the usage and exits 0", async () => {
    const cwd = await temp();
    expect(await cli(["--help"], cwd)).toEqual({
      code: 0,
      out: [USAGE],
      err: [],
    });
    expect(await cli(["-h"], cwd)).toEqual({ code: 0, out: [USAGE], err: [] });
    expect(await readdir(cwd)).toEqual([]);
  });
});
