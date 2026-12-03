import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { ChildProcess, SpawnOptions } from "node:child_process";
import { describe, expect, it, vi } from "vitest";
import {
  CommandFailed,
  DeployError,
  createRunner,
  tail,
  type Spawn,
} from "./run";

interface Plan {
  readonly stdout?: string;
  readonly stderr?: string;
  readonly code?: number | null;
  readonly signal?: string | null;
  /** Emit an 'error' event instead of finishing. */
  readonly error?: NodeJS.ErrnoException;
  /** Print this to stdout in chunks of this many characters. */
  readonly bursts?: readonly string[];
}

interface Started {
  command: string;
  args: readonly string[];
  options: SpawnOptions;
  kill: ReturnType<typeof vi.fn>;
}

/** A `spawn` that starts nothing: it plays `plan` and writes down how it was called. */
function fakeSpawn(plan: Plan): { spawn: Spawn; started: Started[] } {
  const started: Started[] = [];
  const spawn: Spawn = (command, args, options) => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: vi.fn(),
    });
    started.push({ command, args, options, kill: child.kill });
    setImmediate(() => {
      if (plan.error !== undefined) {
        child.emit("error", plan.error);
        return;
      }
      for (const burst of plan.bursts ?? []) {
        child.stdout.write(burst);
      }
      child.stdout.write(plan.stdout ?? "");
      child.stderr.write(plan.stderr ?? "");
      setImmediate(() => {
        child.emit(
          "close",
          plan.code === undefined ? 0 : plan.code,
          plan.signal ?? null,
        );
      });
    });
    return child as unknown as ChildProcess;
  };
  return { spawn, started };
}

describe("the real runner (with a fake spawn)", () => {
  it("answers what the program printed on stdout", async () => {
    const { spawn } = fakeSpawn({ stdout: "hello\n", stderr: "noise" });
    await expect(createRunner({ spawn })("echo", ["hello"])).resolves.toBe(
      "hello\n",
    );
  });

  it("starts the program with no shell, the terminal's stdin, and the given folder", async () => {
    const { spawn, started } = fakeSpawn({});
    await createRunner({ spawn, cwd: "/work" })("aws", ["s3", "ls"]);
    expect(started).toHaveLength(1);
    expect(started[0]?.command).toBe("aws");
    expect(started[0]?.args).toEqual(["s3", "ls"]);
    expect(started[0]?.options.shell).toBe(false);
    expect(started[0]?.options.stdio).toEqual(["inherit", "pipe", "pipe"]);
    expect(started[0]?.options.cwd).toBe("/work");
  });

  it("does not let an argument reach a shell: a hostile one stays one argument", async () => {
    const { spawn, started } = fakeSpawn({});
    await createRunner({ spawn })("aws", ["--profile", "x; rm -rf ~ $(id)"]);
    expect(started[0]?.args).toEqual(["--profile", "x; rm -rf ~ $(id)"]);
    expect(started[0]?.options.shell).toBe(false);
  });

  it("gives the program exactly the environment it is given, without empty entries", async () => {
    const { spawn, started } = fakeSpawn({});
    await createRunner({ spawn })("terraform", ["plan"], {
      PATH: "/bin",
      AWS_REGION: "ap-southeast-2",
      GONE: undefined,
    });
    expect(started[0]?.options.env).toEqual({
      PATH: "/bin",
      AWS_REGION: "ap-southeast-2",
    });
  });

  it("gives the program this process's environment when none is given", async () => {
    const { spawn, started } = fakeSpawn({});
    await createRunner({ spawn })("true", []);
    expect(started[0]?.options.env).toEqual(
      Object.fromEntries(
        Object.entries(process.env).filter(([, text]) => text !== undefined),
      ),
    );
  });

  it("throws CommandFailed with the program's stderr when it exits non-zero", async () => {
    const { spawn } = fakeSpawn({
      stdout: "partial",
      stderr: "AccessDenied: not allowed\n",
      code: 254,
    });
    const failure = await createRunner({ spawn })("aws", ["s3", "ls"]).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(CommandFailed);
    const failed = failure as CommandFailed;
    expect(failed.message).toContain("AccessDenied: not allowed");
    expect(failed.message).toContain("aws s3 ls");
    expect(failed.message).toContain("exit 254");
    expect(failed.stderr).toBe("AccessDenied: not allowed\n");
    expect(failed.stdout).toBe("partial");
    expect(failed.code).toBe(254);
  });

  it("falls back to stdout when stderr is empty, as a test runner prints its failures", async () => {
    const { spawn } = fakeSpawn({ stdout: "FAIL 2 tests", code: 1 });
    await expect(createRunner({ spawn })("npm", ["test"])).rejects.toThrow(
      /FAIL 2 tests/,
    );
  });

  it("says that a missing program is missing, as a CommandFailed", async () => {
    const error = Object.assign(new Error("spawn terraform ENOENT"), {
      code: "ENOENT",
    });
    const { spawn } = fakeSpawn({ error });
    const failure = await createRunner({ spawn })("terraform", ["init"]).catch(
      (caught: unknown) => caught,
    );
    expect(failure).toBeInstanceOf(CommandFailed);
    expect((failure as CommandFailed).message).toBe(
      'the program "terraform" was not found: install it and try again',
    );
  });

  it("turns a spawn that throws into a CommandFailed, too", async () => {
    const spawn: Spawn = () => {
      throw Object.assign(new Error("EACCES: permission denied"), {
        code: "EACCES",
      });
    };
    await expect(createRunner({ spawn })("aws", [])).rejects.toThrow(
      /could not start: EACCES: permission denied/,
    );
  });

  it("reports a program that a signal stopped", async () => {
    const { spawn } = fakeSpawn({ code: null, signal: "SIGKILL" });
    const failure = await createRunner({ spawn })("aws", []).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(CommandFailed);
    expect((failure as CommandFailed).code).toBe("SIGKILL");
  });

  it("stops a program that prints more than the limit, and says so", async () => {
    const { spawn, started } = fakeSpawn({
      bursts: ["x".repeat(600), "y".repeat(600)],
    });
    await expect(
      createRunner({ spawn, maxOutput: 1000 })("terraform", ["plan"]),
    ).rejects.toThrow(/printed more than 1000 bytes/);
    expect(started[0]?.kill).toHaveBeenCalledTimes(1);
  });

  it("settles once: an error that is followed by a close changes nothing", async () => {
    const spawn: Spawn = () => {
      const child = Object.assign(new EventEmitter(), {
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        kill: vi.fn(),
      });
      setImmediate(() => {
        child.emit("error", new Error("boom"));
        child.emit("close", 0, null);
      });
      return child as unknown as ChildProcess;
    };
    await expect(createRunner({ spawn })("aws", [])).rejects.toThrow(/boom/);
  });
});

describe("CommandFailed", () => {
  it("says the command, the exit code and the end of stderr", () => {
    const error = new CommandFailed("aws", ["s3", "ls"], {
      stderr: "AccessDenied\n",
      code: 254,
    });
    expect(error.message).toBe("aws s3 ls failed (exit 254): AccessDenied");
    expect(error.stderr).toBe("AccessDenied\n");
    expect(error.code).toBe(254);
  });

  it("falls back to stdout when stderr is empty, as a test runner prints its failures", () => {
    const error = new CommandFailed("npm", ["test"], {
      stdout: "FAIL 2 tests",
      code: 1,
    });
    expect(error.message).toContain("FAIL 2 tests");
  });

  it("takes the message it is given, and has no code when it has none", () => {
    const error = new CommandFailed("aws", [], {}, "the program was not found");
    expect(error.message).toBe("the program was not found");
    expect(error.code).toBeNull();
  });

  it("is an Error, so that a caller can tell it from a fault of its own", () => {
    const error = new CommandFailed("aws", [], { code: 1 });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("CommandFailed");
  });
});

describe("tail", () => {
  it("keeps a short text whole, without its blank ends", () => {
    expect(tail("  one line\n")).toBe("one line");
  });

  it("keeps only the end of a long text, where a program says why it stopped", () => {
    const shown = tail(`${"a".repeat(5000)}THE REASON`);
    expect(shown.endsWith("THE REASON")).toBe(true);
    expect(shown.length).toBeLessThan(1600);
    expect(shown.startsWith("…")).toBe(true);
  });
});

describe("DeployError", () => {
  it("names the step that stopped", () => {
    const error = new DeployError("terraform", "the plan failed");
    expect(error.step).toBe("terraform");
    expect(error.message).toBe("terraform: the plan failed");
    expect(error).toBeInstanceOf(Error);
  });
});
