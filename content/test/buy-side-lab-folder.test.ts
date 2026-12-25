import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { labFiles } from "../src/buy-side-desk/lab-page";
import { LABS, writeLab, writeLabs } from "../src/buy-side-desk/write-lab";
import { CLOSE_LAB } from "../src/buy-side-desk-lab-close";
import { TICKET_LAB } from "../src/buy-side-desk-lab-ticket";

/** The writer runs the app's checker, which starts Chromium. */
const TIMEOUT = 60_000;
/** The check refuses it: its first key points at no option. */
const BROKEN = {
  ...TICKET_LAB,
  steps: TICKET_LAB.steps.map((s, i) =>
    i === 0 ? { ...s, question: { ...s.question, answer: 9 } } : s,
  ),
};

const read = async (folder: string) =>
  Object.fromEntries(
    await Promise.all(
      (await readdir(folder))
        .sort()
        .map(
          async (name) =>
            [name, await readFile(join(folder, name), "utf8")] as const,
        ),
    ),
  );

describe.each(LABS.map((lab) => [lab.id, lab] as const))(
  "the folder of %s",
  (id, lab) => {
    it("is what the writer makes today, file by file", async () => {
      const folder = fileURLToPath(new URL(`../${id}`, import.meta.url));
      const files = labFiles(lab);
      const stale = "stale: run npx tsx content/src/buy-side-desk/write-lab.ts";
      const committed: Record<string, string> = await read(folder).catch(
        () => ({}),
      );
      expect(Object.keys(committed), stale).toEqual(Object.keys(files).sort());
      for (const [name, text] of Object.entries(files)) {
        expect(committed[name] === text, `${name} is ${stale}`).toBe(true);
      }
    });
  },
);

describe("the folder writer of a buy-side lab", { timeout: TIMEOUT }, () => {
  let content: string;
  let out: string;
  beforeEach(async () => {
    content = await mkdtemp(join(tmpdir(), "buy-side-lab-"));
    out = join(content, TICKET_LAB.id);
  });

  it("writes a lab, its two files and nothing else", async () => {
    expect(LABS).toEqual([TICKET_LAB, CLOSE_LAB]);
    await expect(writeLab(TICKET_LAB, content)).resolves.toEqual({
      out,
      problems: [],
    });
    expect(await read(out)).toEqual(labFiles(TICKET_LAB));
    expect(await readdir(content)).toEqual([TICKET_LAB.id]);
  });

  it("replaces a folder that it wrote before", async () => {
    await mkdir(out);
    await writeFile(join(out, "manifest.json"), "old");
    await writeFile(join(out, "index.html"), "old");
    await writeLab(TICKET_LAB, content);
    expect(await read(out)).toEqual(labFiles(TICKET_LAB));
    expect(await readdir(content)).toEqual([TICKET_LAB.id]);
  });

  it("refuses a folder that holds a file it did not write", async () => {
    await mkdir(out);
    await writeFile(join(out, "manifest.json"), "old");
    await writeFile(join(out, "notes.txt"), "mine");
    await expect(writeLab(TICKET_LAB, content)).rejects.toThrow(
      /also holds notes\.txt: not written/,
    );
    expect(await read(out)).toEqual({
      "manifest.json": "old",
      "notes.txt": "mine",
    });
    expect(await readdir(content)).toEqual([TICKET_LAB.id]);
  });

  it("leaves the old folder as it was when the check fails", async () => {
    await mkdir(out);
    await writeFile(join(out, "manifest.json"), "old");
    const { problems } = await writeLab(BROKEN, content);
    expect(problems.length).toBeGreaterThan(0);
    expect(await read(out)).toEqual({ "manifest.json": "old" });
    expect(await readdir(content)).toEqual([TICKET_LAB.id]);
  });

  it("changes nothing when the target is a file", async () => {
    await writeFile(out, "a file");
    await expect(writeLab(TICKET_LAB, content)).rejects.toThrow(/ENOTDIR/);
    expect(await readFile(out, "utf8")).toBe("a file");
    expect(await readdir(content)).toEqual([TICKET_LAB.id]);
  });

  it("fails when the content folder is not there", async () => {
    await expect(
      writeLab(TICKET_LAB, join(content, "missing")),
    ).rejects.toThrow(/ENOENT/);
  });

  it("prints one line a lab, and says whether all were written", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const io = {
      out: (line: string) => out.push(line),
      err: (line: string) => err.push(line),
    };
    await expect(writeLabs([TICKET_LAB], content, io)).resolves.toBe(true);
    expect(out).toEqual([
      `write-lab: ${join(content, TICKET_LAB.id)}: written and checked`,
    ]);
    expect(err).toEqual([]);
    await expect(writeLabs([BROKEN], content, io)).resolves.toBe(false);
    expect(out).toHaveLength(1);
    expect(err[0]).toMatch(/^FAIL /);
  });
});
