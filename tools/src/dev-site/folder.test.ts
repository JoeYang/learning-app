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
import { StudyError } from "@joes-learning-app/mcp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { codeOf, itemFolder } from "./folder";

let root: string;
let content: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "dev-site-folder-"));
  content = join(root, "content");
  await mkdir(join(content, "a-1"), { recursive: true });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const failureOf = async (work: Promise<unknown>): Promise<StudyError> => {
  const error = await work.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(StudyError);
  return error as StudyError;
};

describe("itemFolder", () => {
  it("gives the real folder content/<id>", async () => {
    expect(await itemFolder(content, "a-1")).toBe(
      join(await realpath(content), "a-1"),
    );
  });

  it("refuses a folder that is not there", async () => {
    expect((await failureOf(itemFolder(content, "b-1"))).kind).toBe(
      "not-found",
    );
  });

  it("refuses a file in place of a folder", async () => {
    await writeFile(join(content, "b-1"), "a file");
    expect((await failureOf(itemFolder(content, "b-1"))).kind).toBe("rejected");
  });

  it("refuses a link to a folder outside content/", async () => {
    await mkdir(join(root, "outside"));
    await symlink(join(root, "outside"), join(content, "b-1"));
    expect((await failureOf(itemFolder(content, "b-1"))).kind).toBe("rejected");
  });

  it("refuses a link to another folder of content/, which a plain resolve would accept", async () => {
    await symlink(join(content, "a-1"), join(content, "b-1"));
    const error = await failureOf(itemFolder(content, "b-1"));
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain("link");
  });

  it("refuses a name that leaves content/", async () => {
    await mkdir(join(root, "other"));
    expect((await failureOf(itemFolder(content, "../other"))).kind).toBe(
      "rejected",
    );
  });

  it("refuses when content/ is missing", async () => {
    await rm(content, { recursive: true });
    expect((await failureOf(itemFolder(content, "a-1"))).kind).toBe(
      "not-found",
    );
  });
});

describe("codeOf", () => {
  it("reads the code of a failed call, and says unknown for anything else", () => {
    expect(codeOf(Object.assign(new Error("x"), { code: "ENOENT" }))).toBe(
      "ENOENT",
    );
    expect(codeOf(new Error("x"))).toBe("unknown");
    expect(codeOf(null)).toBe("unknown");
  });
});
