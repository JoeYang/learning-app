import { CommandFailed, DeployError, type Report, type Runner } from "./run";

export interface ChecksOptions {
  readonly run: Runner;
  readonly report: Report;
  readonly dryRun: boolean;
}

/**
 * Step 1. Nothing is deployed that is not committed, and the tests pass.
 *
 * A real run stops at uncommitted files. A dry run notes it, as the stop a real run would
 * make, and goes on. The tests must pass in both: they do not depend on AWS, and a
 * deploy that fails them is not one to show a plan for.
 */
export async function checks(options: ChecksOptions): Promise<void> {
  const { run, report, dryRun } = options;
  report.say("1. Checks: nothing uncommitted, and the tests pass");

  let uncommitted: string;
  try {
    uncommitted = (await run("git", ["status", "--porcelain"])).trim();
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    const trouble = `could not look at git: ${why}`;
    if (!dryRun) {
      throw new DeployError("checks", trouble, { cause: error });
    }
    report.note(`a real run would stop at the checks: ${trouble}`);
    uncommitted = "";
  }
  if (uncommitted !== "") {
    const files = `these files are not committed:\n${uncommitted}`;
    if (!dryRun) {
      throw new DeployError(
        "checks",
        `${files}\nNothing was done. Commit them first.`,
      );
    }
    report.note(`a real run would stop at the checks: ${files}`);
  }

  try {
    await run("npm", ["test"]);
  } catch (error) {
    if (!(error instanceof CommandFailed)) {
      throw error;
    }
    throw new DeployError(
      "checks",
      `the tests do not pass, so nothing was done:\n${error.message}`,
      { cause: error },
    );
  }
  report.say("   committed, and the tests pass");
}
