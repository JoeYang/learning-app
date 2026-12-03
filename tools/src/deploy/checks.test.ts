import { describe, expect, it } from "vitest";
import { failed, fakeReport, fakeRunner, type Call } from "../testing/fakes";
import { checks } from "./checks";
import { CommandFailed, DeployError } from "./run";

const dirty = " M packages/api/src/lambda.ts\n?? notes.txt\n";

function repo(options: { status?: string; tests?: Error } = {}) {
  return fakeRunner((call: Call) => {
    if (call.line === "git status --porcelain") {
      return options.status ?? "";
    }
    if (call.line === "npm test") {
      return options.tests ?? "all passed";
    }
    return undefined;
  });
}

describe("checks: a real run", () => {
  it("looks at git, then runs the tests, and nothing else", async () => {
    const { run, lines } = repo();
    await checks({ run, report: fakeReport(), dryRun: false });
    expect(lines()).toEqual(["git status --porcelain", "npm test"]);
  });

  it("names the step it is on", async () => {
    const { run } = repo();
    const report = fakeReport();
    await checks({ run, report, dryRun: false });
    expect(report.said[0]).toMatch(/^1\. Checks/);
    expect(report.noted).toEqual([]);
  });

  it("stops at uncommitted files, lists them, and does not run the tests", async () => {
    const { run, lines } = repo({ status: dirty });
    const failure = await checks({
      run,
      report: fakeReport(),
      dryRun: false,
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("checks");
    expect((failure as DeployError).message).toContain("not committed");
    expect((failure as DeployError).message).toContain(
      "packages/api/src/lambda.ts",
    );
    expect((failure as DeployError).message).toContain("notes.txt");
    expect(lines()).toEqual(["git status --porcelain"]);
  });

  it("stops when the tests fail, with the end of what they printed", async () => {
    const { run } = repo({
      tests: new CommandFailed("npm", ["test"], {
        stdout: "FAIL lambda.test.ts > the handler\nAssertionError: nope",
        code: 1,
      }),
    });
    const failure = await checks({
      run,
      report: fakeReport(),
      dryRun: false,
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("checks");
    expect((failure as DeployError).message).toContain("tests do not pass");
    expect((failure as DeployError).message).toContain("AssertionError: nope");
  });

  it("stops when git cannot say (not installed, or not a repository)", async () => {
    const { run, lines } = fakeRunner((call) =>
      call.command === "git"
        ? failed(
            "fatal: not a git repository (or any of the parent directories)",
          )
        : undefined,
    );
    await expect(
      checks({ run, report: fakeReport(), dryRun: false }),
    ).rejects.toThrow(/could not look at git: .*not a git repository/);
    expect(lines()).toEqual(["git status --porcelain"]);
  });
});

describe("checks: a dry run", () => {
  it("notes uncommitted files, as the stop a real run would make, and goes on to the tests", async () => {
    const { run, lines } = repo({ status: dirty });
    const report = fakeReport();
    await checks({ run, report, dryRun: true });
    expect(report.noted).toHaveLength(1);
    expect(report.noted[0]).toContain("a real run would stop");
    expect(report.noted[0]).toContain("notes.txt");
    expect(lines()).toEqual(["git status --porcelain", "npm test"]);
  });

  it("notes that git cannot say, and goes on to the tests", async () => {
    const { run, lines } = fakeRunner((call) =>
      call.command === "git" ? failed("fatal: not a git repository") : "",
    );
    const report = fakeReport();
    await checks({ run, report, dryRun: true });
    expect(report.noted[0]).toContain("a real run would stop");
    expect(report.noted[0]).toContain("not a git repository");
    expect(lines()).toEqual(["git status --porcelain", "npm test"]);
  });

  it("still stops when the tests fail: they do not depend on AWS", async () => {
    const { run } = repo({
      tests: new CommandFailed("npm", ["test"], { stdout: "FAIL", code: 1 }),
    });
    await expect(
      checks({ run, report: fakeReport(), dryRun: true }),
    ).rejects.toThrow(/tests do not pass/);
  });

  it("says nothing was wrong when all is well", async () => {
    const { run } = repo();
    const report = fakeReport();
    await checks({ run, report, dryRun: true });
    expect(report.noted).toEqual([]);
    expect(report.said.join("\n")).toContain("tests pass");
  });
});
