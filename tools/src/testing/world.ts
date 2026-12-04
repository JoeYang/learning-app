import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CommandFailed } from "../deploy/run";
import { parameters } from "../deploy/secrets";
import { fakeRunner, type Answer, type Call } from "./fakes";

/** A public key that is real, made once for all the tests that need one. */
let aPublicKey: string | undefined;
export function publicKey(): string {
  aPublicKey ??= generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  }).publicKey;
  return aPublicKey;
}

export const keys = {
  Version: 1,
  AccessKeyId: "ASIAEXAMPLEKEYID",
  SecretAccessKey: "wJalrXUtnFEMI/EXAMPLESECRETKEY",
  SessionToken: "IQoJb3JpZ2luX2VjEXAMPLETOKEN",
};

export const made = {
  domain: "d111111abcdef8.cloudfront.net",
  distribution_id: "E1ABCDEF234567",
  bucket: "learning-app-123456789012",
  table: "learning-app",
};

export const planWithChanges = `Terraform will perform the following actions:

  # aws_s3_bucket.files will be created
  + resource "aws_s3_bucket" "files" {
      + bucket = "learning-app-123456789012"
    }

Plan: 1 to add, 0 to change, 0 to destroy.
`;

export const planWithoutChanges =
  "No changes. Your infrastructure matches the configuration.\n";

export interface WorldOptions {
  /** Parameters that exist already. Default: none. */
  readonly existing?: readonly string[];
  /** What `git status --porcelain` says. Default: nothing, a clean tree. */
  readonly status?: string;
  /** What `terraform plan` prints. Default: a plan with one change. */
  readonly plan?: string;
  /** The Terraform outputs. Default: all four. `{}` is a Terraform that has made nothing. */
  readonly outputs?: Record<string, string>;
  /** Make any call fail: answer an Error for it. */
  readonly fail?: (call: Call) => Error | undefined;
}

/** A call that changes something on AWS. A dry run must make none. */
export function changesAws(call: Call): boolean {
  const { command, args } = call;
  if (command === "aws") {
    return (
      args.includes("put-parameter") ||
      args.includes("create-invalidation") ||
      (args.includes("sync") && !args.includes("--dryrun"))
    );
  }
  return command === "terraform" && args.includes("apply");
}

/** The error of a program that failed, in its own words. */
export function broke(stderr: string): CommandFailed {
  return new CommandFailed("a-program", [], { stderr, code: 1 });
}

/**
 * A pretend machine for the deploy's tests: every program it starts is answered here, from
 * the state of an AWS account that is only a set of names. It makes the files that the
 * real programs would (the app's build, Terraform's plan), so that the steps can be run
 * whole.
 */
export function world(root: string, options: WorldOptions = {}) {
  const existing = new Set(options.existing ?? []);
  const puts: string[] = [];
  const outputs = options.outputs ?? made;
  const fake = fakeRunner((call): Answer => {
    const failure = options.fail?.(call);
    if (failure !== undefined) {
      return failure;
    }
    const { command, args, line } = call;
    if (line.startsWith("aws configure export-credentials")) {
      return JSON.stringify(keys);
    }
    if (line === "git status --porcelain") {
      return options.status ?? "";
    }
    if (line === "npm test") {
      return "all passed";
    }
    if (line === "npm run build -w packages/app") {
      const dist = join(root, "packages/app/dist");
      mkdirSync(dist, { recursive: true });
      for (const name of ["index.html", "login.html"]) {
        writeFileSync(join(dist, name), "<html></html>");
      }
      return "built";
    }
    if (line === "npm run spike:build -w tools") {
      const dist = join(root, "tools/spike/dist");
      mkdirSync(dist, { recursive: true });
      writeFileSync(join(dist, "index.html"), "<html></html>");
      return "spike built";
    }
    if (command === "aws" && args.includes("get-parameter")) {
      const name = args[args.indexOf("--name") + 1] ?? "";
      if (!existing.has(name)) {
        return broke(
          "An error occurred (ParameterNotFound) when calling GetParameter",
        );
      }
      return name === parameters.signingPublic &&
        args.includes("Parameter.Value")
        ? publicKey()
        : `${name}\n`;
    }
    if (command === "aws" && args.includes("put-parameter")) {
      const name = args[args.indexOf("--name") + 1] ?? "";
      existing.add(name);
      puts.push(name);
      return "{}";
    }
    if (command === "terraform" && args.includes("init")) {
      return "Terraform has been successfully initialized!";
    }
    if (command === "terraform" && args.includes("plan")) {
      mkdirSync(join(root, ".deploy"), { recursive: true });
      writeFileSync(join(root, ".deploy/site.tfplan"), "the plan");
      return options.plan ?? planWithChanges;
    }
    if (command === "terraform" && args.includes("apply")) {
      return "Apply complete! Resources: 1 added, 0 changed, 0 destroyed.";
    }
    if (command === "terraform" && args.includes("output")) {
      return JSON.stringify(
        Object.fromEntries(
          Object.entries(outputs).map(([name, value]) => [name, { value }]),
        ),
      );
    }
    if (command === "aws" && args.includes("sync")) {
      return args.includes("--dryrun")
        ? "(dryrun) upload: index.html to s3://b/index.html\n"
        : "upload: index.html to s3://b/index.html\n";
    }
    if (command === "aws" && args.includes("create-invalidation")) {
      return "{}";
    }
    return "";
  });
  return {
    ...fake,
    puts,
    existing,
    /** The calls that changed AWS. */
    changes: () => fake.calls.filter(changesAws),
  };
}
