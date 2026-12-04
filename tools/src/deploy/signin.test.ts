import { describe, expect, it } from "vitest";
import {
  failed,
  fakeReport,
  fakeRunner,
  type Answer,
  type Call,
} from "../testing/fakes";
import { CommandFailed, DeployError } from "./run";
import { signIn } from "./signin";

const keys = {
  Version: 1,
  AccessKeyId: "ASIAEXAMPLEKEYID",
  SecretAccessKey: "wJalrXUtnFEMI/EXAMPLESECRETKEY",
  SessionToken: "IQoJb3JpZ2luX2VjEXAMPLETOKEN",
  Expiration: "2026-12-04T05:00:00+00:00",
};

const signInLine =
  "aws configure export-credentials --profile deploy --format process";

function answering(output: unknown) {
  return fakeRunner((call: Call): Answer => {
    if (call.line === signInLine) {
      return typeof output === "string" ? output : JSON.stringify(output);
    }
    return "";
  });
}

const base = {
  PATH: "/usr/bin",
  HOME: "/home/joe",
  AWS_PROFILE: "someone-else",
  AWS_DEFAULT_PROFILE: "another",
  AWS_ACCESS_KEY_ID: "AKIAOLDOLDOLDOLDOLD",
  AWS_SECRET_ACCESS_KEY: "old-secret",
  AWS_SESSION_TOKEN: "old-token",
  AWS_SECURITY_TOKEN: "older-token",
  AWS_CREDENTIAL_EXPIRATION: "2020-01-01T00:00:00Z",
  AWS_REGION: "us-east-1",
};

describe("signIn: a real run", () => {
  it("asks the AWS command line once, for the profile, and builds Terraform's environment", async () => {
    const { run, lines } = answering(keys);
    const report = fakeReport();
    const env = await signIn({
      profile: "deploy",
      run,
      report,
      dryRun: false,
      base,
    });
    expect(lines()).toEqual([signInLine]);
    expect(env).toEqual({
      PATH: "/usr/bin",
      HOME: "/home/joe",
      AWS_ACCESS_KEY_ID: keys.AccessKeyId,
      AWS_SECRET_ACCESS_KEY: keys.SecretAccessKey,
      AWS_SESSION_TOKEN: keys.SessionToken,
      AWS_REGION: "ap-southeast-2",
      AWS_DEFAULT_REGION: "ap-southeast-2",
    });
  });

  it("removes the profile and every older key from the environment", async () => {
    const { run } = answering(keys);
    const env = await signIn({
      profile: "deploy",
      run,
      report: fakeReport(),
      dryRun: false,
      base,
    });
    for (const name of [
      "AWS_PROFILE",
      "AWS_DEFAULT_PROFILE",
      "AWS_SECURITY_TOKEN",
      "AWS_CREDENTIAL_EXPIRATION",
    ]) {
      expect(env).not.toHaveProperty(name);
    }
    expect(env.AWS_ACCESS_KEY_ID).toBe(keys.AccessKeyId);
  });

  it("leaves out the session token when the profile has none", async () => {
    const withoutToken = Object.fromEntries(
      Object.entries(keys).filter(([name]) => name !== "SessionToken"),
    );
    const { run } = answering(withoutToken);
    const env = await signIn({
      profile: "deploy",
      run,
      report: fakeReport(),
      dryRun: false,
      base,
    });
    expect(env).not.toHaveProperty("AWS_SESSION_TOKEN");
    expect(env.AWS_ACCESS_KEY_ID).toBe(keys.AccessKeyId);
  });

  it("says which profile it signed in with, and never a key", async () => {
    const { run } = answering(keys);
    const report = fakeReport();
    await signIn({ profile: "deploy", run, report, dryRun: false, base });
    const shown = [...report.said, ...report.noted].join("\n");
    expect(shown).toContain("deploy");
    for (const secret of [
      keys.AccessKeyId,
      keys.SecretAccessKey,
      keys.SessionToken,
    ]) {
      expect(shown).not.toContain(secret);
    }
  });

  it("stops with the MFA hint when the sign-in fails", async () => {
    const { run } = fakeRunner(() =>
      failed("The config profile could not be found"),
    );
    const failure = await signIn({
      profile: "deploy",
      run,
      report: fakeReport(),
      dryRun: false,
      base,
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    const { step, message } = failure as DeployError;
    expect(step).toBe("sign in");
    expect(message).toContain("could not sign in with the deploy profile");
    expect(message).toContain("The config profile could not be found");
    expect(message).toContain("MFA");
    expect(message).toContain("your own terminal");
  });

  it("stops when the AWS command line is not installed", async () => {
    const { run } = fakeRunner(
      () =>
        new CommandFailed(
          "aws",
          [],
          {},
          'the program "aws" was not found: install it and try again',
        ),
    );
    await expect(
      signIn({
        profile: "deploy",
        run,
        report: fakeReport(),
        dryRun: false,
        base,
      }),
    ).rejects.toThrow(/was not found/);
  });

  it.each([
    ["not JSON", "Enter MFA code for arn:aws:iam::1:mfa/me:"],
    ["empty", ""],
    ["JSON without keys", JSON.stringify({ Version: 1 })],
    [
      "keys that are not text",
      JSON.stringify({ AccessKeyId: 1, SecretAccessKey: 2 }),
    ],
    ["a list", "[]"],
    ["null", "null"],
  ])(
    "stops when the AWS command line answers with %s",
    async (_name, output) => {
      const { run } = answering(output);
      const failure = await signIn({
        profile: "deploy",
        run,
        report: fakeReport(),
        dryRun: false,
        base,
      }).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(DeployError);
      expect((failure as DeployError).message).toContain(
        "did not answer with keys",
      );
      // What it answered may hold part of a key, so it is not repeated.
      expect((failure as DeployError).message).not.toContain("Enter MFA");
    },
  );

  it.each([
    "--debug",
    "-x",
    "",
    "a b",
    "a;b",
    "a\nb",
    "$(id)",
    "../x",
    "x".repeat(200),
  ])("refuses the profile name %j before anything runs", async (profile) => {
    const { run, calls } = answering(keys);
    await expect(
      signIn({ profile, run, report: fakeReport(), dryRun: false, base }),
    ).rejects.toThrow(/profile name/);
    expect(calls).toEqual([]);
  });

  it("refuses a bad profile name in a dry run, too", async () => {
    const { run, calls } = answering(keys);
    await expect(
      signIn({
        profile: "--debug",
        run,
        report: fakeReport(),
        dryRun: true,
        base,
      }),
    ).rejects.toBeInstanceOf(DeployError);
    expect(calls).toEqual([]);
  });
});

describe("signIn: a dry run", () => {
  it("signs in the same way when it can", async () => {
    const { run, lines } = answering(keys);
    const env = await signIn({
      profile: "deploy",
      run,
      report: fakeReport(),
      dryRun: true,
      base,
    });
    expect(lines()).toEqual([signInLine]);
    expect(env.AWS_ACCESS_KEY_ID).toBe(keys.AccessKeyId);
    expect(env).not.toHaveProperty("AWS_PROFILE");
  });

  it("notes that it could not sign in, and goes on with the profile alone", async () => {
    const { run } = fakeRunner(() =>
      failed("The config profile (no-such-profile) could not be found"),
    );
    const report = fakeReport();
    const env = await signIn({
      profile: "no-such-profile",
      run,
      report,
      dryRun: true,
      base,
    });
    expect(report.noted).toHaveLength(1);
    expect(report.noted[0]).toContain(
      "could not sign in with the no-such-profile profile",
    );
    expect(report.noted[0]).toContain("could not be found");
    expect(env.AWS_PROFILE).toBe("no-such-profile");
    expect(env).not.toHaveProperty("AWS_ACCESS_KEY_ID");
    expect(env).not.toHaveProperty("AWS_SECRET_ACCESS_KEY");
    expect(env).not.toHaveProperty("AWS_SESSION_TOKEN");
    expect(env.PATH).toBe("/usr/bin");
    expect(env.AWS_REGION).toBe("ap-southeast-2");
  });

  it("notes an answer that is not keys, and goes on with the profile alone", async () => {
    const { run } = answering("not json");
    const report = fakeReport();
    const env = await signIn({
      profile: "deploy",
      run,
      report,
      dryRun: true,
      base,
    });
    expect(report.noted[0]).toContain("did not answer with keys");
    expect(env.AWS_PROFILE).toBe("deploy");
  });
});
