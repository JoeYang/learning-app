import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

/*
 * The files that tell Claude Code about the server and the hook: `.mcp.json` and
 * `.claude/settings.json`. Both are committed, so neither may hold a secret, and every path that
 * they name must be in the repo.
 */

const repoRoot = resolve(import.meta.dirname, "..", "..", "..");

const read = (file: string): unknown =>
  JSON.parse(readFileSync(join(repoRoot, file), "utf8")) as unknown;

const mcpSchema = z.object({
  mcpServers: z.record(
    z.string(),
    z.object({
      type: z.string(),
      command: z.string(),
      args: z.array(z.string()),
      env: z.record(z.string(), z.string()),
    }),
  ),
});

const settingsSchema = z.object({
  enabledMcpjsonServers: z.array(z.string()),
  hooks: z.object({
    SessionStart: z.array(
      z.object({
        matcher: z.string(),
        hooks: z.array(
          z.object({
            type: z.string(),
            command: z.string(),
            timeout: z.number(),
          }),
        ),
      }),
    ),
  }),
});

const mcp = mcpSchema.parse(read(".mcp.json"));
const settings = settingsSchema.parse(read(".claude/settings.json"));

/** Every string that a JSON value holds, keys excluded. */
function strings(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(strings);
  }
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap(strings);
  }
  return [];
}

/** A path as `.mcp.json` writes it, `${CLAUDE_PROJECT_DIR:-.}/x`, made into a path in the repo. */
const inRepo = (text: string): string =>
  join(repoRoot, text.replace("${CLAUDE_PROJECT_DIR:-.}/", ""));

describe(".mcp.json", () => {
  const study = mcp.mcpServers.study;

  it("registers one server, named study, that runs over stdio", () => {
    expect(Object.keys(mcp.mcpServers)).toEqual(["study"]);
    expect(study?.type).toBe("stdio");
  });

  it("runs main.ts with the tsx of this repo, and both files are there", () => {
    expect(study?.command).toBe(
      "${CLAUDE_PROJECT_DIR:-.}/node_modules/.bin/tsx",
    );
    expect(study?.args).toEqual([
      "${CLAUDE_PROJECT_DIR:-.}/packages/mcp/src/main.ts",
    ]);
    expect(existsSync(inRepo(study?.args[0] ?? ""))).toBe(true);
    // tsx is a dependency of the repo, so that it is in node_modules after `npm ci`.
    const root = read("package.json") as {
      devDependencies: Record<string, string>;
    };
    expect(root.devDependencies.tsx).toBeDefined();
  });

  it("gives the server the token and the session file by reference to the environment, never by value", () => {
    expect(study?.env).toEqual({
      STUDY_OWNER_TOKEN: "${STUDY_OWNER_TOKEN:-}",
      STUDY_SESSION_FILE: "${STUDY_SESSION_FILE:-}",
    });
  });
});

describe(".claude/settings.json", () => {
  const [group] = settings.hooks.SessionStart;
  const [hook] = group?.hooks ?? [];

  it("approves the study server, so that Claude Code does not ask", () => {
    expect(settings.enabledMcpjsonServers).toEqual(["study"]);
  });

  it("has one SessionStart hook, for a fresh start only", () => {
    expect(settings.hooks.SessionStart).toHaveLength(1);
    expect(group?.matcher).toBe("startup");
    expect(group?.hooks).toHaveLength(1);
    expect(hook?.type).toBe("command");
  });

  it("runs session-start.ts with the tsx of this repo, and both files are there", () => {
    const command = hook?.command ?? "";
    expect(command).toContain("session-start.ts");
    expect(command).toContain('"$CLAUDE_PROJECT_DIR"/node_modules/.bin/tsx');
    expect(command).toContain(
      '"$CLAUDE_PROJECT_DIR"/packages/mcp/src/cli/session-start.ts',
    );
    expect(
      existsSync(join(repoRoot, "packages/mcp/src/cli/session-start.ts")),
    ).toBe(true);
    expect(existsSync(join(repoRoot, "node_modules/.bin/tsx"))).toBe(true);
  });

  it("has a short timeout, in seconds, a little over the five of the hook itself", () => {
    expect(hook?.timeout).toBeGreaterThan(5);
    expect(hook?.timeout).toBeLessThanOrEqual(15);
  });
});

describe("neither file holds a secret", () => {
  const all = [
    ...strings(read(".mcp.json")),
    ...strings(read(".claude/settings.json")),
  ];

  it("has no long run of token characters, no key and no value for the token", () => {
    for (const text of all) {
      expect(text).not.toMatch(/[A-Za-z0-9_-]{32,}/);
      expect(text).not.toContain("-----BEGIN");
    }
    for (const value of Object.values(mcp.mcpServers.study?.env ?? {})) {
      expect(value).toMatch(/^\$\{[A-Z_]+:-\}$/);
    }
  });

  it("does not name the owner-token file or the passcode file", () => {
    for (const text of all) {
      expect(text).not.toContain(".deploy");
      expect(text).not.toMatch(/passcode/i);
    }
  });
});

describe("git", () => {
  const git = (...args: string[]): string =>
    execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" });

  it("tracks .claude/settings.json, and nothing of .claude/worktrees or the local settings", () => {
    const tracked = git("ls-files", ".claude").split("\n").filter(Boolean);
    expect(tracked).toContain(".claude/settings.json");
    expect(
      tracked.filter((file) => file.startsWith(".claude/worktrees/")),
    ).toEqual([]);
    expect(tracked).not.toContain(".claude/settings.local.json");
  });

  it("does not ignore .claude/settings.json or .mcp.json, and does ignore the local settings", () => {
    const ignored = (file: string): boolean => {
      try {
        git("check-ignore", "-q", file);
        return true;
      } catch {
        return false;
      }
    };
    expect(ignored(".claude/settings.json")).toBe(false);
    expect(ignored(".mcp.json")).toBe(false);
    expect(ignored(".claude/settings.local.json")).toBe(true);
    expect(ignored(".deploy/owner-token")).toBe(true);
  });
});
