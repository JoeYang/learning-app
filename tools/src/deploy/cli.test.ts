import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { createAsk, cli, type Actions } from "./cli";
import { DeployError } from "./run";

/** Every action, replaced by one that writes down how it was called. */
function pretend(overrides: Partial<Actions> = {}) {
  const seen: { action: string; options: Record<string, unknown> }[] = [];
  const note = (action: string) => (options: object) => {
    seen.push({ action, options: options as Record<string, unknown> });
    return Promise.resolve(undefined);
  };
  const actions: Actions = {
    deploy: note("deploy"),
    publish: note("publish"),
    setPasscode: note("set-passcode"),
    newKeys: note("new-keys"),
    newOwnerToken: note("new-owner-token"),
    ...overrides,
  };
  const out: string[] = [];
  const err: string[] = [];
  const go = (...argv: string[]) =>
    cli(argv, {
      root: "/repo",
      run: () => Promise.resolve(""),
      say: (line) => out.push(line),
      complain: (line) => err.push(line),
      ask: () => Promise.resolve("y"),
      base: { PATH: "/usr/bin" },
      actions,
    });
  return { go, seen, out, err };
}

describe("cli: the actions and their options", () => {
  it("deploys by default, and asks for the profile", async () => {
    const c = pretend();
    expect(await c.go("--profile", "deploy")).toBe(0);
    expect(c.seen).toHaveLength(1);
    expect(c.seen[0]?.action).toBe("deploy");
    expect(c.seen[0]?.options).toMatchObject({
      profile: "deploy",
      dryRun: false,
      yes: false,
      root: "/repo",
    });
    expect(c.seen[0]?.options.passcodeFile).toBeUndefined();
  });

  it("passes --dry-run, --yes and --passcode-file to the deploy", async () => {
    const c = pretend();
    await c.go(
      "--profile",
      "p",
      "--dry-run",
      "--yes",
      "--passcode-file",
      "x/pass.txt",
    );
    expect(c.seen[0]?.options).toMatchObject({
      profile: "p",
      dryRun: true,
      yes: true,
      passcodeFile: "x/pass.txt",
    });
  });

  it("takes the action before or after the options", async () => {
    const before = pretend();
    await before.go("deploy", "--profile", "p");
    const after = pretend();
    await after.go("--profile", "p", "deploy");
    expect(before.seen[0]?.action).toBe("deploy");
    expect(after.seen[0]?.action).toBe("deploy");
  });

  it("publishes", async () => {
    const c = pretend();
    expect(await c.go("publish", "--profile", "p", "--dry-run")).toBe(0);
    expect(c.seen[0]?.action).toBe("publish");
    expect(c.seen[0]?.options).toMatchObject({ profile: "p", dryRun: true });
  });

  it("sets the passcode from a file", async () => {
    const c = pretend();
    expect(
      await c.go("set-passcode", "private/pass.txt", "--profile", "p"),
    ).toBe(0);
    expect(c.seen[0]?.action).toBe("set-passcode");
    expect(c.seen[0]?.options).toMatchObject({
      profile: "p",
      file: "private/pass.txt",
      dryRun: false,
    });
  });

  it("makes new keys", async () => {
    const c = pretend();
    expect(await c.go("new-keys", "--profile", "p")).toBe(0);
    expect(c.seen[0]?.action).toBe("new-keys");
  });

  it("makes a new owner token, with the profile and the dry run, and nothing else", async () => {
    const c = pretend();
    expect(await c.go("new-owner-token", "--profile", "p", "--dry-run")).toBe(
      0,
    );
    expect(c.seen).toHaveLength(1);
    expect(c.seen[0]?.action).toBe("new-owner-token");
    expect(c.seen[0]?.options).toMatchObject({
      profile: "p",
      dryRun: true,
      root: "/repo",
    });
  });

  it("lists the new action in its usage", async () => {
    const c = pretend();
    expect(await c.go("--help")).toBe(0);
    expect(c.out.join("\n")).toContain(
      "npm run deploy -- new-owner-token --profile NAME [--dry-run]",
    );
  });

  it("gives the deploy a way to ask, and the terminal's environment", async () => {
    const c = pretend();
    await c.go("--profile", "p");
    const options = c.seen[0]?.options as {
      ask: () => Promise<string | null>;
      base: unknown;
    };
    await expect(options.ask()).resolves.toBe("y");
    expect(options.base).toEqual({ PATH: "/usr/bin" });
  });

  it("prints nothing of its own when an action succeeds", async () => {
    const c = pretend();
    await c.go("--profile", "p");
    expect(c.out).toEqual([]);
    expect(c.err).toEqual([]);
  });
});

describe("cli: exit codes", () => {
  it("is 1, with 'Stopped: ' and the reason on stderr, when the deploy stops", async () => {
    const c = pretend({
      deploy: () =>
        Promise.reject(
          new DeployError(
            "terraform",
            "stopped before applying; nothing was created.",
          ),
        ),
    });
    expect(await c.go("--profile", "p")).toBe(1);
    expect(c.err).toEqual([
      "Stopped: terraform: stopped before applying; nothing was created.",
    ]);
    expect(c.out).toEqual([]);
  });

  it("is 1 when any action stops", async () => {
    for (const argv of [
      ["publish", "--profile", "p"],
      ["set-passcode", "f.txt", "--profile", "p"],
      ["new-keys", "--profile", "p"],
      ["new-owner-token", "--profile", "p"],
    ]) {
      const stop = () => Promise.reject(new DeployError("x", "no"));
      const c = pretend({
        publish: stop,
        setPasscode: stop,
        newKeys: stop,
        newOwnerToken: stop,
      });
      expect(await c.go(...argv)).toBe(1);
      expect(c.err[0]).toBe("Stopped: x: no");
    }
  });

  it("is 1 for a fault of its own, with its message and no stack", async () => {
    const c = pretend({
      deploy: () => Promise.reject(new TypeError("cannot read x")),
    });
    expect(await c.go("--profile", "p")).toBe(1);
    expect(c.err).toEqual(["Stopped: unexpected error: cannot read x"]);
  });

  it("is 1 for something thrown that is not an error", async () => {
    // A promise rejected with a string is what this test is about, so the rule is off here.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    const c = pretend({ deploy: () => Promise.reject("a string") });
    expect(await c.go("--profile", "p")).toBe(1);
    expect(c.err).toEqual(["Stopped: unexpected error: a string"]);
  });

  it("is 0 for --help, and shows the usage on stdout", async () => {
    const c = pretend();
    expect(await c.go("--help")).toBe(0);
    expect(c.out.join("\n")).toContain("npm run deploy -- --profile NAME");
    expect(c.seen).toEqual([]);
  });

  it.each([
    ["no profile", []],
    ["an empty profile", ["--profile", ""]],
    ["a profile that is missing its value", ["--profile"]],
    ["a profile that is another option", ["--profile", "--dry-run"]],
    ["an unknown action", ["launch", "--profile", "p"]],
    ["an unknown option", ["--profile", "p", "--force"]],
    ["set-passcode without a file", ["set-passcode", "--profile", "p"]],
    [
      "set-passcode with two files",
      ["set-passcode", "a", "b", "--profile", "p"],
    ],
    ["a file given to deploy", ["deploy", "extra", "--profile", "p"]],
    ["--yes on publish", ["publish", "--yes", "--profile", "p"]],
    ["--yes on new-keys", ["new-keys", "--yes", "--profile", "p"]],
    [
      "--yes on new-owner-token",
      ["new-owner-token", "--yes", "--profile", "p"],
    ],
    [
      "--passcode-file on new-owner-token",
      ["new-owner-token", "--passcode-file", "g", "--profile", "p"],
    ],
    [
      "a file given to new-owner-token",
      ["new-owner-token", "extra", "--profile", "p"],
    ],
    ["new-owner-token without a profile", ["new-owner-token"]],
    [
      "--passcode-file on set-passcode",
      ["set-passcode", "f", "--passcode-file", "g", "--profile", "p"],
    ],
    [
      "--passcode-file on publish",
      ["publish", "--passcode-file", "g", "--profile", "p"],
    ],
  ])("is 2, with the usage on stderr, for %s", async (_name, argv) => {
    const c = pretend();
    expect(await c.go(...argv)).toBe(2);
    expect(c.seen).toEqual([]);
    expect(c.out).toEqual([]);
    expect(c.err.join("\n")).toContain("Usage:");
    expect(c.err.join("\n")).toContain(
      "npm run deploy -- publish --profile NAME",
    );
  });

  it("says what was wrong with a usage error, before the usage", async () => {
    const c = pretend();
    await c.go("--profile", "p", "--yes", "publish");
    expect(c.err[0]).toBe("--yes is only for the deploy.");
  });
});

describe("createAsk", () => {
  function streams() {
    const input = new PassThrough();
    const output = new PassThrough();
    let shown = "";
    output.on("data", (chunk: Buffer) => {
      shown += chunk.toString("utf8");
    });
    return { input, output, shown: () => shown };
  }

  it("shows the question, and answers what was typed", async () => {
    const s = streams();
    const pending = createAsk(s.input, s.output)("   Apply this plan? [y/N] ");
    s.input.write("yes\n");
    await expect(pending).resolves.toBe("yes");
    expect(s.shown()).toContain("Apply this plan? [y/N] ");
  });

  it("answers an empty string for an empty line", async () => {
    const s = streams();
    const pending = createAsk(s.input, s.output)("? ");
    s.input.write("\n");
    await expect(pending).resolves.toBe("");
  });

  it("answers null at the end of input, with nothing typed", async () => {
    const s = streams();
    const pending = createAsk(s.input, s.output)("? ");
    s.input.end();
    await expect(pending).resolves.toBeNull();
  });

  it("answers null at once when the input has already ended", async () => {
    const s = streams();
    s.input.end();
    await new Promise((resolve) => setImmediate(resolve));
    const ask = createAsk(s.input, s.output);
    await ask("first? ");
    await expect(ask("second? ")).resolves.toBeNull();
  });

  it("does not leave the input open for the process to wait on", async () => {
    const s = streams();
    const pending = createAsk(s.input, s.output)("? ");
    s.input.write("y\n");
    await pending;
    expect(s.input.listenerCount("data")).toBe(0);
    expect(s.input.listenerCount("keypress")).toBe(0);
  });
});
