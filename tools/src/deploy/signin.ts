import { DeployError, type Env, type Report, type Runner } from "./run";

/** Everything in AWS is in Sydney. The AWS command line takes it from these two. */
export const region = "ap-southeast-2";

/** What an AWS profile may be called. A name that starts with "-" would be read as an option. */
const profileShape = /^[A-Za-z0-9][A-Za-z0-9_.@+=,:-]{0,127}$/;

/** Variables that would choose another account or other keys than the ones signed in with. */
const removed = [
  "AWS_PROFILE",
  "AWS_DEFAULT_PROFILE",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_SESSION_TOKEN",
  "AWS_SECURITY_TOKEN",
  "AWS_CREDENTIAL_EXPIRATION",
  "AWS_REGION",
  "AWS_DEFAULT_REGION",
];

export interface SignInOptions {
  readonly profile: string;
  readonly run: Runner;
  readonly report: Report;
  readonly dryRun: boolean;
  /** The environment to start from. Default: this process's. */
  readonly base?: Env | undefined;
}

function plainEnv(base: Env): Record<string, string | undefined> {
  const kept = Object.entries(base).filter(([name]) => !removed.includes(name));
  return {
    ...Object.fromEntries(kept),
    AWS_REGION: region,
    AWS_DEFAULT_REGION: region,
  };
}

/** Reads the answer of `aws configure export-credentials --format process`. */
function readKeys(output: string): Record<string, string> {
  let found: unknown;
  try {
    found = JSON.parse(output);
  } catch {
    found = undefined;
  }
  const keys =
    typeof found === "object" && found !== null
      ? (found as Record<string, unknown>)
      : {};
  const { AccessKeyId, SecretAccessKey, SessionToken } = keys;
  if (
    typeof AccessKeyId !== "string" ||
    AccessKeyId === "" ||
    typeof SecretAccessKey !== "string" ||
    SecretAccessKey === ""
  ) {
    // The answer is not repeated: it may hold part of a key.
    throw new Error(
      "the AWS command line did not answer with keys (its answer is not shown, as it may hold part of one)",
    );
  }
  const env: Record<string, string> = {
    AWS_ACCESS_KEY_ID: AccessKeyId,
    AWS_SECRET_ACCESS_KEY: SecretAccessKey,
  };
  if (typeof SessionToken === "string" && SessionToken !== "") {
    env.AWS_SESSION_TOKEN = SessionToken;
  }
  return env;
}

/**
 * Signs in once, with the profile, and answers the environment for every program that
 * follows (Terraform and the AWS command line): the temporary keys, in place of the
 * profile and of any older keys. Terraform cannot ask for an MFA code; the AWS command
 * line can, so it signs in and Terraform is given the result.
 *
 * When it cannot, a real run stops with the MFA hint. A dry run notes it and goes on
 * with the profile alone, so that it still shows every step.
 */
export async function signIn(options: SignInOptions): Promise<Env> {
  const { profile, run, report, dryRun } = options;
  const base = options.base ?? process.env;
  if (!profileShape.test(profile)) {
    throw new DeployError(
      "sign in",
      `"${profile.slice(0, 40)}" is not a profile name: use the name of a profile in ~/.aws/config`,
    );
  }
  report.say(`Signing in with the ${profile} profile`);
  try {
    const output = await run("aws", [
      "configure",
      "export-credentials",
      "--profile",
      profile,
      "--format",
      "process",
    ]);
    const env = { ...plainEnv(base), ...readKeys(output) };
    report.say("   signed in (the keys last for this run only)");
    return env;
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    const trouble = `could not sign in with the ${profile} profile: ${why}`;
    if (!dryRun) {
      throw new DeployError(
        "sign in",
        `${trouble}\nIf this profile needs an MFA code, run this command in your own terminal, where it can ask you for the code.`,
        { cause: error },
      );
    }
    report.note(`${trouble}, so Terraform may not be able to plan`);
    return { ...plainEnv(base), AWS_PROFILE: profile };
  }
}
