import { execFile } from "node:child_process";
import {
  chmod,
  mkdir,
  mkdtemp,
  open,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readRegularFile } from "./safe-read";
import { failureOf } from "./testing/harness";

const run = promisify(execFile);

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "study-safe-read-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const read = (file: string, maxBytes = 1000) =>
  readRegularFile({ file, what: "the file", maxBytes, limit: "1000 bytes" });

describe("readRegularFile", () => {
  it("reads the bytes of a plain file, exactly", async () => {
    const bytes = Buffer.from([0, 1, 2, 255, 13, 10, 45]);
    await writeFile(join(dir, "a.bin"), bytes);
    expect((await read(join(dir, "a.bin"))).bytes.equals(bytes)).toBe(true);
  });

  it("answers the permission bits of the open file", async () => {
    await writeFile(join(dir, "private"), "x", { mode: 0o600 });
    await chmod(join(dir, "private"), 0o600);
    expect((await read(join(dir, "private"))).mode).toBe(0o600);
  });

  it("reads a file that is exactly the most, and an empty one", async () => {
    await writeFile(join(dir, "full"), "x".repeat(1000));
    expect((await read(join(dir, "full"))).bytes.length).toBe(1000);
    await writeFile(join(dir, "empty"), "");
    expect((await read(join(dir, "empty"))).bytes.length).toBe(0);
  });

  it("refuses a file that is over the most, before it reads it", async () => {
    const handle = await open(join(dir, "big"), "w");
    await handle.truncate(1001);
    await handle.close();
    const error = await failureOf(read(join(dir, "big")));
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain("the file");
    expect(error.message).toContain("1000 bytes");
  });

  it("says not found for a file that is missing", async () => {
    const error = await failureOf(read(join(dir, "missing")));
    expect(error.kind).toBe("not-found");
    expect(error.message).toContain("the file");
  });

  it("refuses a link, so that a file cannot be swapped for one that leads elsewhere", async () => {
    await writeFile(join(dir, "real"), "x");
    await symlink(join(dir, "real"), join(dir, "link"));
    const error = await failureOf(read(join(dir, "link")));
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain("link");
  });

  it("refuses a link to a device that never ends, without reading it", async () => {
    await symlink("/dev/zero", join(dir, "zero"));
    const error = await failureOf(read(join(dir, "zero")));
    expect(error.kind).toBe("rejected");
  });

  it("refuses a folder", async () => {
    await mkdir(join(dir, "folder"));
    const error = await failureOf(read(join(dir, "folder")));
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain("plain file");
  });

  it("refuses a named pipe, in place of waiting for ever for a writer", async () => {
    await run("mkfifo", [join(dir, "pipe")]);
    const error = await failureOf(read(join(dir, "pipe")));
    expect(error.kind).toBe("rejected");
    expect(error.message).toContain("plain file");
  });

  it("never repeats the path in a message: it names the file by what it is", async () => {
    const error = await failureOf(read(join(dir, "missing")));
    expect(error.message).not.toContain(dir);
  });
});
