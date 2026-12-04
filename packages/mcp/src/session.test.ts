import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSession, sessionPath } from "./session";
import { StudyError, type Session } from "./types";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "study-session-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const session: Session = {
  site: "https://d111111abcdef8.cloudfront.net",
  cookies: {
    "CloudFront-Policy": "eyJQb2xpY3kiOiJzZWNyZXQifQ__",
    "CloudFront-Signature": "c2lnbmF0dXJl~abc-def_",
    "CloudFront-Key-Pair-Id": "K2JCJMDEHXQW5F",
    "CloudFront-Hash-Algorithm": "SHA256",
  },
  savedAt: "2026-12-04T09:30:00.000Z",
};

/** A session file as the login writes it, with the mode it is meant to have. */
async function put(file: string, content: string, mode = 0o600): Promise<void> {
  await writeFile(file, content);
  await chmod(file, mode);
}

async function failureOf(promise: Promise<unknown>): Promise<StudyError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof StudyError) {
      return error;
    }
    throw error;
  }
  throw new Error("expected a StudyError, but nothing was thrown");
}

describe("sessionPath", () => {
  it("uses STUDY_SESSION_FILE when it is set", () => {
    expect(
      sessionPath({ STUDY_SESSION_FILE: "/var/study/s.json" }, "/home/me"),
    ).toBe("/var/study/s.json");
  });

  it("ignores a blank STUDY_SESSION_FILE", () => {
    expect(
      sessionPath(
        { STUDY_SESSION_FILE: "  ", XDG_CONFIG_HOME: "/x" },
        "/home/me",
      ),
    ).toBe("/x/joes-learning-app/session.json");
  });

  it("refuses a STUDY_SESSION_FILE that is not an absolute path, so that the working directory cannot matter", () => {
    expect(() =>
      sessionPath({ STUDY_SESSION_FILE: "s.json" }, "/home/me"),
    ).toThrow(/absolute/);
  });

  it("uses XDG_CONFIG_HOME when it is absolute", () => {
    expect(sessionPath({ XDG_CONFIG_HOME: "/cfg" }, "/home/me")).toBe(
      "/cfg/joes-learning-app/session.json",
    );
  });

  it("ignores an XDG_CONFIG_HOME that is not absolute, as the XDG rules say", () => {
    expect(sessionPath({ XDG_CONFIG_HOME: "cfg" }, "/home/me")).toBe(
      "/home/me/.config/joes-learning-app/session.json",
    );
  });

  it("falls back to ~/.config", () => {
    expect(sessionPath({}, "/home/me")).toBe(
      "/home/me/.config/joes-learning-app/session.json",
    );
  });
});

describe("readSession", () => {
  it("reads a session that the login saved", async () => {
    const file = join(dir, "s.json");
    await put(file, JSON.stringify(session));
    expect(await readSession(file)).toEqual(session);
  });

  it("says not signed in, and what to run, when there is no file", async () => {
    const file = join(dir, "missing.json");
    const error = await failureOf(readSession(file));
    expect(error.kind).toBe("not-signed-in");
    expect(error.message).toContain("npm run study-login");
    expect(error.message).toContain(file);
  });

  it.each([
    ["not JSON", "{not json"],
    ["an empty file", ""],
    ["JSON that is not an object", "[1, 2]"],
    ["an object of the wrong shape", '{"site": 3}'],
    [
      "a site that is not allowed",
      JSON.stringify({ ...session, site: "http://example.com" }),
    ],
    [
      "a cookie name that is not a CloudFront one",
      JSON.stringify({ ...session, cookies: { session: "abc" } }),
    ],
    [
      "a cookie value that could break the header",
      JSON.stringify({
        ...session,
        cookies: { "CloudFront-Policy": "a\r\nx: y" },
      }),
    ],
    ["an extra key", JSON.stringify({ ...session, extra: true })],
  ])("treats %s as a damaged file: not signed in", async (_name, content) => {
    const file = join(dir, "s.json");
    await put(file, content);
    const error = await failureOf(readSession(file));
    expect(error.kind).toBe("not-signed-in");
    expect(error.message).toContain("damaged");
    expect(error.message).toContain("npm run study-login");
  });

  it.each([0o644, 0o640, 0o604, 0o660, 0o666, 0o601])(
    "refuses a file with mode %o, because others can read or write it",
    async (mode) => {
      const file = join(dir, "s.json");
      await put(file, JSON.stringify(session), mode);
      const error = await failureOf(readSession(file));
      expect(error.kind).toBe("local-file");
      expect(error.message).toContain("chmod 600");
    },
  );

  it("accepts a file that only its owner can read", async () => {
    const file = join(dir, "s.json");
    await put(file, JSON.stringify(session), 0o400);
    expect(await readSession(file)).toEqual(session);
  });

  it("refuses a file that belongs to another user", async () => {
    const file = join(dir, "s.json");
    await put(file, JSON.stringify(session));
    const mine = process.getuid?.() ?? 0;
    const spy = vi.spyOn(process, "getuid").mockReturnValue(mine + 1);
    try {
      const error = await failureOf(readSession(file));
      expect(error.kind).toBe("local-file");
      expect(error.message).toContain("another user");
    } finally {
      spy.mockRestore();
    }
  });

  it("refuses a file that is far bigger than a session", async () => {
    const file = join(dir, "s.json");
    await put(file, "x".repeat(70 * 1024));
    const error = await failureOf(readSession(file));
    expect(error.kind).toBe("not-signed-in");
    expect(error.message).toContain("damaged");
  });

  it("says local-file, not signed-out, when the file cannot be read for another reason", async () => {
    // A folder in the place of the file: it opens, but it cannot be read as a file.
    const file = join(dir, "s.json");
    await mkdir(file, { mode: 0o700 });
    const error = await failureOf(readSession(file));
    expect(error.kind).toBe("local-file");
    expect(error.message).toContain(file);
  });

  it("never puts a cookie or a line of the file in a message", async () => {
    const file = join(dir, "s.json");
    await put(file, JSON.stringify(session), 0o644);
    const loose = await failureOf(readSession(file));
    await put(file, `${JSON.stringify(session)} trailing`);
    const damaged = await failureOf(readSession(file));
    for (const error of [loose, damaged]) {
      for (const value of Object.values(session.cookies)) {
        expect(error.message).not.toContain(value);
      }
    }
  });
});
