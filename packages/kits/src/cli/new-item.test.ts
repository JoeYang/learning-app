import { execFile } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { ITEM_KINDS } from "@joes-learning-app/schema";
import { afterEach, describe, expect, it } from "vitest";
import { checkStatic } from "../check/static";
import { templateFiles } from "../templates";
import { main, USAGE, type Options } from "./new-item";

const run = promisify(execFile);
/** Starting a process and Chromium takes a moment. */
const TIMEOUT = 60_000;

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

  it("refuses topics as an id, because that folder holds the topic files", async () => {
    const cwd = await temp();
    await refused(
      ["--kind", "quiz", "--id", "topics"],
      cwd,
      /^new-item: "topics" is the folder of the topic files, so an item cannot be named or made there\. Nothing was written\. Choose another --id or --dir\.$/,
    );
  });

  it("refuses a --dir that ends in topics, whatever the id", async () => {
    const cwd = await temp();
    await refused(
      [
        "--kind",
        "quiz",
        "--id",
        "x-1",
        "--dir",
        join(cwd, "content", "topics"),
      ],
      cwd,
      /^new-item: "topics" is the folder of the topic files/,
    );
  });

  it("takes an id or a folder that only holds the word topics", async () => {
    const cwd = await temp();
    for (const id of ["topics-1", "my-topics", "topic"]) {
      expect((await cli(["--kind", "quiz", "--id", id], cwd)).code).toBe(0);
    }
    const dir = join(cwd, "topics-2");
    expect(
      (await cli(["--kind", "quiz", "--id", "x-1", "--dir", dir], cwd)).code,
    ).toBe(0);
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

  it("refuses a folder that exists, and does not touch what is in it", async () => {
    const cwd = await temp();
    const dir = join(cwd, "taken");
    await mkdir(dir);
    await writeFile(join(dir, "notes.txt"), "mine");
    const { code, out, err } = await cli(
      ["--kind", "deck", "--id", "try-item", "--dir", dir],
      cwd,
    );
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(err).toEqual([
      `new-item: ${dir} already exists. Nothing was written. Choose another --id or --dir.`,
    ]);
    expect(await readdir(dir)).toEqual(["notes.txt"]);
    expect(await readFile(join(dir, "notes.txt"), "utf8")).toBe("mine");
  });

  it("refuses a path that is a file", async () => {
    const cwd = await temp();
    const path = join(cwd, "a-file");
    await writeFile(path, "x");
    const { code, err } = await cli(
      ["--kind", "quiz", "--id", "x", "--dir", path],
      cwd,
    );
    expect(code).toBe(2);
    expect(err[0]).toContain("already exists");
    expect(await readFile(path, "utf8")).toBe("x");
  });

  it("refuses a second run for the same id, and keeps the first folder", async () => {
    const cwd = await temp();
    const argv = ["--kind", "quiz", "--id", "twice"];
    expect((await cli(argv, cwd)).code).toBe(0);
    const before = await readFile(
      join(cwd, "content", "twice", "manifest.json"),
      "utf8",
    );
    expect((await cli(argv, cwd)).code).toBe(2);
    expect(
      await readFile(join(cwd, "content", "twice", "manifest.json"), "utf8"),
    ).toBe(before);
  });

  it("says so, and leaves nothing, when a parent folder cannot be made", async () => {
    const cwd = await temp();
    const file = join(cwd, "blocker");
    await writeFile(file, "x");
    const { code, out, err } = await cli(
      ["--kind", "quiz", "--id", "x", "--dir", join(file, "sub", "item")],
      cwd,
    );
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(err).toEqual([
      expect.stringMatching(
        /^new-item: could not make the folder .*: ENOTDIR\.$/,
      ),
    ]);
    expect(await readdir(cwd)).toEqual(["blocker"]);
  });
});

describe("new-item, when writing fails", () => {
  it("removes the folder it made, so that a half-written item is not left", async () => {
    const cwd = await temp();
    const dir = join(cwd, "item");
    let calls = 0;
    const { code, out, err } = await cli(
      ["--kind", "deck", "--id", "try-item", "--dir", dir],
      cwd,
      {
        write: async (path, data) => {
          calls += 1;
          if (calls === 2)
            throw Object.assign(new Error("full"), { code: "ENOSPC" });
          await writeFile(path, data);
        },
      },
    );
    expect(calls).toBe(2);
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(err).toEqual([
      expect.stringMatching(
        /^new-item: could not write .*: ENOSPC\. Nothing was left behind\.$/,
      ),
    ]);
    expect(await exists(dir)).toBe(false);
  });

  it("says so, and keeps the first error, when the folder it made cannot be removed", async () => {
    const cwd = await temp();
    const dir = join(cwd, "item");
    let removed = "";
    const { code, out, err } = await cli(
      ["--kind", "quiz", "--id", "try-item", "--dir", dir],
      cwd,
      {
        write: () =>
          Promise.reject(Object.assign(new Error("full"), { code: "ENOSPC" })),
        remove: (path) => {
          removed = path;
          return Promise.reject(
            Object.assign(new Error("denied"), { code: "EACCES" }),
          );
        },
      },
    );
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(removed).toBe(dir);
    expect(err).toEqual([
      `new-item: could not write ${join(dir, "manifest.json")}: ENOSPC. Cleanup failed too: could not remove ${dir} (EACCES). Remove it by hand.`,
    ]);
    expect(await exists(dir)).toBe(true);
  });

  it("does not throw when the removal throws something that is not an error with a code", async () => {
    const cwd = await temp();
    const dir = join(cwd, "item");
    const { code, err } = await cli(
      ["--kind", "quiz", "--id", "try-item", "--dir", dir],
      cwd,
      {
        write: () =>
          Promise.reject(Object.assign(new Error("full"), { code: "ENOSPC" })),
        remove: () => Promise.reject(new Error("odd")),
      },
    );
    expect(code).toBe(2);
    expect(err).toEqual([
      `new-item: could not write ${join(dir, "manifest.json")}: ENOSPC. Cleanup failed too: could not remove ${dir} (odd). Remove it by hand.`,
    ]);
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

describe(
  "the new-item command, then check-item, as npm runs them",
  { timeout: TIMEOUT },
  () => {
    const root = resolve(import.meta.dirname, "../../../..");
    const tsx = join(root, "node_modules", ".bin", "tsx");
    const cliDir = join(root, "packages", "kits", "src", "cli");

    async function command(script: string, args: string[]) {
      try {
        const { stdout, stderr } = await run(
          tsx,
          [join(cliDir, script), ...args],
          {
            cwd: root,
          },
        );
        return { code: 0, stdout, stderr };
      } catch (error) {
        const failed = error as {
          code: number;
          stdout: string;
          stderr: string;
        };
        return {
          code: failed.code,
          stdout: failed.stdout,
          stderr: failed.stderr,
        };
      }
    }

    for (const kind of ITEM_KINDS) {
      it(`makes a ${kind} that check-item passes with exit code 0`, async () => {
        const dir = join(await temp(), `try-${kind}`);
        const made = await command("new-item.ts", [
          "--kind",
          kind,
          "--id",
          `try-${kind}`,
          "--dir",
          dir,
        ]);
        expect(made.code).toBe(0);
        const checked = await command("check-item.ts", [dir]);
        expect(checked.code).toBe(0);
        expect(checked.stdout).toBe(`check-item: ${dir}: passed\n`);
      });
    }

    it("exits 2 for an unknown kind, and writes nothing", async () => {
      const cwd = await temp();
      const dir = join(cwd, "item");
      const result = await command("new-item.ts", [
        "--kind",
        "slides",
        "--id",
        "x",
        "--dir",
        dir,
      ]);
      expect(result.code).toBe(2);
      expect(result.stderr).toContain('unknown kind "slides"');
      expect(await exists(dir)).toBe(false);
    });
  },
);
