import {
  mkdir,
  mkdtemp,
  realpath,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveItemFolder } from "./item-folder";
import { failureOf } from "./testing/harness";
import type { Paths } from "./types";

let root: string;
let outside: string;
let paths: Paths;
beforeEach(async () => {
  // Resolved first: on some systems the temporary folder is itself a link.
  root = await realpath(await mkdtemp(join(tmpdir(), "study-folder-")));
  outside = await realpath(await mkdtemp(join(tmpdir(), "study-outside-")));
  await mkdir(join(root, "content", "java-observer-1"), { recursive: true });
  paths = {
    repoRoot: root,
    resultsFile: join(root, "results", "events.jsonl"),
    contentDir: join(root, "content"),
    sessionFile: join(root, "session.json"),
  };
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(outside, { recursive: true, force: true });
});

describe("resolveItemFolder", () => {
  it("accepts a folder directly inside content/, given relative to the repo root", async () => {
    expect(await resolveItemFolder(paths, "content/java-observer-1")).toBe(
      join(root, "content", "java-observer-1"),
    );
  });

  it("accepts the same folder with a trailing slash, a dot segment, or as an absolute path", async () => {
    const real = join(root, "content", "java-observer-1");
    expect(await resolveItemFolder(paths, "content/java-observer-1/")).toBe(
      real,
    );
    expect(await resolveItemFolder(paths, "./content/./java-observer-1")).toBe(
      real,
    );
    expect(await resolveItemFolder(paths, real)).toBe(real);
  });

  it("accepts a link inside content/ that leads to another folder of content/", async () => {
    await mkdir(join(root, "content", "other"));
    await symlink(
      join(root, "content", "other"),
      join(root, "content", "alias"),
    );
    expect(await resolveItemFolder(paths, "content/alias")).toBe(
      join(root, "content", "other"),
    );
  });

  it.each([
    ["..", "content/../"],
    ["a path that climbs out and back", "content/../content/../.."],
    ["the repo root", "."],
    ["content/ itself", "content"],
    ["an empty path", ""],
    ["a folder two levels down", "content/java-observer-1/sub"],
  ])("refuses %s", async (_name, folder) => {
    await mkdir(join(root, "content", "java-observer-1", "sub"), {
      recursive: true,
    });
    const error = await failureOf(resolveItemFolder(paths, folder));
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain("directly inside content/");
  });

  it("refuses an absolute path elsewhere, and says nothing of what is there", async () => {
    await writeFile(join(outside, "secret.txt"), "x");
    const error = await failureOf(resolveItemFolder(paths, outside));
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain("directly inside content/");
    expect(error.message).not.toContain(outside);
  });

  it("refuses a link that leads out of content/", async () => {
    await symlink(outside, join(root, "content", "evil"));
    const error = await failureOf(resolveItemFolder(paths, "content/evil"));
    expect(error.kind).toBe("rejected");
  });

  it("refuses a folder of content/ that is a link to the repo root", async () => {
    await symlink(root, join(root, "content", "up"));
    expect((await failureOf(resolveItemFolder(paths, "content/up"))).kind).toBe(
      "rejected",
    );
  });

  it("says not found for a folder that is not there", async () => {
    const error = await failureOf(resolveItemFolder(paths, "content/nope"));
    expect(error.kind).toBe("not-found");
    expect(error.message).toContain("content/nope");
  });

  it("refuses a file in place of a folder", async () => {
    await writeFile(join(root, "content", "file.txt"), "x");
    const error = await failureOf(resolveItemFolder(paths, "content/file.txt"));
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain("not a folder");
  });

  it("says not found when there is no content/ at all", async () => {
    await rm(join(root, "content"), { recursive: true });
    const error = await failureOf(resolveItemFolder(paths, "content/x"));
    expect(error.kind).toBe("not-found");
  });
});
