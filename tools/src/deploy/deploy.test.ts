import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  made,
  planWithoutChanges,
  publicKey,
  world,
  broke,
  type WorldOptions,
} from "../testing/world";
import { deploy } from "./deploy";
import type { packageLambda } from "./lambda";
import type { Fetcher, Reply } from "./publish";
import { DeployError } from "./run";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "deploy-test-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const profile = "deploy";
const signInLine = `aws configure export-credentials --profile ${profile} --format process`;
const keyParameters = [
  "/learning-app/signing-public",
  "/learning-app/signing-key",
];

const loginPage = "<label>Passcode</label>";
const healthy: Record<string, Reply> = {
  "/": { status: 403, frameOptions: "SAMEORIGIN", body: loginPage },
  "/login.html": { status: 200, frameOptions: "SAMEORIGIN", body: loginPage },
  "/api/ping": { status: 403, frameOptions: null, body: "" },
  "/items/probe.html": { status: 403, frameOptions: null, body: "" },
  "/spike/index.html": { status: 403, frameOptions: null, body: "" },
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
  it("goes in order: sign in, checks, keys, Terraform, passcode, owner token, publish", async () => {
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
      "aws ssm get-parameter --name /learning-app/owner-token-hash --query Parameter.Name --output text",
      "aws ssm put-parameter --name /learning-app/owner-token-hash --type SecureString --overwrite --value file://…",
      "npm run build -w packages/app",
      "npm run spike:build -w tools",
      tf("output -json"),
      `aws s3 sync ${join(root, "packages/app/dist")} s3://${made.bucket} --delete --exclude items/* --exclude spike/* --cache-control no-cache`,
      `aws s3 sync ${join(root, "tools/spike/dist")} s3://${made.bucket}/spike/ --delete --cache-control no-cache`,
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

  it("shows no passcode and no key on any command line or in any line", async () => {
    const s = setup({ passcode: "very-secret-pass\n" });
    await s.go();
    const shown = [...s.lines(), ...s.said].join("\n");
    expect(shown).not.toContain("very-secret-pass");
    expect(shown).not.toContain("BEGIN");
    expect(shown).not.toContain("scrypt$");
    expect(shown).not.toContain("wJalrXUtnFEMI");
    expect(shown).not.toContain("IQoJb3JpZ2luX2Vj");
  });

  it("asks nothing with --yes", async () => {
    const s = setup({ yes: true });
    await s.go();
    expect(s.ask).not.toHaveBeenCalled();
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(true);
  });

  it("is safe to run again: what is done is kept, and nothing is applied when nothing changes", async () => {
    const s = setup({
      passcode: null,
      world: {
        existing: [
          ...keyParameters,
          "/learning-app/passcode-hash",
          "/learning-app/owner-token-hash",
        ],
        plan: planWithoutChanges,
      },
    });
    writeFileSync(join(root, ".deploy/signing-public.pem"), publicKey());
    writeFileSync(join(root, ".deploy/owner-token"), "kept-token\n");
    await s.go();
    expect(s.puts).toEqual([]);
    expect(readFileSync(join(root, ".deploy/owner-token"), "utf8")).toBe(
      "kept-token\n",
    );
    expect(s.ask).not.toHaveBeenCalled();
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(false);
    const said = s.said.join("\n");
    expect(said).toContain("the keys exist and are kept");
    expect(said).toContain("nothing to change");
    expect(said).toContain("already set; kept");
    expect(s.lines().some((line) => line.includes("create-invalidation"))).toBe(
      true,
    );
  });

  it("fetches the public key when this laptop lacks it, and makes no new keys", async () => {
    const s = setup({ world: { existing: keyParameters }, yes: true });
    await s.go();
    expect(s.lines()).toContain(
      "aws ssm get-parameter --name /learning-app/signing-public --query Parameter.Value --output text",
    );
    expect(s.puts).toEqual([
      "/learning-app/passcode-hash",
      "/learning-app/owner-token-hash",
    ]);
    expect(existsSync(join(root, ".deploy/signing-public.pem"))).toBe(true);
  });

  it("does not fetch the public key when it has it", async () => {
    const s = setup({ world: { existing: keyParameters }, yes: true });
    writeFileSync(join(root, ".deploy/signing-public.pem"), publicKey());
    await s.go();
    expect(s.lines().some((line) => line.includes("Parameter.Value"))).toBe(
      false,
    );
  });
});

describe("deploy: the owner token", () => {
  const tokenFile = () => join(root, ".deploy/owner-token");
  const hashName = "/learning-app/owner-token-hash";

  it("makes a token when none exists, after the passcode and before the publish, and keeps it for this user only", async () => {
    const s = setup();
    await s.go();
    expect(s.puts).toEqual([
      "/learning-app/signing-public",
      "/learning-app/signing-key",
      "/learning-app/passcode-hash",
      hashName,
    ]);
    expect(statSync(tokenFile()).mode & 0o777).toBe(0o600);
    expect(readFileSync(tokenFile(), "utf8")).toMatch(/^[A-Za-z0-9_-]{43}\n$/);
    const headings = s.said.filter((line) => /^(\d+b?\.)/.test(line));
    expect(headings.map((line) => line.slice(0, 4))).toEqual([
      "1. C",
      "2. T",
      "3. T",
      "4. T",
      "5. T",
      "5b. ",
      "6. P",
      "7. W",
    ]);
  });

  it("never shows the token or its hash, on a command line or in a line", async () => {
    const s = setup();
    await s.go();
    const token = readFileSync(tokenFile(), "utf8").trim();
    const hash = createHash("sha256").update(token).digest("hex");
    const everything = [...s.lines(), ...s.said].join("\n");
    expect(everything).not.toContain(token);
    expect(everything).not.toContain(hash);
    expect(everything).toContain(tokenFile());
  });

  it("keeps a token that exists: the same file, no new hash, across two deploys", async () => {
    const s = setup({ yes: true });
    await s.go();
    const first = readFileSync(tokenFile(), "utf8");
    const again = setup({ yes: true, world: { existing: [hashName] } });
    await again.go();
    expect(again.puts).not.toContain(hashName);
    expect(readFileSync(tokenFile(), "utf8")).toBe(first);
    expect(again.said.join("\n")).toContain("already set; kept");
  });

  it("keeps a hash that is set when this laptop has no token file, and says how to make a new token", async () => {
    const s = setup({ yes: true, world: { existing: [hashName] } });
    await s.go();
    expect(s.puts).not.toContain(hashName);
    expect(existsSync(tokenFile())).toBe(false);
    const said = s.said.join("\n");
    expect(said).toContain("already set; kept");
    expect(said).toContain(
      "npm run deploy -- new-owner-token --profile deploy",
    );
  });

  it("makes a new token when a file is there but no hash is stored: the file is of a site that is gone", async () => {
    mkdirSync(join(root, ".deploy"), { recursive: true });
    writeFileSync(tokenFile(), "stale\n");
    const s = setup({ yes: true });
    await s.go();
    expect(s.puts).toContain(hashName);
    expect(readFileSync(tokenFile(), "utf8")).not.toBe("stale\n");
  });

  it("stops, naming the step and before the publish, when the look for the hash fails for a reason that is not 'not there'", async () => {
    const s = setup({
      yes: true,
      world: {
        fail: (call) =>
          call.line.includes(
            "get-parameter --name /learning-app/owner-token-hash",
          )
            ? broke("An error occurred (AccessDeniedException)")
            : undefined,
      },
    });
    const failure = await s.go().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("owner token");
    expect(s.lines().some((line) => line.startsWith("npm run build"))).toBe(
      false,
    );
    expect(existsSync(tokenFile())).toBe(false);
  });

  it("stops, naming the step and before the publish, when the hash cannot be stored, and leaves no token file", async () => {
    const s = setup({
      yes: true,
      world: {
        fail: (call) =>
          call.line.includes(
            "put-parameter --name /learning-app/owner-token-hash",
          )
            ? broke("An error occurred (AccessDeniedException)")
            : undefined,
      },
    });
    const failure = await s.go().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("owner token");
    expect((failure as DeployError).message).toContain("old token still works");
    expect(s.lines().some((line) => line.startsWith("npm run build"))).toBe(
      false,
    );
    expect(existsSync(tokenFile())).toBe(false);
    expect(readdirSync(join(root, ".deploy"))).not.toContain("owner-token.new");
  });

  describe("in a dry run", () => {
    it("shows what a real run would do, and makes no token, no file and no put", async () => {
      const s = setup({ dryRun: true });
      await s.go();
      expect(s.puts).toEqual([]);
      expect(existsSync(tokenFile())).toBe(false);
      const said = s.said.join("\n");
      expect(said).toContain("5b. The owner token");
      expect(said).toContain(
        "would run: aws ssm put-parameter --name /learning-app/owner-token-hash --type SecureString --overwrite --value …",
      );
    });

    it("keeps a token that is set, and says nothing would change", async () => {
      const s = setup({ dryRun: true, world: { existing: [hashName] } });
      writeFileSync(tokenFile(), "mine\n");
      await s.go();
      expect(s.said.join("\n")).not.toContain("would make a new owner token");
      expect(readFileSync(tokenFile(), "utf8")).toBe("mine\n");
    });

    it("notes a look that failed, and goes on as if no token were set", async () => {
      const s = setup({
        dryRun: true,
        world: {
          fail: (call) =>
            call.line.includes(
              "get-parameter --name /learning-app/owner-token-hash",
            )
              ? broke("An error occurred (AccessDeniedException)")
              : undefined,
        },
      });
      await s.go();
      const said = s.said.join("\n");
      expect(said).toContain(
        "could not look for /learning-app/owner-token-hash",
      );
      expect(said).toContain("would make a new owner token");
    });
  });
});

describe("deploy: a real run that stops", () => {
  /** Each failure: which call fails, and the step the stop names. */
  const stops: [string, RegExp, string][] = [
    ["sign-in", /^aws configure export-credentials/, "sign in"],
    ["git", /^git status/, "checks"],
    ["the tests", /^npm test$/, "checks"],
    [
      "the look for the keys",
      /get-parameter --name \/learning-app\/signing-key/,
      "keys",
    ],
    [
      "the public key's upload",
      /put-parameter --name \/learning-app\/signing-public/,
      "keys",
    ],
    [
      "the private key's upload",
      /put-parameter --name \/learning-app\/signing-key/,
      "keys",
    ],
    ["terraform init", /^terraform .* init /, "terraform"],
    ["terraform plan", /^terraform .* plan /, "terraform"],
    ["terraform apply", /^terraform .* apply /, "terraform"],
    [
      "the passcode's upload",
      /put-parameter --name \/learning-app\/passcode-hash/,
      "passcode",
    ],
    [
      "the look for the owner token",
      /get-parameter --name \/learning-app\/owner-token-hash/,
      "owner token",
    ],
    [
      "the owner token's upload",
      /put-parameter --name \/learning-app\/owner-token-hash/,
      "owner token",
    ],
    ["the app's build", /^npm run build/, "publish"],
    ["the spike's build", /^npm run spike:build/, "publish"],
    ["terraform output", /^terraform .* output /, "publish"],
    ["the sync", /^aws s3 sync/, "publish"],
    ["the spike's sync", /^aws s3 sync .* s3:\/\/\S+\/spike\//, "publish"],
    ["the invalidation", /create-invalidation/, "publish"],
  ];

  it.each(stops)(
    "stops at a failed %s, names the step, and runs nothing after it",
    async (_name, pattern, step) => {
      const s = setup({
        yes: true,
        world: {
          fail: (call) =>
            pattern.test(call.line) ? broke("boom: it failed") : undefined,
        },
      });
      const failure = await s.go().catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(DeployError);
      expect((failure as DeployError).step).toBe(step);
      expect((failure as DeployError).message).toContain("boom: it failed");
      expect(pattern.test(s.calls.at(-1)?.line ?? "")).toBe(true);
      expect(s.said.join("\n")).not.toContain("Done:");
    },
  );

  it("stops at uncommitted files before anything else", async () => {
    const s = setup({ world: { status: " M packages/api/src/lambda.ts\n" } });
    await expect(s.go()).rejects.toThrow(/checks: .*not committed/);
    expect(s.lines()).toEqual([signInLine, "git status --porcelain"]);
  });

  it("stops at a failed package, before it touches AWS", async () => {
    const s = setup({
      package: () =>
        Promise.reject(
          new DeployError("package", "the Lambda was not packaged: nope"),
        ),
    });
    await expect(s.go()).rejects.toThrow(
      /package: the Lambda was not packaged/,
    );
    expect(s.lines()).toEqual([
      signInLine,
      "git status --porcelain",
      "npm test",
    ]);
  });

  it("stops when the plan is not confirmed, with nothing applied and no passcode stored", async () => {
    const s = setup({ answer: "n" });
    await expect(s.go()).rejects.toThrow(
      /stopped before applying; nothing was created/,
    );
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(false);
    expect(s.puts).toEqual(keyParameters);
  });

  it("stops at the end of input, with nothing applied", async () => {
    const s = setup({ answer: null });
    await expect(s.go()).rejects.toThrow(/stopped before applying/);
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(false);
  });

  it("stops after Terraform, and says what to do, when no passcode is set and there is no file", async () => {
    const s = setup({ passcode: null, yes: true });
    const failure = await s.go().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("passcode");
    expect((failure as DeployError).message).toContain("no passcode is set");
    expect((failure as DeployError).message).toContain(
      join(root, ".deploy/passcode.txt"),
    );
    expect(s.lines().some((line) => line.includes(" apply "))).toBe(true);
    expect(s.lines().some((line) => line.includes("npm run build"))).toBe(
      false,
    );
  });

  it("stops before anything is stored when the passcode file is not a good passcode", async () => {
    const s = setup({ passcode: "abc\n", yes: true });
    await expect(s.go()).rejects.toThrow(/passcode: .*6 to 200 characters/);
    expect(s.puts).toEqual(keyParameters);
  });

  it("stops, and does not say Done, when the smoke check finds a problem", async () => {
    const open: Fetcher = (url) =>
      Promise.resolve({
        status: url.endsWith("/api/ping")
          ? 200
          : (healthy[url.replace(`https://${made.domain}`, "")]?.status ?? 404),
        frameOptions: "SAMEORIGIN",
        body: loginPage,
      });
    const s = setup({ yes: true, fetcher: open });
    const failure = await s.go().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("smoke check");
    expect((failure as DeployError).message).toContain("1 problem(s)");
    expect(s.said.join("\n")).toContain("PROBLEM /api/ping");
    expect(s.said.join("\n")).not.toContain("Done:");
  });

  it("leaves no plan file and no stand-in key behind, whatever stops it", async () => {
    const s = setup({ answer: "n" });
    await s.go().catch(() => undefined);
    expect(readdirSync(join(root, ".deploy")).sort()).toEqual([
      "lambda.zip",
      "passcode.txt",
      "signing-public.pem",
    ]);
  });
});

describe("deploy: a dry run", () => {
  const dry = (options: Setup = {}) => setup({ ...options, dryRun: true });

  it("names every step, and ends with the line that says nothing was changed", async () => {
    const s = dry();
    await s.go();
    const headings = s.said.filter((line) => /^(Signing in|\d\.)/.test(line));
    expect(headings.map((line) => line.slice(0, 12))).toEqual([
      "Signing in w",
      "1. Checks: n",
      "2. The Lambd",
      "3. The signi",
      "4. The AWS r",
      "5. The passc",
      "6. Publish: ",
      "7. Smoke che",
    ]);
    expect(s.said.at(-1)).toBe("Dry run: nothing was changed on AWS.");
  });

  it("runs no command that changes AWS, even with --yes", async () => {
    const s = dry({ yes: true });
    await s.go();
    expect(s.changes()).toEqual([]);
    expect(s.puts).toEqual([]);
    expect(s.ask).not.toHaveBeenCalled();
    const lines = s.lines().join("\n");
    expect(lines).not.toContain(" apply ");
    expect(lines).not.toContain("create-invalidation");
    expect(lines).not.toMatch(/put-parameter/);
  });

  it("still plans, and lists with --dryrun what the upload would change", async () => {
    const s = dry();
    await s.go();
    const lines = s.lines();
    expect(lines.some((line) => line.includes(" plan "))).toBe(true);
    expect(
      lines.some(
        (line) => line.includes("s3 sync") && line.endsWith("--dryrun"),
      ),
    ).toBe(true);
    const said = s.said.join("\n");
    expect(said).toContain(
      "would run: aws ssm put-parameter --name /learning-app/signing-public",
    );
    expect(said).toContain(
      "would run: terraform apply, for exactly the plan above",
    );
    expect(said).toContain("would run: aws cloudfront create-invalidation");
  });

  it("plans with a stand-in public key when there are no keys, and removes it", async () => {
    const s = dry();
    await s.go();
    const plan = s.lines().find((line) => line.includes(" plan ")) ?? "";
    expect(plan).toContain(
      `signing_public_key_file=${join(root, ".deploy/standin-public.pem")}`,
    );
    expect(existsSync(join(root, ".deploy/standin-public.pem"))).toBe(false);
  });

  it("plans with the real public key when the keys exist", async () => {
    const s = dry({ world: { existing: keyParameters } });
    writeFileSync(join(root, ".deploy/signing-public.pem"), publicKey());
    await s.go();
    const plan = s.lines().find((line) => line.includes(" plan ")) ?? "";
    expect(plan).toContain(
      `signing_public_key_file=${join(root, ".deploy/signing-public.pem")}`,
    );
    expect(s.said.join("\n")).toContain("the keys exist and are kept");
  });

  it("leaves no plan file and no stand-in key", async () => {
    const s = dry();
    await s.go();
    expect(readdirSync(join(root, ".deploy")).sort()).toEqual([
      "lambda.zip",
      "passcode.txt",
    ]);
  });

  it("does it all with a profile that cannot sign in, and says so in its notes", async () => {
    const s = dry({
      profile: "no-such-profile",
      world: {
        fail: (call) =>
          call.command === "aws" || /^terraform .* plan /.test(call.line)
            ? broke("The config profile (no-such-profile) could not be found")
            : undefined,
      },
    });
    await s.go();
    const said = s.said;
    const end = said.indexOf("Dry run: nothing was changed on AWS.");
    expect(end).toBeGreaterThan(0);
    const notes = said.slice(end + 1);
    expect(notes.every((line) => line.startsWith("Note: "))).toBe(true);
    expect(notes[0]).toContain(
      "could not sign in with the no-such-profile profile",
    );
    expect(notes.join("\n")).toContain(
      "could not look for /learning-app/signing-key",
    );
    expect(notes.join("\n")).toContain("Terraform could not plan");
    // No keys of any kind were found, so Terraform got the profile alone.
    const terraform = s.calls.filter((call) => call.command === "terraform");
    expect(terraform.length).toBeGreaterThan(0);
    for (const call of terraform) {
      expect(call.env).toMatchObject({ AWS_PROFILE: "no-such-profile" });
      expect(call.env).not.toHaveProperty("AWS_ACCESS_KEY_ID");
    }
    expect(s.changes()).toEqual([]);
    expect(readdirSync(join(root, ".deploy")).sort()).toEqual([
      "lambda.zip",
      "passcode.txt",
    ]);
  });

  it("notes uncommitted files as the stop a real run would make, and goes on", async () => {
    const s = dry({ world: { status: " M notes.txt\n" } });
    await s.go();
    const notes = s.said.filter((line) => line.startsWith("Note: "));
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("a real run would stop at the checks");
    expect(notes[0]).toContain("notes.txt");
    expect(s.said.at(-2)).toBe("Dry run: nothing was changed on AWS.");
  });

  it("says that there is no passcode yet, and notes where to put it", async () => {
    const s = dry({ passcode: null });
    await s.go();
    expect(s.said.join("\n")).toContain("none yet (see the note at the end)");
    expect(s.said.at(-1)).toBe(
      `Note: no passcode yet: before a real run, put it on one line in ${join(root, ".deploy/passcode.txt")}`,
    );
  });

  it("notes a passcode file that a real run would refuse, and goes on", async () => {
    const s = dry({ passcode: "abc\n" });
    await s.go();
    expect(s.said.at(-1)).toMatch(
      /^Note: a real run would stop at the passcode: .*6 to 200 characters/,
    );
    expect(s.said).toContain("Dry run: nothing was changed on AWS.");
  });

  it("keeps the passcode that is set, and says nothing changes when nothing would", async () => {
    const s = dry({
      passcode: null,
      world: {
        existing: [...keyParameters, "/learning-app/passcode-hash"],
        plan: planWithoutChanges,
      },
    });
    writeFileSync(join(root, ".deploy/signing-public.pem"), publicKey());
    await s.go();
    const said = s.said.join("\n");
    expect(said).toContain("already set; kept");
    expect(said).toContain("nothing to change");
    expect(said).not.toContain("would run: terraform apply");
    expect(s.said.at(-1)).toBe("Dry run: nothing was changed on AWS.");
  });

  it("says what it would upload when Terraform has made nothing yet", async () => {
    const s = dry({ world: { outputs: {} } });
    const address = await s.go();
    expect(address).toBeUndefined();
    expect(s.said.join("\n")).toContain("would upload the built app");
    expect(s.said.at(-1)).toBe("Dry run: nothing was changed on AWS.");
  });

  it("still stops when the tests fail, and shows the notes it had by then", async () => {
    const s = dry({
      world: {
        status: " M notes.txt\n",
        fail: (call) =>
          call.line === "npm test" ? broke("1 test failed") : undefined,
      },
    });
    await expect(s.go()).rejects.toThrow(/checks: the tests do not pass/);
    expect(s.said.at(-1)).toMatch(/^Note: a real run would stop at the checks/);
    expect(s.said.join("\n")).not.toContain("Dry run: nothing was changed");
    expect(s.changes()).toEqual([]);
  });
});
