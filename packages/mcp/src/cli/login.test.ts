import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readSession, writeSession } from "../session";
import { FakeApi } from "../testing/fake-api";
import { runLogin } from "../testing/run-login";
import type { LoginIo } from "./login";

let fake: FakeApi;
let dir: string;
let file: string;
beforeEach(async () => {
  fake = await FakeApi.start();
  dir = await mkdtemp(join(tmpdir(), "study-login-"));
  file = join(dir, "config", "joes-learning-app", "session.json");
});
afterEach(async () => {
  await fake.close();
  await rm(dir, { recursive: true, force: true });
});

/** Runs the command with a passcode on stdin, and the session file of this test. */
const run = (
  argv: string[],
  options: Partial<LoginIo> & { passcode?: string } = {},
) => runLogin({ passcode: fake.passcode, file }, argv, options);

const modeOf = async (path: string) => (await stat(path)).mode & 0o777;

describe("study-login", () => {
  it("signs in, saves the session with mode 0600 in a folder with mode 0700, and says where", async () => {
    const result = await run(["--site", fake.url]);
    expect(result.code).toBe(0);
    expect(result.out.join("\n")).toContain(`signed in to ${fake.url}`);
    expect(result.out.join("\n")).toContain(file);
    expect(await modeOf(file)).toBe(0o600);
    expect(await modeOf(join(dir, "config", "joes-learning-app"))).toBe(0o700);
    const session = await readSession(file);
    expect(session.site).toBe(fake.url);
    expect(session.cookies).toEqual({
      "CloudFront-Policy": fake.cookies["CloudFront-Policy"],
      "CloudFront-Signature": fake.cookies["CloudFront-Signature"],
      "CloudFront-Key-Pair-Id": fake.cookies["CloudFront-Key-Pair-Id"],
      "CloudFront-Hash-Algorithm": "SHA256",
    });
  });

  it("posts the passcode as the gate takes it, and never prints it or a cookie", async () => {
    const result = await run(["--site", fake.url]);
    const [request] = fake.requests;
    expect(request?.method).toBe("POST");
    expect(request?.path).toBe("/api/login");
    expect(request?.headers["content-type"]).toBe("application/json");
    expect(request?.headers.origin).toBe(fake.url);
    expect(request?.headers["x-amz-content-sha256"]).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.parse(request?.body ?? "")).toEqual({
      passcode: fake.passcode,
    });
    expect(request?.headers.cookie).toBeUndefined();
    expect(result.all).not.toContain(fake.passcode);
    for (const value of Object.values(fake.cookies)) {
      expect(result.all).not.toContain(value);
    }
  });

  it("uses the saved site when --site is not given", async () => {
    await run(["--site", fake.url]);
    fake.requests.length = 0;
    const again = await run([]);
    expect(again.code).toBe(0);
    expect(fake.requests).toHaveLength(1);
  });

  it("uses the site that is given over the one that is saved", async () => {
    await writeSession(file, {
      site: "https://old.example.com",
      cookies: {},
      savedAt: "2026-01-01T00:00:00.000Z",
    });
    expect((await run(["--site", fake.url])).code).toBe(0);
    expect((await readSession(file)).site).toBe(fake.url);
  });

  it("writes the site as an origin: a trailing slash is dropped", async () => {
    await run(["--site", `${fake.url}/`]);
    expect((await readSession(file)).site).toBe(fake.url);
  });

  it("replaces an old session and leaves no temporary file", async () => {
    await run(["--site", fake.url]);
    await run(["--site", fake.url]);
    expect(await readdir(join(dir, "config", "joes-learning-app"))).toEqual([
      "session.json",
    ]);
  });

  it("prints the usage and exits 0 for --help", async () => {
    const result = await run(["--help"]);
    expect(result.code).toBe(0);
    expect(result.out.join("\n")).toContain("Usage: npm run study-login");
    expect(fake.requests).toEqual([]);
  });
});
