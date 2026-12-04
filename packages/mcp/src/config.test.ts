import { join, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";
import { StudyError } from "./types";

const token = "k3J9_x-Qw2mZ8pLr5TnV0aBcDeFgHiJkLmNoPqRsTuV";

describe("loadConfig", () => {
  it("reads the token from STUDY_OWNER_TOKEN", () => {
    expect(loadConfig({ env: { STUDY_OWNER_TOKEN: token } }).token).toBe(token);
  });

  it("trims a newline that the shell left after the token", () => {
    expect(loadConfig({ env: { STUDY_OWNER_TOKEN: `${token}\n` } }).token).toBe(
      token,
    );
  });

  it.each([undefined, "", "   ", "\n"])(
    "gives null, and does not throw, for a missing or blank token (%j)",
    (value) => {
      const env = value === undefined ? {} : { STUDY_OWNER_TOKEN: value };
      expect(loadConfig({ env }).token).toBeNull();
    },
  );

  it.each([
    ["a space inside", "abc def ghi jkl mno"],
    ["a line break inside", "abcdefghij\nX-Other: 1"],
    ["a control character", "abcdefghij\u0007klm"],
    ["a character outside ASCII", "abcdefghijéklmn"],
    ["too few characters", "abc"],
    ["too many characters", "a".repeat(513)],
  ])("refuses a token with %s, and never repeats it", (_name, value) => {
    let error: unknown;
    try {
      loadConfig({ env: { STUDY_OWNER_TOKEN: value } });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(StudyError);
    expect((error as StudyError).kind).toBe("config");
    expect((error as StudyError).message).toContain("STUDY_OWNER_TOKEN");
    expect((error as StudyError).message).not.toContain(value.slice(0, 8));
  });

  it("finds the repo root from its own location: three folders above this file", () => {
    const { paths } = loadConfig({ env: {} });
    expect(paths.repoRoot).toBe(resolve(import.meta.dirname, "..", "..", ".."));
    expect(paths.repoRoot.endsWith(`${sep}packages`)).toBe(false);
  });

  it("places the results file, the content folder and the session file", () => {
    const { paths } = loadConfig({
      env: { STUDY_SESSION_FILE: "/var/study/s.json" },
      repoRoot: "/work/app",
    });
    expect(paths).toEqual({
      repoRoot: "/work/app",
      resultsFile: join("/work/app", "results", "events.jsonl"),
      contentDir: join("/work/app", "content"),
      sessionFile: "/var/study/s.json",
    });
  });

  it("puts the session file under the config folder when none is named", () => {
    const { paths } = loadConfig({
      env: { STUDY_SESSION_FILE: "", XDG_CONFIG_HOME: "/cfg" },
      repoRoot: "/work/app",
    });
    expect(paths.sessionFile).toBe("/cfg/joes-learning-app/session.json");
  });

  it("passes on the refusal of a relative session file", () => {
    expect(() =>
      loadConfig({
        env: { STUDY_SESSION_FILE: "s.json" },
        repoRoot: "/work/app",
      }),
    ).toThrow(/absolute/);
  });
});
