import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  failed,
  fakeReport,
  fakeRunner,
  type Answer,
  type Call,
} from "../testing/fakes";
import { DeployError } from "./run";
import { summarisePlan, terraformStep } from "./terraform";

let work: string;

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "terraform-test-"));
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

const env = { AWS_ACCESS_KEY_ID: "ASIATESTONLY", PATH: "/usr/bin" };

const withChanges = `Terraform used the selected providers to generate the following
execution plan. Resource actions are indicated with the following symbols:
  + create
  ~ update in-place

Terraform will perform the following actions:

  # aws_s3_bucket.files will be created
  + resource "aws_s3_bucket" "files" {
      + bucket = "learning-app-123456789012"
      + id     = (known after apply)
    }

  # aws_lambda_function.api will be updated in-place
  ~ resource "aws_lambda_function" "api" {
        id = "learning-app-api"
      ~ source_code_hash = "abc" -> "def"
        # (21 unchanged attributes hidden)
    }

Plan: 1 to add, 1 to change, 0 to destroy.

Changes to Outputs:
  + domain = (known after apply)
`;

const noChanges = `aws_s3_bucket.files: Refreshing state...

No changes. Your infrastructure matches the configuration.

Terraform has compared your real infrastructure against your configuration
and found no differences, so no changes are needed.
`;

interface Setup {
  readonly plan?: string | Error;
  readonly init?: Error;
  readonly apply?: string | Error;
}

function setup(options: Setup = {}) {
  const infraDir = join(work, "infra");
  const deployDir = join(work, ".deploy");
  const planFile = join(deployDir, "site.tfplan");
  // The folder for the plan file: the deploy has made it by the time of this step.
  mkdirSync(deployDir, { recursive: true });
  const fake = fakeRunner((call: Call): Answer => {
    if (call.args.includes("init")) {
      return options.init ?? "Terraform has been successfully initialized!";
    }
    if (call.args.includes("plan")) {
      // A real plan leaves its file where -out says.
      writeFileSync(planFile, "the plan");
      return options.plan ?? withChanges;
    }
    if (call.args.includes("apply")) {
      return (
        options.apply ??
        "Apply complete! Resources: 1 added, 1 changed, 0 destroyed."
      );
    }
    return "";
  });
  const report = fakeReport();
  return {
    ...fake,
    report,
    infraDir,
    deployDir,
    planFile,
    options: (extra: Partial<Parameters<typeof terraformStep>[0]> = {}) => ({
      run: fake.run,
      env,
      report,
      dryRun: false,
      yes: false,
      infraDir,
      deployDir,
      lambdaZip: join(deployDir, "lambda.zip"),
      publicKeyFile: join(deployDir, "signing-public.pem"),
      ask: () => Promise.resolve("y"),
      ...extra,
    }),
  };
}

describe("summarisePlan", () => {
  it("keeps the resource lines and the Plan line, and nothing else", () => {
    const { lines, unchanged } = summarisePlan(withChanges);
    expect(unchanged).toBe(false);
    expect(lines).toEqual([
      "# aws_s3_bucket.files will be created",
      "# aws_lambda_function.api will be updated in-place",
      "Plan: 1 to add, 1 to change, 0 to destroy.",
    ]);
  });

  it("says nothing changes, and keeps that line", () => {
    const { lines, unchanged } = summarisePlan(noChanges);
    expect(unchanged).toBe(true);
    expect(lines).toEqual([
      "No changes. Your infrastructure matches the configuration.",
    ]);
  });

  it("keeps a replacement and a destruction, which the person must see", () => {
    const { lines } = summarisePlan(
      "  # aws_cloudfront_public_key.signing must be replaced\n-/+ resource {\n  # aws_x.y will be destroyed\nPlan: 1 to add, 0 to change, 2 to destroy.\n",
    );
    expect(lines).toEqual([
      "# aws_cloudfront_public_key.signing must be replaced",
      "# aws_x.y will be destroyed",
      "Plan: 1 to add, 0 to change, 2 to destroy.",
    ]);
  });

  it("does not take an attribute comment for a resource line", () => {
    expect(
      summarisePlan(
        "        # (21 unchanged attributes hidden)\n      # nested\n",
      ).lines,
    ).toEqual([]);
  });
});

describe("terraformStep: a real run", () => {
  it("runs init, then plan to a file, then applies exactly that file", async () => {
    const s = setup();
    await terraformStep(s.options());
    const chdir = `-chdir=${s.infraDir}`;
    expect(s.lines()).toEqual([
      `terraform ${chdir} init -input=false -no-color`,
      `terraform ${chdir} plan -input=false -no-color -out=${s.planFile} -var lambda_zip=${join(s.deployDir, "lambda.zip")} -var signing_public_key_file=${join(s.deployDir, "signing-public.pem")}`,
      `terraform ${chdir} apply -input=false -no-color ${s.planFile}`,
    ]);
    for (const call of s.calls) {
      expect(call.env).toBe(env);
    }
  });

  it("shows only the resource lines and the Plan line, then asks", async () => {
    const s = setup();
    const asked: string[] = [];
    await terraformStep(
      s.options({
        ask: (question) => {
          asked.push(question);
          // Everything of the plan has been shown before the question is asked.
          expect(s.report.said.join("\n")).toContain("Plan: 1 to add");
          return Promise.resolve("y");
        },
      }),
    );
    const said = s.report.said.join("\n");
    expect(said).toContain("# aws_s3_bucket.files will be created");
    expect(said).toContain(
      "# aws_lambda_function.api will be updated in-place",
    );
    expect(said).not.toContain("bucket = ");
    expect(said).not.toContain("known after apply");
    expect(asked).toEqual(["   Apply this plan? [y/N] "]);
  });

  it.each(["y", "Y", "yes", "YES", "Yes", "  yes  ", "y\n"])(
    "applies after the answer %j",
    async (answer) => {
      const s = setup();
      await terraformStep(s.options({ ask: () => Promise.resolve(answer) }));
      expect(s.lines().some((line) => line.includes(" apply "))).toBe(true);
    },
  );

  it.each([
    "n",
    "N",
    "no",
    "",
    "   ",
    "yep",
    "ye",
    "yes please",
    "yess",
    "1",
    "true",
    "ok",
    "y y",
    "yes\u0000",
  ])("stops, with nothing applied, after the answer %j", async (answer) => {
    const s = setup();
    const failure = await terraformStep(
      s.options({ ask: () => Promise.resolve(answer) }),
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("terraform");
    expect((failure as DeployError).message).toContain(
      "stopped before applying; nothing was created",
    );
    expect((failure as DeployError).message).toContain("--yes");
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(false);
    expect(existsSync(s.planFile)).toBe(false);
  });

  it("stops, with nothing applied, at the end of input", async () => {
    const s = setup();
    await expect(
      terraformStep(s.options({ ask: () => Promise.resolve(null) })),
    ).rejects.toThrow(/stopped before applying; nothing was created/);
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(false);
  });

  it("stops, with nothing applied, when reading the answer fails", async () => {
    const s = setup();
    await expect(
      terraformStep(
        s.options({ ask: () => Promise.reject(new Error("stdin closed")) }),
      ),
    ).rejects.toThrow(/stopped before applying; nothing was created/);
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(false);
  });

  it("applies without asking when --yes is given", async () => {
    const s = setup();
    const ask = vi.fn(() => Promise.resolve("n"));
    await terraformStep(s.options({ yes: true, ask }));
    expect(ask).not.toHaveBeenCalled();
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(true);
  });

  it("asks nothing and applies nothing when there is nothing to change", async () => {
    const s = setup({ plan: noChanges });
    const ask = vi.fn(() => Promise.resolve("y"));
    await terraformStep(s.options({ ask }));
    expect(ask).not.toHaveBeenCalled();
    expect(s.lines()).toHaveLength(2);
    expect(s.report.said.join("\n")).toContain("nothing to change");
  });

  it("removes the plan file when it is done, applied or not", async () => {
    const s = setup();
    await terraformStep(s.options());
    expect(existsSync(s.planFile)).toBe(false);
  });

  it("stops at a plan whose output it cannot read, rather than apply what the person cannot see", async () => {
    const s = setup({ plan: "something unexpected\n" });
    const ask = vi.fn(() => Promise.resolve("y"));
    await expect(terraformStep(s.options({ ask }))).rejects.toThrow(
      /terraform: .*does not say what it would change/,
    );
    expect(ask).not.toHaveBeenCalled();
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(false);
    expect(existsSync(s.planFile)).toBe(false);
  });
});

describe("terraformStep: a run that fails", () => {
  it("stops at a failed init, and plans nothing", async () => {
    const s = setup({
      init: failed("Error: Failed to query available provider packages"),
    });
    const failure = await terraformStep(s.options()).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).message).toContain(
      "Failed to query available provider",
    );
    expect(s.lines()).toHaveLength(1);
  });

  it("stops at a failed plan, asks nothing and applies nothing", async () => {
    const s = setup({ plan: failed("Error: Invalid credentials") });
    const ask = vi.fn(() => Promise.resolve("y"));
    const failure = await terraformStep(s.options({ ask })).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("terraform");
    expect((failure as DeployError).message).toContain("the plan failed");
    expect((failure as DeployError).message).toContain("Invalid credentials");
    expect(ask).not.toHaveBeenCalled();
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(false);
    expect(existsSync(s.planFile)).toBe(false);
  });

  it("says that a failed apply may have made some of it, and that running again is safe", async () => {
    const s = setup({
      apply: failed("Error: creating CloudFront Distribution: AccessDenied"),
    });
    const failure = await terraformStep(s.options({ yes: true })).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    const { step, message } = failure as DeployError;
    expect(step).toBe("terraform");
    expect(message).toContain("the apply failed");
    expect(message).toContain("AccessDenied");
    expect(message).toContain("some of it may have been made");
    expect(message).toContain("safe to run again");
    expect(existsSync(s.planFile)).toBe(false);
  });
});

describe("terraformStep: a dry run", () => {
  it("plans, shows the plan, and never asks or applies, even with --yes", async () => {
    const s = setup();
    const ask = vi.fn(() => Promise.resolve("y"));
    await terraformStep(s.options({ dryRun: true, yes: true, ask }));
    expect(ask).not.toHaveBeenCalled();
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(false);
    const said = s.report.said.join("\n");
    expect(said).toContain("Plan: 1 to add");
    expect(said).toContain(
      "would run: terraform apply, for exactly the plan above",
    );
  });

  it("leaves no plan file", async () => {
    const s = setup();
    await terraformStep(s.options({ dryRun: true }));
    expect(existsSync(s.planFile)).toBe(false);
  });

  it("notes a failed plan, and goes on", async () => {
    const s = setup({
      plan: failed("Error: no valid credential sources found"),
    });
    await terraformStep(s.options({ dryRun: true }));
    expect(s.report.noted).toHaveLength(1);
    expect(s.report.noted[0]).toContain("Terraform could not plan");
    expect(s.report.noted[0]).toContain("no valid credential sources");
    expect(s.report.said.join("\n")).toContain("could not plan");
    expect(existsSync(s.planFile)).toBe(false);
  });

  it("notes a failed init, and plans nothing", async () => {
    const s = setup({ init: failed("Error: no network") });
    await terraformStep(s.options({ dryRun: true }));
    expect(s.report.noted[0]).toContain("Terraform could not start");
    expect(s.lines()).toHaveLength(1);
  });

  it("says nothing changes when it would not", async () => {
    const s = setup({ plan: noChanges });
    await terraformStep(s.options({ dryRun: true }));
    expect(s.report.said.join("\n")).toContain("nothing to change");
    expect(s.report.said.join("\n")).not.toContain(
      "would run: terraform apply",
    );
  });
});
