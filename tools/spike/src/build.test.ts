import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { build, placeholder, type BuildOptions } from "./build";

let work: string;

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "spike-build-"));
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

/** The site files of a fixture: what the build must copy as they are. */
const siteFiles: Record<string, string> = {
  "index.html": "<!doctype html><title>page</title>\n",
  "spike.js": "// not minified, and not touched\nconsole.log('a');\n",
  "sw.js": "self.addEventListener('fetch', () => {});\n",
  "manifest.json": '{ "name": "spike" }\n',
};

const template = `<!doctype html>\n<title>item</title>\n<audio src="${placeholder}"></audio>\n`;

/** A site folder, a template and an output folder in the temporary folder. */
function fixture(
  files: Record<string, string> = siteFiles,
  text: string = template,
) {
  const siteDir = join(work, "site");
  mkdirSync(siteDir);
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(siteDir, name), content);
  }
  const templatePath = join(work, "item.template.html");
  writeFileSync(templatePath, text);
  const outDir = join(work, "dist");
  // Short sounds, so that a test is quick. The default lengths have a test of their own.
  const options: BuildOptions = {
    siteDir,
    template: templatePath,
    outDir,
    listenSeconds: 2,
    itemSeconds: 3,
  };
  return { siteDir, templatePath, outDir, options };
}

/** Every file of a folder with its hash, for comparing two builds. */
function snapshot(dir: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(dir)
      .sort()
      .map((name) => [
        name,
        createHash("sha256")
          .update(readFileSync(join(dir, name)))
          .digest("hex"),
      ]),
  );
}

/** What is next to the output folder: a failed build must leave nothing there but it. */
const neighbours = () =>
  readdirSync(work)
    .filter((name) => name.startsWith("dist"))
    .sort();

/** The WAV inside an item's data URI, as bytes. */
function audioOf(item: string): Buffer {
  const found = /src="data:audio\/wav;base64,([A-Za-z0-9+/=]+)"/.exec(item);
  expect(found).not.toBeNull();
  return Buffer.from(found?.[1] ?? "", "base64");
}

describe("build: what it writes", () => {
  it("copies every site file as it is, byte for byte", async () => {
    const f = fixture();
    await build(f.options);
    for (const [name, content] of Object.entries(siteFiles)) {
      expect(readFileSync(join(f.outDir, name), "utf8")).toBe(content);
    }
  });

  it("writes listen.wav, of the length asked", async () => {
    const f = fixture();
    await build(f.options);
    const wav = readFileSync(join(f.outDir, "listen.wav"));
    expect(wav.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(wav).toHaveLength(44 + 2 * 8000);
  });

  it("writes item.html: the template with the audio inside it as one data URI", async () => {
    const f = fixture();
    await build(f.options);
    const item = readFileSync(join(f.outDir, "item.html"), "utf8");
    expect(item).not.toContain(placeholder);
    expect(item.startsWith("<!doctype html>\n<title>item</title>\n")).toBe(
      true,
    );
    const wav = audioOf(item);
    expect(wav.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(wav).toHaveLength(44 + 3 * 8000);
  });

  it("writes the site files, listen.wav and item.html, and nothing else", async () => {
    const f = fixture();
    const made = await build(f.options);
    const expected = [...Object.keys(siteFiles), "item.html", "listen.wav"];
    expect(readdirSync(f.outDir).sort()).toEqual(expected.sort());
    expect([...made.files].sort()).toEqual(expected.sort());
  });

  it("gives the same bytes on two runs", async () => {
    const one = fixture();
    await build(one.options);
    const twoDir = join(work, "dist-two");
    await build({ ...one.options, outDir: twoDir });
    expect(snapshot(twoDir)).toEqual(snapshot(one.outDir));
  });

  it("makes an item of 5 to 20 MB, with no outside address, from the default lengths", async () => {
    const f = fixture();
    const { listenSeconds, itemSeconds, ...rest } = f.options;
    expect(listenSeconds).toBeDefined();
    expect(itemSeconds).toBeDefined();
    await build(rest);
    const item = readFileSync(join(f.outDir, "item.html"), "utf8");
    const bytes = statSync(join(f.outDir, "item.html")).size;
    expect(bytes).toBeGreaterThanOrEqual(5 * 1024 * 1024);
    expect(bytes).toBeLessThanOrEqual(20 * 1000 * 1000);
    expect(item).not.toMatch(/https?:\/\//i);
    // The listen is 3 minutes, and the item's clip is 10.
    expect(statSync(join(f.outDir, "listen.wav")).size).toBe(44 + 180 * 8000);
    expect(audioOf(item)).toHaveLength(44 + 600 * 8000);
  });

  it("replaces an earlier output: a file it left is gone", async () => {
    const f = fixture();
    await build(f.options);
    writeFileSync(join(f.outDir, "stale.txt"), "old");
    await build(f.options);
    expect(existsSync(join(f.outDir, "stale.txt"))).toBe(false);
    expect(neighbours()).toEqual(["dist"]);
  });
});

describe("build: a build that must fail leaves the old output as it was", () => {
  /** Builds once, then breaks one thing and builds again, and shows that nothing moved. */
  async function failsAndKeeps(
    break_: (f: ReturnType<typeof fixture>) => void,
    message: RegExp,
  ) {
    const f = fixture();
    await build(f.options);
    const before = snapshot(f.outDir);
    break_(f);
    await expect(build(f.options)).rejects.toThrow(message);
    expect(snapshot(f.outDir)).toEqual(before);
    expect(neighbours()).toEqual(["dist"]);
  }

  it("when the template has no placeholder", async () => {
    await failsAndKeeps((f) => {
      writeFileSync(f.templatePath, "<!doctype html><title>x</title>");
    }, /exactly one/);
  });

  it("when the template has two placeholders", async () => {
    await failsAndKeeps((f) => {
      writeFileSync(f.templatePath, `${template}${template}`);
    }, /exactly one/);
  });

  it("when the template cannot be read", async () => {
    await failsAndKeeps((f) => {
      rmSync(f.templatePath);
    }, /template/);
  });

  it("when the template has an address of another site in it", async () => {
    await failsAndKeeps((f) => {
      writeFileSync(
        f.templatePath,
        `${template}<script src="https://example.com/x.js"></script>`,
      );
    }, /outside address/);
  });

  it("when the site folder is missing", async () => {
    await failsAndKeeps((f) => {
      rmSync(f.siteDir, { recursive: true });
    }, /site folder/);
  });

  it("when the site folder has no index.html", async () => {
    await failsAndKeeps((f) => {
      rmSync(join(f.siteDir, "index.html"));
    }, /index\.html/);
  });

  it.each(["listen.wav", "item.html"])(
    "when the site folder already has a %s, which the build would overwrite",
    async (name) => {
      await failsAndKeeps(
        (f) => {
          writeFileSync(join(f.siteDir, name), "x");
        },
        new RegExp(name.replace(".", "\\.")),
      );
    },
  );

  it.each([
    ["a listen of 0 seconds", { listenSeconds: 0 }],
    ["a listen of a negative length", { listenSeconds: -5 }],
    ["an item clip of 0 seconds", { itemSeconds: 0 }],
    ["an item clip over 20 minutes", { itemSeconds: 1201 }],
    ["a length that is not a number", { itemSeconds: Number.NaN }],
  ])("for %s", async (_name, change) => {
    const f = fixture();
    await build(f.options);
    const before = snapshot(f.outDir);
    await expect(build({ ...f.options, ...change })).rejects.toThrow(
      /length of the sound/,
    );
    expect(snapshot(f.outDir)).toEqual(before);
    expect(neighbours()).toEqual(["dist"]);
  });

  it("and a first build that fails leaves no output at all", async () => {
    const f = fixture();
    writeFileSync(f.templatePath, "no placeholder");
    await expect(build(f.options)).rejects.toThrow(/exactly one/);
    expect(neighbours()).toEqual([]);
  });
});
