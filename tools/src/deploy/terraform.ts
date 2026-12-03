import { rm } from "node:fs/promises";
import { join } from "node:path";
import { DeployError, tail, type Env, type Report, type Runner } from "./run";

export interface TerraformOptions {
  readonly run: Runner;
  /** Terraform's environment: the signed-in keys (see signin.ts). */
  readonly env: Env;
  readonly report: Report;
  readonly dryRun: boolean;
  /** Apply without asking. */
  readonly yes: boolean;
  /** The folder of the Terraform files (infra/). */
  readonly infraDir: string;
  /** The deploy's private folder (.deploy/): the plan file is made in it. */
  readonly deployDir: string;
  /** Absolute paths of the two files Terraform reads (infra/main.tf's variables). */
  readonly lambdaZip: string;
  readonly publicKeyFile: string;
  /**
   * Asks the person a question and answers what they typed, or null at the end of input.
   * It may reject (the terminal closed).
   */
  readonly ask: (question: string) => Promise<string | null>;
}

export interface PlanSummary {
  /** The resource lines and the Plan line, as Terraform wrote them, without indent. */
  readonly lines: string[];
  readonly unchanged: boolean;
}

/**
 * The lines of a plan that a person reads to decide: one for each resource ("# name will
 * be created", "... must be replaced", "... will be destroyed") and the "Plan:" line. A
 * resource line has exactly two spaces before its "#"; a comment inside a resource has
 * more.
 */
export function summarisePlan(text: string): PlanSummary {
  const lines: string[] = [];
  let unchanged = false;
  for (const line of text.split("\n")) {
    if (/^ {2}# \S/.test(line) || line.startsWith("Plan: ")) {
      lines.push(line.trim());
    } else if (line.startsWith("No changes.")) {
      unchanged = true;
      lines.push(line.trim());
    }
  }
  return { lines, unchanged };
}

const planName = "site.tfplan";

function why(error: unknown): string {
  return tail(error instanceof Error ? error.message : String(error));
}

/**
 * Step 4. Terraform: init, plan to a file, show the plan, ask, then apply exactly that
 * file, so that what is applied is what was shown. "No changes" asks nothing. Only `y` or
 * `yes` (any case) applies; any other answer, an empty one, and the end of input stop it
 * with nothing applied. A dry run plans and shows, and never applies. The plan file is
 * removed when the step ends, however it ends.
 *
 * A real run stops at any failure. A dry run notes a failed init or plan and goes on, so
 * that it still shows every step (it may have no way to sign in).
 */
export async function terraformStep(
  options: TerraformOptions,
): Promise<{ applied: boolean }> {
  const { run, env, report, dryRun, infraDir, deployDir } = options;
  const chdir = `-chdir=${infraDir}`;
  const plan = join(deployDir, planName);

  report.say("4. The AWS resources (Terraform)");
  try {
    try {
      await run("terraform", [chdir, "init", "-input=false", "-no-color"], env);
    } catch (error) {
      const trouble = `Terraform could not start: ${why(error)}`;
      if (!dryRun) {
        throw new DeployError("terraform", trouble, { cause: error });
      }
      report.note(trouble);
      report.say("   could not plan (see the note at the end)");
      return { applied: false };
    }

    let shown: string;
    try {
      shown = await run(
        "terraform",
        [
          chdir,
          "plan",
          "-input=false",
          "-no-color",
          `-out=${plan}`,
          "-var",
          `lambda_zip=${options.lambdaZip}`,
          "-var",
          `signing_public_key_file=${options.publicKeyFile}`,
        ],
        env,
      );
    } catch (error) {
      if (!dryRun) {
        throw new DeployError("terraform", `the plan failed: ${why(error)}`, {
          cause: error,
        });
      }
      report.note(`Terraform could not plan: ${why(error)}`);
      report.say("   could not plan (see the note at the end)");
      return { applied: false };
    }

    const summary = summarisePlan(shown);
    if (summary.lines.length === 0) {
      const trouble =
        "the plan does not say what it would change, so it is not shown or applied; run terraform plan in infra/ and read it";
      if (!dryRun) {
        throw new DeployError("terraform", trouble);
      }
      report.note(`Terraform's plan ${trouble}`);
      return { applied: false };
    }
    for (const line of summary.lines) {
      report.say(`   ${line}`);
    }

    if (summary.unchanged) {
      report.say("   nothing to change");
      return { applied: false };
    }
    if (dryRun) {
      report.say("   would run: terraform apply, for exactly the plan above");
      return { applied: false };
    }

    if (!options.yes) {
      const answer = await ask(options);
      if (!["y", "yes"].includes((answer ?? "").trim().toLowerCase())) {
        throw new DeployError(
          "terraform",
          "stopped before applying; nothing was created. Answer y, or run again with --yes.",
        );
      }
    }
    try {
      const done = await run(
        "terraform",
        [chdir, "apply", "-input=false", "-no-color", plan],
        env,
      );
      const last = /^Apply complete!.*$/m.exec(done)?.[0];
      report.say(`   applied${last === undefined ? "" : `: ${last}`}`);
    } catch (error) {
      throw new DeployError(
        "terraform",
        `the apply failed, so some of it may have been made: ${why(error)}\nIt is safe to run again: what exists is kept and the rest is made.`,
        { cause: error },
      );
    }
    return { applied: true };
  } finally {
    await rm(plan, { force: true }).catch(() => undefined);
  }
}

/** The question, and the answer; an error in asking is no answer. */
async function ask(options: TerraformOptions): Promise<string | null> {
  try {
    return await options.ask("   Apply this plan? [y/N] ");
  } catch {
    return null;
  }
}
