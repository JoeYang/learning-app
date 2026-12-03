import { createPublicKey, generateKeyPairSync } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import * as fsp from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { failed, fakeRunner } from "../testing/fakes";
import { CommandFailed, DeployError } from "./run";
import {
  fetchPublicKey,
  parameterExists,
  parameters,
  standInPublicKey,
  type Files,
} from "./secrets";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "secrets-test-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const env = { AWS_ACCESS_KEY_ID: "ASIATESTONLY", PATH: "/usr/bin" };

const publicPem = (): string =>
  // A real public key, made for the test: the code checks that it is one.
  generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  }).publicKey;

describe("the parameter names", () => {
  it("are the three that packages/api reads, under the prefix infra/main.tf sets", () => {
    expect(parameters).toEqual({
      passcodeHash: "/learning-app/passcode-hash",
      signingKey: "/learning-app/signing-key",
      signingPublic: "/learning-app/signing-public",
    });
    const main = readFileSync(
      new URL("../../../infra/main.tf", import.meta.url),
      "utf8",
    );
    expect(main).toMatch(/^\s*name\s*=\s*"learning-app"/m);
    expect(main).toMatch(/parameter_prefix\s*=\s*"\/\$\{local\.name\}"/);
    const reader = readFileSync(
      new URL("../../../packages/api/src/settings.ts", import.meta.url),
      "utf8",
    );
    for (const leaf of ["passcode-hash", "signing-key"]) {
      expect(reader).toContain(`/${leaf}\``);
    }
  });
});

describe("parameterExists", () => {
  it("asks for the name only, with the given environment, and answers true when found", async () => {
    const { run, calls } = fakeRunner(() => "/learning-app/signing-key\n");
    await expect(
      parameterExists(parameters.signingKey, { run, env }),
    ).resolves.toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.line).toBe(
      "aws ssm get-parameter --name /learning-app/signing-key --query Parameter.Name --output text",
    );
    expect(calls[0]?.env).toBe(env);
  });

  it("answers false when Parameter Store says ParameterNotFound", async () => {
    const { run } = fakeRunner(() =>
      failed(
        "An error occurred (ParameterNotFound) when calling the GetParameter operation:",
        254,
      ),
    );
    await expect(
      parameterExists(parameters.passcodeHash, { run, env }),
    ).resolves.toBe(false);
  });

  it.each([
    "An error occurred (AccessDeniedException) when calling the GetParameter operation",
    "An error occurred (ExpiredTokenException): The security token included in the request is expired",
    "Could not connect to the endpoint URL: https://ssm.ap-southeast-2.amazonaws.com/",
    "Unable to locate credentials",
  ])("passes on any other failure: %s", async (stderr) => {
    const { run } = fakeRunner(() => failed(stderr, 254));
    await expect(
      parameterExists(parameters.passcodeHash, { run, env }),
    ).rejects.toBeInstanceOf(CommandFailed);
  });

  it("passes on a missing aws program, too", async () => {
    const { run } = fakeRunner(
      () => new CommandFailed("aws", [], {}, 'the program "aws" was not found'),
    );
    await expect(
      parameterExists(parameters.passcodeHash, { run, env }),
    ).rejects.toThrow(/not found/);
  });
});

/** Files whose writing leaves half a file and fails, as a full disk does. */
const failingWrite: Files = {
  mkdir: fsp.mkdir,
  readFile: fsp.readFile,
  rename: fsp.rename,
  rm: fsp.rm,
  writeFile: (async (path: string) => {
    await fsp.writeFile(path, "half");
    throw new Error("ENOSPC: no space left on device");
  }) as Files["writeFile"],
};

describe("fetchPublicKey", () => {
  it("fetches the public half from Parameter Store and keeps it in .deploy/", async () => {
    const pem = publicPem();
    const { run, calls } = fakeRunner(() => pem);
    const where = join(dir, ".deploy");
    const path = await fetchPublicKey({ run, env, dir: where });
    expect(path).toBe(join(where, "signing-public.pem"));
    expect(readFileSync(path, "utf8")).toBe(pem);
    expect(calls[0]?.line).toBe(
      "aws ssm get-parameter --name /learning-app/signing-public --query Parameter.Value --output text",
    );
  });

  it.each([
    ["nothing", ""],
    ["text that is not a key", "None"],
    [
      "a private key",
      "-----BEGIN PRIVATE KEY-----\nMIIE\n-----END PRIVATE KEY-----\n",
    ],
    [
      "a damaged public key",
      "-----BEGIN PUBLIC KEY-----\nnot base64 at all\n-----END PUBLIC KEY-----\n",
    ],
  ])("refuses %s, and writes nothing", async (_name, answer) => {
    const { run } = fakeRunner(() => answer);
    const where = join(dir, ".deploy");
    const failure = await fetchPublicKey({ run, env, dir: where }).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("keys");
    expect(existsSync(join(where, "signing-public.pem"))).toBe(false);
  });

  it("keeps no half-written file when the write fails, and stops with the step named", async () => {
    const { run } = fakeRunner(() => publicPem());
    const where = join(dir, ".deploy");
    await expect(
      fetchPublicKey({ run, env, dir: where, files: failingWrite }),
    ).rejects.toThrow(/keys: .*ENOSPC/);
    expect(readdirSync(where)).toEqual([]);
  });

  it("stops with the step named when Parameter Store cannot be read", async () => {
    const { run } = fakeRunner(() => failed("AccessDeniedException"));
    await expect(
      fetchPublicKey({ run, env, dir: join(dir, ".deploy") }),
    ).rejects.toThrow(/keys: .*AccessDeniedException/);
  });
});

describe("standInPublicKey", () => {
  it("makes a real public key on this laptop, runs nothing, and keeps no private key", async () => {
    const where = join(dir, ".deploy");
    const path = await standInPublicKey({ dir: where });
    const pem = readFileSync(path, "utf8");
    expect(createPublicKey(pem).asymmetricKeyType).toBe("rsa");
    expect(path).toBe(join(where, "standin-public.pem"));
    expect(readdirSync(where)).toEqual(["standin-public.pem"]);
    for (const name of readdirSync(where)) {
      expect(readFileSync(join(where, name), "utf8")).not.toContain("PRIVATE");
    }
  });

  it("makes a different one each time", async () => {
    const one = readFileSync(
      await standInPublicKey({ dir: join(dir, "one") }),
      "utf8",
    );
    const two = readFileSync(
      await standInPublicKey({ dir: join(dir, "two") }),
      "utf8",
    );
    expect(one).not.toBe(two);
  });

  it("replaces an old stand-in, and does not touch the real public key", async () => {
    const where = join(dir, ".deploy");
    await standInPublicKey({ dir: where });
    writeFileSync(join(where, "signing-public.pem"), "real");
    await standInPublicKey({ dir: where });
    expect(readFileSync(join(where, "signing-public.pem"), "utf8")).toBe(
      "real",
    );
    expect(readdirSync(where).sort()).toEqual([
      "signing-public.pem",
      "standin-public.pem",
    ]);
  });
});
