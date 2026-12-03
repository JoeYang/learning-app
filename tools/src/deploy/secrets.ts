import { createPublicKey, generateKeyPair } from "node:crypto";
import * as fsp from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { CommandFailed, DeployError, type Env, type Runner, tail } from "./run";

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
  const path = join(options.dir, publicKeyFile);
  const temporary = `${path}.new`;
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
    await files.mkdir(options.dir, { recursive: true, mode: 0o700 });
    try {
      await files.writeFile(temporary, `${pem}\n`, { mode: 0o600 });
      await files.rename(temporary, path);
    } finally {
      await files.rm(temporary, { force: true }).catch(() => undefined);
    }
    return path;
  } catch (error) {
    throw new DeployError(
      "keys",
      `the public key could not be fetched: ${tail(error instanceof Error ? error.message : String(error))}`,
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
