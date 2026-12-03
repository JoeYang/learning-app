import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { made, world, type WorldOptions } from "../testing/world";
import { deploy } from "./deploy";
import type { packageLambda } from "./lambda";
import type { Fetcher, Reply } from "./publish";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "deploy-test-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const profile = "deploy";
const signInLine = `aws configure export-credentials --profile ${profile} --format process`;

const loginPage = "<label>Passcode</label>";
const healthy: Record<string, Reply> = {
  "/": { status: 403, frameOptions: "SAMEORIGIN", body: loginPage },
  "/login.html": { status: 200, frameOptions: "SAMEORIGIN", body: loginPage },
  "/api/ping": { status: 403, frameOptions: null, body: "" },
  "/items/probe.html": { status: 403, frameOptions: null, body: "" },
};
const goodFetcher: Fetcher = (url) =>
  Promise.resolve(
    healthy[url.replace(`https://${made.domain}`, "")] ?? {
      status: 404,
      frameOptions: null,
      body: "",
    },
  );

/** Packaging has its own tests: here it only leaves a zip, as the real one does. */
const fakePackage: typeof packageLambda = (options) => {
  options.report.say("2. The Lambda's code");
  mkdirSync(options.outDir, { recursive: true });
  const path = join(options.outDir, "lambda.zip");
  writeFileSync(path, "zip");
  return Promise.resolve({ path, bytes: 3, sha256: "0" });
};

interface Setup {
  readonly world?: WorldOptions;
  /** The passcode file's content: none when null. Default: a good passcode. */
  readonly passcode?: string | null;
  readonly dryRun?: boolean;
  readonly yes?: boolean;
  readonly answer?: string | null;
  readonly fetcher?: Fetcher;
  readonly profile?: string;
  readonly package?: typeof packageLambda;
}

function setup(options: Setup = {}) {
  const w = world(root, options.world);
  const said: string[] = [];
  const ask = vi.fn(() =>
    Promise.resolve(options.answer === undefined ? "y" : options.answer),
  );
  mkdirSync(join(root, ".deploy"), { recursive: true });
  if (options.passcode !== null) {
    writeFileSync(
      join(root, ".deploy/passcode.txt"),
      options.passcode ?? "blue-42-moon\n",
    );
  }
  const go = () =>
    deploy({
      profile: options.profile ?? profile,
      dryRun: options.dryRun ?? false,
      yes: options.yes ?? false,
      root,
      run: w.run,
      say: (line) => said.push(line),
      ask,
      fetcher: options.fetcher ?? goodFetcher,
      base: { PATH: "/usr/bin" },
      steps: { packageLambda: options.package ?? fakePackage },
    });
  return { ...w, said, ask, go };
}

const infra = () => join(root, "infra");
const tf = (...rest: string[]) =>
  `terraform -chdir=${infra()} ${rest.join(" ")}`;

describe("deploy: a real run", () => {
  it("goes in order: sign in, checks, keys, Terraform, passcode, publish", async () => {
    const s = setup();
    await s.go();
    const publicFile = join(root, ".deploy/signing-public.pem");
    expect(
      s
        .lines()
        .map((line) =>
          line.replace(/ --value file:\/\/\S+/, " --value file://…"),
        ),
    ).toEqual([
      signInLine,
      "git status --porcelain",
      "npm test",
      "aws ssm get-parameter --name /learning-app/signing-key --query Parameter.Name --output text",
      "aws ssm put-parameter --name /learning-app/signing-public --type String --overwrite --value file://…",
      "aws ssm put-parameter --name /learning-app/signing-key --type SecureString --overwrite --value file://…",
      tf("init -input=false -no-color"),
      tf(
        `plan -input=false -no-color -out=${join(root, ".deploy/site.tfplan")} -var lambda_zip=${join(root, ".deploy/lambda.zip")} -var signing_public_key_file=${publicFile}`,
      ),
      tf(`apply -input=false -no-color ${join(root, ".deploy/site.tfplan")}`),
      "aws ssm put-parameter --name /learning-app/passcode-hash --type SecureString --overwrite --value file://…",
      "npm run build -w packages/app",
      tf("output -json"),
      `aws s3 sync ${join(root, "packages/app/dist")} s3://${made.bucket} --delete --exclude items/* --cache-control no-cache`,
      `aws cloudfront create-invalidation --distribution-id ${made.distribution_id} --paths /*`,
    ]);
  });

  it("signs in first, and gives every later program the signed-in keys, not the profile", async () => {
    const s = setup();
    await s.go();
    expect(s.calls[0]?.line).toBe(signInLine);
    for (const call of s.calls
      .slice(1)
      .filter((one) => one.command !== "npm" && one.command !== "git")) {
      expect(call.env).toMatchObject({
        AWS_ACCESS_KEY_ID: "ASIAEXAMPLEKEYID",
        AWS_REGION: "ap-southeast-2",
      });
      expect(call.env).not.toHaveProperty("AWS_PROFILE");
    }
  });

  it("names every step, in order, and ends with the address", async () => {
    const s = setup();
    const address = await s.go();
    expect(address).toBe(`https://${made.domain}/`);
    const headings = s.said.filter((line) => /^(Signing in|\d\.)/.test(line));
    expect(headings.map((line) => line.slice(0, 12))).toEqual([
      "Signing in w",
      "1. Checks: n",
      "2. The Lambd",
      "3. The signi",
      "4. The AWS r",
      "5. The passc",
      "6. Publish: ",
      "7. What a br",
    ]);
    expect(s.said.at(-1)).toBe(`Done: https://${made.domain}/`);
  });

  it("applies after y, and says that the passcode file can be deleted", async () => {
    const s = setup();
    await s.go();
    expect(s.ask).toHaveBeenCalledTimes(1);
    expect(s.said.join("\n")).toContain(
      "set from passcode.txt; delete that file now",
    );
    expect(s.changes().map((call) => call.command)).toContain("terraform");
  });
});
