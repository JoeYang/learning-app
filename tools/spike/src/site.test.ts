import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "./build";

// The real files of the spike, built with the real lengths: what the deploy would publish.
const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
let work: string;
let out: string;
let files: readonly string[];

beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), "spike-site-"));
  out = join(work, "dist");
  files = (
    await build({
      siteDir: join(here, "site"),
      template: join(here, "item.template.html"),
      outDir: out,
    })
  ).files;
});

afterAll(() => {
  rmSync(work, { recursive: true, force: true });
});

const read = (name: string) => readFileSync(join(out, name), "utf8");

/** The list of files that sw.js keeps, read from its text. */
function workerList(): string[] {
  const found = /var FILES = (\[[^\]]*\]);/.exec(read("sw.js"));
  expect(found).not.toBeNull();
  // Prettier puts a comma after the last name, which JSON does not allow.
  const json = (found?.[1] ?? "[]").replace(/,\s*\]$/, "]");
  return JSON.parse(json) as string[];
}

describe("the spike as it is built", () => {
  it("has an item of one file, 5 to 20 MB, with no outside address", () => {
    const bytes = statSync(join(out, "item.html")).size;
    expect(bytes).toBeGreaterThanOrEqual(5 * 1024 * 1024);
    expect(bytes).toBeLessThanOrEqual(20 * 1000 * 1000);
    expect(read("item.html")).not.toMatch(/https?:\/\//i);
    expect(read("item.html")).toContain("data:audio/wav;base64,UklGR");
  });

  it("has a listen of 3 minutes", () => {
    expect(statSync(join(out, "listen.wav")).size).toBe(44 + 180 * 8000);
  });

  it("has a service worker whose list of files is the files that the build writes", () => {
    const written = files.filter((name) => name !== "sw.js");
    expect([...workerList()].sort()).toEqual([...written].sort());
  });

  it("has a page that loads only files that the worker keeps", () => {
    const kept = new Set(["sw.js", ...workerList()]);
    const used = [
      ...read("index.html").matchAll(/(?:src|href)="([^"]+)"/g),
    ].map((found) => found[1] ?? "");
    expect(used).toContain("spike.js");
    for (const name of used) {
      expect(kept.has(name)).toBe(true);
    }
  });

  it("has a page and a worker that name no outside address", () => {
    for (const name of files.filter((one) => /\.(html|js|json)$/.test(one))) {
      if (name !== "item.html") {
        expect(read(name), name).not.toMatch(/https?:\/\//i);
      }
    }
  });
});
