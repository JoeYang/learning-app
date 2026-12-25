/**
 * Writes the folder of each lab of the course from its source. A lab is two files, its manifest
 * and its page. As `build-item` does for a deck, it writes into a temporary folder beside the
 * item (inside `content/`, where the checker finds the topics), runs the app's checker on it,
 * and only then puts it in place of the old folder. It refuses a folder that holds any other
 * file. Run it with `npx tsx content/src/buy-side-desk/write-lab.ts`; it exits 1 when a lab
 * fails the check, and that lab's folder is left as it was.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkItem, type CheckResult } from "@joes-learning-app/kits";
import { CLOSE_LAB } from "../buy-side-desk-lab-close";
import { TICKET_LAB } from "../buy-side-desk-lab-ticket";
import { labFiles } from "./lab-page";
import type { Lab } from "./lab-types";

/** The labs that the course has, in the order of the topic. */
export const LABS: readonly Lab[] = [TICKET_LAB, CLOSE_LAB];

/** Where a line of the command goes: a test passes its own. */
interface Io {
  out(line: string): void;
  err(line: string): void;
}

const codeOf = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error
    ? error.code
    : undefined;

/** A folder with a file that this writer does not write is not the lab's to replace. */
async function refuseOtherFiles(
  out: string,
  written: readonly string[],
): Promise<void> {
  let names: string[];
  try {
    names = await readdir(out);
  } catch (error) {
    if (codeOf(error) === "ENOENT") return;
    throw error;
  }
  const others = names.filter((name) => !written.includes(name));
  if (others.length > 0) {
    throw new Error(`${out} also holds ${others.join(", ")}: not written`);
  }
}

/** The new folder in place of the old: the old is moved aside first, and back if the move fails. */
async function swap(temp: string, out: string): Promise<void> {
  const aside = `${out}.old-${randomUUID().slice(0, 8)}`;
  let moved = false;
  try {
    await rename(out, aside);
    moved = true;
  } catch (error) {
    if (codeOf(error) !== "ENOENT") throw error;
  }
  try {
    await rename(temp, out);
  } catch (error) {
    if (moved) await rename(aside, out).catch(() => undefined);
    throw error;
  }
  if (moved) await rm(aside, { recursive: true, force: true });
}

/** Writes one lab's folder inside `content`. With problems, nothing is changed. */
export async function writeLab(
  lab: Lab,
  content: string,
): Promise<{ out: string; problems: CheckResult["problems"] }> {
  const out = join(content, lab.id);
  const files = Object.entries(labFiles(lab));
  await refuseOtherFiles(
    out,
    files.map(([name]) => name),
  );
  const temp = `${out}.tmp-${randomUUID().slice(0, 8)}`;
  await mkdir(temp);
  try {
    for (const [name, text] of files) {
      await writeFile(join(temp, name), text);
    }
    const { ok, problems } = await checkItem(temp);
    if (ok) await swap(temp, out);
    return { out, problems };
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

/** Writes every lab, one line each. False when a lab failed its check. */
export async function writeLabs(
  labs: readonly Lab[],
  content: string,
  io: Io,
): Promise<boolean> {
  let all = true;
  for (const lab of labs) {
    const { out, problems } = await writeLab(lab, content);
    if (problems.length === 0) {
      io.out(`write-lab: ${out}: written and checked`);
      continue;
    }
    all = false;
    for (const p of problems) io.err(`FAIL ${p.check}: ${p.message}`);
  }
  return all;
}

const started = process.argv[1];
if (started !== undefined && import.meta.url === pathToFileURL(started).href) {
  const content = fileURLToPath(new URL("../..", import.meta.url));
  const io = { out: console.log, err: console.error };
  if (!(await writeLabs(LABS, content, io))) process.exitCode = 1;
}
