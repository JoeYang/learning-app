import { createPublicKey, generateKeyPair } from "node:crypto";
import * as fsp from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  CommandFailed,
  DeployError,
  type Env,
  type Report,
  type Runner,
  tail,
} from "./run";

/**
 * The Parameter Store prefix of the site: the Lambda's PARAMETER_PREFIX (set in
 * infra/main.tf), under which packages/api reads `passcode-hash`, `signing-key` and
 * `site`. `signing-public` is the deploy command's own copy of the key's public half,
 * so that a laptop without .deploy/ can fetch it.
 */
const prefix = "/learning-app";

export const parameters = {
  passcodeHash: `${prefix}/passcode-hash`,
  signingKey: `${prefix}/signing-key`,
  signingPublic: `${prefix}/signing-public`,
} as const;

/** The public key of the cookies' key pair, as Terraform reads it (infra/main.tf). */
export const publicKeyFile = "signing-public.pem";
const standInFile = "standin-public.pem";

/** The file functions that the secrets use. A test gives it faults. */
export type Files = Pick<
  typeof fsp,
  "mkdir" | "readFile" | "rename" | "rm" | "writeFile"
>;

export interface Aws {
  readonly run: Runner;
  readonly env: Env;
}

export interface KeyFiles {
  /** The deploy's private folder (.deploy). */
  readonly dir: string;
  readonly files?: Files | undefined;
}

/**
 * Whether a parameter is there. ParameterNotFound is false. Any other failure (no
 * access, an expired sign-in, no network, no aws program) is passed on, never taken for
 * "not there": that would make new keys and log every device out.
 */
export async function parameterExists(
  name: string,
  aws: Aws,
): Promise<boolean> {
  try {
    await aws.run(
      "aws",
      [
        "ssm",
        "get-parameter",
        "--name",
        name,
        "--query",
        "Parameter.Name",
        "--output",
        "text",
      ],
      aws.env,
    );
    return true;
  } catch (error) {
    if (
      error instanceof CommandFailed &&
      error.stderr.includes("ParameterNotFound")
    ) {
      return false;
    }
    throw error;
  }
}

/** A public RSA key in PEM form, and nothing else: a private key is refused. */
function checkPublicKey(pem: string): void {
  if (!pem.startsWith("-----BEGIN PUBLIC KEY-----")) {
    throw new Error("it is not a public key in PEM form");
  }
  if (createPublicKey(pem).asymmetricKeyType !== "rsa") {
    throw new Error("it is not an RSA key");
  }
}

/**
 * Fetches the public half of the signing key from Parameter Store into
 * `<dir>/signing-public.pem`, for a laptop that does not have it. Answers the path.
 */
export async function fetchPublicKey(options: Aws & KeyFiles): Promise<string> {
  const files = options.files ?? fsp;
  try {
    const pem = (
      await options.run(
        "aws",
        [
          "ssm",
          "get-parameter",
          "--name",
          parameters.signingPublic,
          "--query",
          "Parameter.Value",
          "--output",
          "text",
        ],
        options.env,
      )
    ).trim();
    try {
      checkPublicKey(pem);
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      throw new Error(
        `${parameters.signingPublic} holds something wrong: ${why}`,
        { cause: error },
      );
    }
    return await keepPublicKey(files, options.dir, pem);
  } catch (error) {
    throw new DeployError(
      "keys",
      `the public key could not be fetched: ${tail(error instanceof Error ? error.message : String(error))}`,
      { cause: error },
    );
  }
}

/** Keeps the public key as `<dir>/signing-public.pem`, through a temporary name and a rename. */
async function keepPublicKey(
  files: Files,
  dir: string,
  pem: string,
): Promise<string> {
  const path = join(dir, publicKeyFile);
  const temporary = `${path}.new`;
  await files.mkdir(dir, { recursive: true, mode: 0o700 });
  try {
    await files.writeFile(temporary, `${pem.trim()}\n`, { mode: 0o600 });
    await files.rename(temporary, path);
  } finally {
    await files.rm(temporary, { force: true }).catch(() => undefined);
  }
  return path;
}

/**
 * Puts a value into a parameter. The value goes through `file://` of a temporary file
 * that only this user can read, never on the command line, where `ps` and shell history
 * would show it. The file is removed again, whether or not the call worked.
 */
async function putParameter(
  options: Aws & KeyFiles,
  name: string,
  type: "SecureString" | "String",
  text: string,
  temporary: string,
): Promise<void> {
  const files = options.files ?? fsp;
  const path = join(options.dir, temporary);
  try {
    await files.mkdir(options.dir, { recursive: true, mode: 0o700 });
    await files.rm(path, { force: true });
    await files.writeFile(path, text, { mode: 0o600, flag: "wx" });
    await options.run(
      "aws",
      [
        "ssm",
        "put-parameter",
        "--name",
        name,
        "--type",
        type,
        "--overwrite",
        "--value",
        `file://${path}`,
      ],
      options.env,
    );
  } finally {
    await files.rm(path, { force: true }).catch(() => undefined);
  }
}

/** What the deploy says and does while it stores a secret. */
export interface SecretsOptions extends Aws, KeyFiles {
  readonly report: Report;
  readonly dryRun: boolean;
}

/** What a dry run says it would run, with … in place of the value. */
function wouldPut(report: Report, name: string, type: string): void {
  report.say(
    `   would run: aws ssm put-parameter --name ${name} --type ${type} --overwrite --value …`,
  );
}

/**
 * Makes a new signing key pair (RSA 2048) on this laptop. The public half goes to
 * Parameter Store and is kept as `.deploy/signing-public.pem`, where Terraform reads it
 * for CloudFront. The private half goes only to Parameter Store, as a SecureString: it is
 * on no disk but a temporary file that is removed at once.
 *
 * The public half goes first and the private half last, so that the private parameter,
 * which the deploy takes as "the keys exist", is there only when both are.
 */
export async function newKeys(options: SecretsOptions): Promise<void> {
  const { report, dryRun } = options;
  if (dryRun) {
    report.say(
      "   would make a new signing key pair (RSA 2048) on this laptop",
    );
    wouldPut(report, parameters.signingPublic, "String");
    wouldPut(report, parameters.signingKey, "SecureString");
    return;
  }
  try {
    const { publicKey, privateKey } = await promisify(generateKeyPair)("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    await putParameter(
      options,
      parameters.signingPublic,
      "String",
      publicKey,
      "signing-public.tmp",
    );
    await putParameter(
      options,
      parameters.signingKey,
      "SecureString",
      privateKey,
      "signing-key.tmp",
    );
    await keepPublicKey(options.files ?? fsp, options.dir, publicKey);
    report.say(
      "   a new signing key pair is stored (the private key only in Parameter Store)",
    );
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    throw new DeployError(
      "keys",
      `the new keys were not stored: ${tail(why)}\nIf this stopped halfway, run new-keys again before anything else.`,
      { cause: error },
    );
  }
}

/**
 * A public key that is only for planning: Terraform needs one to plan when no real pair
 * exists yet. It is made on this laptop, with no private half kept, and is never
 * uploaded. Answers its path; the caller removes it with `removeStandIn`.
 */
export async function standInPublicKey(options: KeyFiles): Promise<string> {
  const files = options.files ?? fsp;
  const { publicKey } = await promisify(generateKeyPair)("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  await files.mkdir(options.dir, { recursive: true, mode: 0o700 });
  const path = join(options.dir, standInFile);
  await files.writeFile(path, publicKey, { mode: 0o600 });
  return path;
}

/** Removes the stand-in key. Not being there is fine. */
export async function removeStandIn(options: KeyFiles): Promise<void> {
  const files = options.files ?? fsp;
  await files.rm(join(options.dir, standInFile), { force: true });
}
