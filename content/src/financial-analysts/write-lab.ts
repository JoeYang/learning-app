/**
 * Writes the lab's folder, `content/financial-analysts-lab`, from its source. `build-item` builds
 * decks and listens only, so the lab has this writer. As `build-item` does, it writes into a
 * temporary folder beside the item (inside `content/`, where the checker finds the topics), runs
 * the app's checker on it, and only then puts it in place of the old folder. It refuses to
 * replace a folder that holds files but no manifest. Run it with
 * `npx tsx content/src/financial-analysts/write-lab.ts`; it exits 1 and changes nothing when the
 * check fails.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { checkItem } from "@joes-learning-app/kits";
import { LAB } from "../financial-analysts-lab";
import { labFiles } from "./lab-page";

const codeOf = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error
    ? error.code
    : undefined;

async function refuseToReplaceOther(out: string): Promise<void> {
  let names: string[];
  try {
    names = await readdir(out);
  } catch (error) {
    if (codeOf(error) === "ENOENT") return;
    throw error;
  }
  if (names.length > 0 && !names.includes("manifest.json")) {
    throw new Error(
      `${out} holds files but no manifest.json, so it is not the lab: not replaced`,
    );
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

const out = fileURLToPath(new URL(`../../${LAB.id}`, import.meta.url));
const temp = `${out}.tmp-${randomUUID().slice(0, 8)}`;
await refuseToReplaceOther(out);
await mkdir(temp);
try {
  for (const [name, text] of Object.entries(labFiles())) {
    await writeFile(`${temp}/${name}`, text);
  }
  const result = await checkItem(temp);
  if (!result.ok) {
    for (const p of result.problems)
      console.error(`FAIL ${p.check}: ${p.message}`);
    process.exitCode = 1;
  } else {
    await swap(temp, out);
    console.log(`write-lab: ${out}: written and checked`);
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
