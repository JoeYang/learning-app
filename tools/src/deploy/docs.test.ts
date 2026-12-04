import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cli, type Actions } from "./cli";

// The docs name commands for the person to type. These tests keep every one of them real:
// a command that the deploy does not take, or a script that is not in package.json, fails.

const root = fileURLToPath(new URL("../../../", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");
const docs = ["docs/deploy.md", "README.md"];

/** Every `npm run deploy -- ...` in the docs, without its trailing comment. */
function deployCommands(): { file: string; argv: string[] }[] {
  return docs.flatMap((file) =>
    [...read(file).matchAll(/npm run deploy -- ([^`\n#]*)/g)].map((found) => ({
      file,
      argv: (found[1] ?? "").trim().split(/\s+/).filter(Boolean),
    })),
  );
}

describe("the commands in the docs", () => {
  const nothing = () => Promise.resolve(undefined);
  const actions: Actions = {
    deploy: nothing,
    publish: nothing,
    setPasscode: nothing,
    newKeys: nothing,
    newOwnerToken: nothing,
  };
  const parses = async (argv: string[]) => {
    const err: string[] = [];
    const code = await cli(argv, {
      root: "/repo",
      run: () => Promise.resolve(""),
      say: () => undefined,
      complain: (line) => err.push(line),
      ask: () => Promise.resolve("y"),
      actions,
    });
    return { code, err };
  };

  it("name the deploy command at least once in each doc that should", () => {
    const files = new Set(deployCommands().map((one) => one.file));
    expect(files).toEqual(new Set(docs));
  });

  it("are all commands that the deploy takes, with the options it has", async () => {
    const commands = deployCommands();
    expect(commands.length).toBeGreaterThanOrEqual(8);
    for (const { file, argv } of commands) {
      const { code, err } = await parses(argv);
      expect(
        code,
        `${file}: npm run deploy -- ${argv.join(" ")}\n${err.join("\n")}`,
      ).toBe(0);
    }
  });

  it("show the dry run and the real run, set-passcode, publish and new-keys", () => {
    const shown = deployCommands().map((one) => one.argv.join(" "));
    expect(shown).toContain("--profile deploy --dry-run");
    expect(shown).toContain("--profile deploy");
    expect(shown).toContain(
      "set-passcode .deploy/passcode.txt --profile deploy",
    );
    expect(shown).toContain("publish --profile deploy");
    expect(shown).toContain("new-keys --profile deploy");
    expect(shown).toContain("--help");
  });

  it("run npm scripts that the root package.json or a workspace has", () => {
    const manifests = [
      "package.json",
      ...["app", "api", "kits", "mcp", "schema"].map(
        (name) => `packages/${name}/package.json`,
      ),
      "tools/package.json",
    ];
    const scripts = manifests.flatMap((file) =>
      Object.keys(
        (JSON.parse(read(file)) as { scripts?: Record<string, string> })
          .scripts ?? {},
      ),
    );
    const named = docs.flatMap((file) =>
      [...read(file).matchAll(/npm run ([a-z][a-z0-9:-]*)/g)].map(
        (found) => found[1] ?? "",
      ),
    );
    expect(named.length).toBeGreaterThan(0);
    for (const name of named) {
      expect(scripts, `npm run ${name}`).toContain(name);
    }
  });

  it("tell the person the things that only they can run", () => {
    const text = read("docs/deploy.md");
    const person = text.slice(text.indexOf("## What only the person can run"));
    for (const wanted of [
      "aws sts get-caller-identity --profile deploy",
      "DeployRoleBoundary",
      "s3:PutObject",
      "first real deploy",
      "rm .deploy/passcode.txt",
      "iPhone",
    ]) {
      expect(person, wanted).toContain(wanted);
    }
  });

  it("are linked from the README", () => {
    expect(read("README.md")).toContain("(docs/deploy.md)");
  });
});
