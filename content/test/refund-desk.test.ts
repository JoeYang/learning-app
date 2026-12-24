import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { listSnippets } from "@joes-learning-app/kits";
import { describe, expect, it } from "vitest";

/**
 * The program that session 11 of the workflow agents course quotes. The slides show only its
 * regions, so what a slide says the code does is run here.
 */
const DESK = join(
  import.meta.dirname,
  "../src/workflow-agents/refund_desk_phone.py",
);

const run = promisify(execFile);

/** Runs `python3 -I` and answers what it printed. A missing python3 fails the test. */
async function python(args: readonly string[]): Promise<string> {
  try {
    const { stdout } = await run("python3", ["-I", "-B", ...args], {
      timeout: 30_000,
    });
    return stdout;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(
        "python3 is not installed. These tests run the course's Python program and cannot be skipped.",
        { cause: error },
      );
    }
    throw error;
  }
}

describe("the refund desk file", () => {
  it("compiles", async () => {
    const compile =
      "import sys; compile(open(sys.argv[1], encoding='utf-8').read(), sys.argv[1], 'exec')";
    await expect(python(["-c", compile, DESK])).resolves.toBe("");
  });

  it("has the regions that the slides quote", () => {
    expect(listSnippets(DESK).map((s) => s.name)).toEqual([
      "ask",
      "ticket-order",
      "gate",
      "doors",
      "breakers",
      "outcome",
    ]);
  });
});
