/**
 * Writes the folder of the closing quiz from its source. A quiz is one file, its manifest: it is
 * written into a temporary folder inside `content/` (where the checker finds the topics), checked
 * by the app's checker, and only then moved into place. It refuses a folder that holds any other
 * file. Run it with `npx tsx content/src/buy-side-desk/write-quiz.ts`; it exits 1 and changes
 * nothing when the check fails.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { checkItem } from "@joes-learning-app/kits";
import { QUIZ, quizFiles } from "../buy-side-desk-quiz";

const out = fileURLToPath(new URL(`../../${QUIZ.id}`, import.meta.url));
const temp = `${out}.tmp-${randomUUID().slice(0, 8)}`;

await mkdir(out, { recursive: true });
const others = (await readdir(out)).filter((name) => name !== "manifest.json");
if (others.length > 0) {
  throw new Error(`${out} also holds ${others.join(", ")}: not written`);
}
await mkdir(temp);
try {
  await writeFile(`${temp}/manifest.json`, quizFiles()["manifest.json"]);
  const result = await checkItem(temp);
  if (result.ok) {
    await rename(`${temp}/manifest.json`, `${out}/manifest.json`);
    console.log(`write-quiz: ${out}: written and checked`);
  } else {
    for (const p of result.problems)
      console.error(`FAIL ${p.check}: ${p.message}`);
    process.exitCode = 1;
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
