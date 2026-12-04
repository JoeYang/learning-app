import {
  createHash,
  createPublicKey,
  generateKeyPair,
  randomBytes,
} from "node:crypto";
import * as fsp from "node:fs/promises";
import { basename, join } from "node:path";
import { promisify } from "node:util";
import { hashPasscode } from "@joes-learning-app/api";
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
 * `site`, and `owner-token-hash` when it is set. `signing-public` is the deploy
 * command's own copy of the key's public half, so that a laptop without .deploy/ can
 * fetch it.
 */
const prefix = "/learning-app";

export const parameters = {
  passcodeHash: `${prefix}/passcode-hash`,
  ownerTokenHash: `${prefix}/owner-token-hash`,
  signingKey: `${prefix}/signing-key`,
  signingPublic: `${prefix}/signing-public`,
} as const;

/** Where the owner token is kept on this laptop, in the deploy's private folder (.deploy/). */
export const ownerTokenFile = "owner-token";

/** The public key of the cookies' key pair, as Terraform reads it (infra/main.tf). */
export const publicKeyFile = "signing-public.pem";
const standInFile = "standin-public.pem";

/** The file functions that the secrets use. A test gives it faults. */
export type Files = Pick<
  typeof fsp,
  "mkdir" | "readFile" | "rename" | "rm" | "stat" | "writeFile"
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
 * Makes a new owner token, or replaces the old one (design 5.4). The token is 32 random
 * bytes in base64url. Only its SHA-256, in hex, goes to Parameter Store, as a SecureString
 * over the old hash, for the Lambda to compare with; the token itself is written to
 * `<dir>/owner-token`, readable by this user only, for the MCP server to read through
 * STUDY_OWNER_TOKEN. Neither is on a command line or in a line that is shown: the hash
 * goes by `file://` of a private temporary file, as the passcode's does, and what is
 * printed is the path of the token's file.
 *
 * The order keeps a token that works at every step. The new token is written to a
 * temporary file first; then the hash is stored; and only then is the file moved over the
 * old token file. A failed aws call leaves the old token and the old hash, which still
 * agree. A move that fails after the hash is stored leaves the new token in the
 * temporary file, which is the only copy that works, so it is kept and its path said.
 * A Lambda keeps its settings for 5 minutes, so the old token works for up to that long.
 * Answers the path of the token's file.
 */
export async function newOwnerToken(options: SecretsOptions): Promise<string> {
  const { report, dryRun } = options;
  const path = join(options.dir, ownerTokenFile);
  if (dryRun) {
    report.say(
      "   would make a new owner token (32 random bytes) on this laptop",
    );
    wouldPut(report, parameters.ownerTokenHash, "SecureString");
    report.say(`   would write the token to ${path}, for this user only`);
    return path;
  }
  const files = options.files ?? fsp;
  const temporary = `${path}.new`;
  let stored = false;
  let moved = false;
  try {
    const token = randomBytes(32).toString("base64url");
    await files.mkdir(options.dir, { recursive: true, mode: 0o700 });
    await files.rm(temporary, { force: true });
    await files.writeFile(temporary, `${token}\n`, { mode: 0o600, flag: "wx" });
    await putParameter(
      options,
      parameters.ownerTokenHash,
      "SecureString",
      createHash("sha256").update(token).digest("hex"),
      "owner-token-hash.tmp",
    );
    stored = true;
    await files.rename(temporary, path);
    moved = true;
    report.say(
      `   a new owner token is stored: its hash in Parameter Store, the token in ${path}`,
    );
    return path;
  } catch (error) {
    const why = tail(error instanceof Error ? error.message : String(error));
    throw new DeployError(
      "owner token",
      stored
        ? `the new owner token's hash is stored, but its file could not be put in place: ${why}\nThe new token is in ${temporary}: move it to ${path}. The old token no longer works once the Lambda has read the new hash (within 5 minutes).`
        : `the new owner token was not stored: ${why}\nThe old token still works.`,
      { cause: error },
    );
  } finally {
    // After a hash that is stored, the temporary file holds the only token that works.
    if (!stored || moved) {
      await files.rm(temporary, { force: true }).catch(() => undefined);
    }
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

/** A passcode file holds one line of at most 200 characters, which is 800 bytes in UTF-8. */
const biggestPasscodeFile = 4096;

/**
 * The passcode in a file: one line, without its line end. Spaces are part of the passcode.
 * A file that holds more, or is not UTF-8 text, is refused: a passcode read wrongly would
 * be stored, and nobody could log in.
 */
async function readPasscode(file: string, files: Files): Promise<string> {
  let info;
  try {
    info = await files.stat(file);
  } catch (error) {
    if ((error as { code?: unknown }).code === "ENOENT") {
      throw new Error(`the passcode file ${file} is not there`, {
        cause: error,
      });
    }
    throw error;
  }
  if (!info.isFile()) {
    throw new Error(`${file} is not a file`);
  }
  if (info.size > biggestPasscodeFile) {
    throw new Error(`${file} is too big for a passcode: it holds one line`);
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(
      await files.readFile(file),
    );
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`${file} is not UTF-8 text`, { cause: error });
    }
    throw error;
  }
  const line = text.replace(/^\uFEFF/, "").replace(/\r?\n$/, "");
  if (/[\r\n]/.test(line)) {
    throw new Error(`${file} must hold one line: the passcode`);
  }
  return line;
}

export interface PasscodeOptions extends SecretsOptions {
  /** The file that holds the passcode, on one line. */
  readonly file: string;
}

/**
 * Stores the passcode's hash, never the passcode: the file is read and checked first (one
 * line, 6 to 200 characters), so that a refused file calls AWS not at all. The hash is
 * the one packages/api checks a login against, and goes in as a SecureString through a
 * private temporary file, as the keys do. The file is the person's to delete afterwards.
 */
export async function setPasscode(options: PasscodeOptions): Promise<void> {
  const { file, report, dryRun } = options;
  try {
    const hash = await hashPasscode(
      await readPasscode(file, options.files ?? fsp),
    );
    if (dryRun) {
      report.say(
        `   would store the hash of the passcode in ${basename(file)}`,
      );
      wouldPut(report, parameters.passcodeHash, "SecureString");
      return;
    }
    await putParameter(
      options,
      parameters.passcodeHash,
      "SecureString",
      hash,
      "passcode-hash.tmp",
    );
    report.say(`   the passcode in ${basename(file)} is stored, as a hash`);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    throw new DeployError(
      "passcode",
      `the passcode was not set: ${tail(why)}`,
      {
        cause: error,
      },
    );
  }
}
