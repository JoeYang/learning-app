import { describe, expect, it } from "vitest";
import { execRun } from "./edge-tts";

const node = process.execPath;

describe("execRun: the real runner", () => {
  it("answers the exit code and the stderr of a program", async () => {
    const good = await execRun(node, ["-e", "process.exitCode = 0"], {
      timeoutMs: 20_000,
    });
    expect(good).toMatchObject({ code: 0, timedOut: false });
    const bad = await execRun(
      node,
      ["-e", "console.error('bad'); process.exitCode = 3"],
      { timeoutMs: 20_000 },
    );
    expect(bad.code).toBe(3);
    expect(bad.timedOut).toBe(false);
    expect(bad.stderr).toContain("bad");
  });

  it("passes arguments as they are, with no shell to read them", async () => {
    const r = await execRun(
      node,
      [
        "-e",
        "process.exitCode = process.argv[1] === '$(x) && y' ? 0 : 5",
        "$(x) && y",
      ],
      { timeoutMs: 20_000 },
    );
    expect(r.code).toBe(0);
  });

  it("kills a program that runs past the timeout", async () => {
    const r = await execRun(node, ["-e", "setInterval(() => {}, 1000)"], {
      timeoutMs: 300,
    });
    expect(r.timedOut).toBe(true);
  });

  it("rejects with ENOENT for a program that is not there", async () => {
    await expect(
      execRun("no-such-program-for-edge-tts", [], { timeoutMs: 1000 }),
    ).rejects.toMatchObject({ code: "ENOENT" });
  });
});
