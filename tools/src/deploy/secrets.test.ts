import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
} from "node:crypto";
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
import * as fsp from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { failed, fakeReport, fakeRunner, type Call } from "../testing/fakes";
import { passcodeMatches } from "../../../packages/api/src/passcode";
import { CommandFailed, DeployError, type Runner } from "./run";
import {
  fetchPublicKey,
  newKeys,
  parameterExists,
  parameters,
  setPasscode,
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
  stat: fsp.stat,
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

/** What each `aws ssm put-parameter` was given, read from its file at the moment of the call. */
interface Put {
  readonly name: string;
  readonly type: string;
  readonly overwrite: boolean;
  readonly value: string;
  readonly mode: number;
  readonly path: string;
}

/** A fake aws that reads the file named by `--value file://...` while the call is on. */
function awsThatStores(
  answer: (put: Put, number: number) => Error | undefined = () => undefined,
) {
  const puts: Put[] = [];
  const fake = fakeRunner((call) => {
    if (call.args[1] !== "put-parameter") {
      return "";
    }
    const at = (flag: string) => call.args[call.args.indexOf(flag) + 1] ?? "";
    const target = at("--value");
    const isFile = target.startsWith("file://");
    const path = target.replace(/^file:\/\//, "");
    const put: Put = {
      name: at("--name"),
      type: at("--type"),
      overwrite: call.args.includes("--overwrite"),
      value: isFile ? readFileSync(path, "utf8") : target,
      mode: isFile ? statSync(path).mode & 0o777 : 0,
      path,
    };
    puts.push(put);
    return answer(put, puts.length);
  });
  return { ...fake, puts };
}

/** Everything the code showed or ran, as lines: none may hold a secret. */
function everythingShown(
  calls: Call[],
  report: ReturnType<typeof fakeReport>,
): string {
  return [
    ...calls.map((call) => call.line),
    ...report.said,
    ...report.noted,
  ].join("\n");
}

describe("newKeys", () => {
  const options = (run: Runner, report = fakeReport(), dryRun = false) => ({
    run,
    env,
    dir: join(dir, ".deploy"),
    report,
    dryRun,
  });

  it("stores the public half as a String, then the private half as a SecureString", async () => {
    const { run, puts } = awsThatStores();
    await newKeys(options(run));
    expect(puts.map((put) => [put.name, put.type, put.overwrite])).toEqual([
      ["/learning-app/signing-public", "String", true],
      ["/learning-app/signing-key", "SecureString", true],
    ]);
  });

  it("makes a real RSA 2048 pair, and the two halves belong together", async () => {
    const { run, puts } = awsThatStores();
    await newKeys(options(run));
    const [publicPart, privatePart] = puts;
    const key = createPrivateKey(privatePart?.value ?? "");
    expect(key.asymmetricKeyType).toBe("rsa");
    expect(key.asymmetricKeyDetails?.modulusLength).toBe(2048);
    expect(createPublicKey(key).export({ type: "spki", format: "pem" })).toBe(
      publicPart?.value,
    );
    expect(publicPart?.value).toMatch(/^-----BEGIN PUBLIC KEY-----/);
  });

  it("hands each value over in a file that only this user can read, by file://", async () => {
    const { run, puts, calls } = awsThatStores();
    await newKeys(options(run));
    for (const [at, put] of puts.entries()) {
      expect(put.mode).toBe(0o600);
      expect(put.path.startsWith(join(dir, ".deploy"))).toBe(true);
      expect(calls[at]?.args).toContain(`file://${put.path}`);
    }
  });

  it("puts no key on any command line or in any line it shows", async () => {
    const { run, calls, puts } = awsThatStores();
    const report = fakeReport();
    await newKeys(options(run, report));
    const shown = everythingShown(calls, report);
    expect(shown).not.toContain("BEGIN");
    expect(shown).not.toContain("PRIVATE");
    for (const put of puts) {
      const body = put.value.split("\n")[1] ?? "";
      expect(body.length).toBeGreaterThan(30);
      expect(shown).not.toContain(body);
    }
  });

  it("keeps the public key as .deploy/signing-public.pem, and the private key nowhere on disk", async () => {
    const { run, puts } = awsThatStores();
    await newKeys(options(run));
    const where = join(dir, ".deploy");
    expect(readdirSync(where)).toEqual(["signing-public.pem"]);
    expect(readFileSync(join(where, "signing-public.pem"), "utf8")).toBe(
      puts[0]?.value,
    );
  });

  it("removes its temporary files after success", async () => {
    const { run, puts } = awsThatStores();
    await newKeys(options(run));
    for (const put of puts) {
      expect(existsSync(put.path)).toBe(false);
    }
  });

  it("makes new keys each time", async () => {
    const first = awsThatStores();
    await newKeys(options(first.run));
    const second = awsThatStores();
    await newKeys(options(second.run));
    expect(first.puts[1]?.value).not.toBe(second.puts[1]?.value);
  });

  it.each([
    ["the public key", 1],
    ["the private key", 2],
  ])(
    "removes its temporary files, writes no public key, and says to run it again, when aws fails on %s",
    async (_name, which) => {
      const { run, puts } = awsThatStores((_put, number) =>
        number === which
          ? failed("An error occurred (AccessDeniedException)")
          : undefined,
      );
      const failure = await newKeys(options(run)).catch(
        (error: unknown) => error,
      );
      expect(failure).toBeInstanceOf(DeployError);
      const { step, message } = failure as DeployError;
      expect(step).toBe("keys");
      expect(message).toContain("AccessDeniedException");
      expect(message).toContain("run new-keys again");
      expect(message).not.toContain("BEGIN");
      for (const put of puts) {
        expect(existsSync(put.path)).toBe(false);
      }
      expect(readdirSync(join(dir, ".deploy"))).toEqual([]);
    },
  );

  it("removes its temporary files when a write fails half-way, and calls aws no more", async () => {
    const { run, calls } = awsThatStores();
    const failure = await newKeys({
      ...options(run),
      files: failingWrite,
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).message).toContain("ENOSPC");
    expect(calls).toEqual([]);
    expect(readdirSync(join(dir, ".deploy"))).toEqual([]);
  });

  it("stops when aws is not installed", async () => {
    const { run } = fakeRunner(
      () => new CommandFailed("aws", [], {}, 'the program "aws" was not found'),
    );
    await expect(newKeys(options(run))).rejects.toThrow(/keys: .*not found/);
    expect(readdirSync(join(dir, ".deploy"))).toEqual([]);
  });

  describe("in a dry run", () => {
    it("runs nothing and writes nothing, and shows the commands with … for the values", async () => {
      const { run, calls } = awsThatStores();
      const report = fakeReport();
      await newKeys(options(run, report, true));
      expect(calls).toEqual([]);
      expect(existsSync(join(dir, ".deploy"))).toBe(false);
      const said = report.said.join("\n");
      expect(said).toContain(
        "would run: aws ssm put-parameter --name /learning-app/signing-public --type String --overwrite --value …",
      );
      expect(said).toContain(
        "would run: aws ssm put-parameter --name /learning-app/signing-key --type SecureString --overwrite --value …",
      );
      expect(said).not.toContain("BEGIN");
    });
  });
});

describe("setPasscode", () => {
  const secret = "blue-42-moon";
  const file = () => join(dir, "passcode.txt");
  const options = (
    run: Runner,
    extra: Partial<Parameters<typeof setPasscode>[0]> = {},
  ) => ({
    run,
    env,
    dir: join(dir, ".deploy"),
    report: fakeReport(),
    dryRun: false,
    file: file(),
    ...extra,
  });

  it("stores the passcode's scrypt hash, as a SecureString, by file://", async () => {
    writeFileSync(file(), `${secret}\n`);
    const { run, puts } = awsThatStores();
    await setPasscode(options(run));
    expect(puts).toHaveLength(1);
    const [put] = puts;
    expect(put?.name).toBe("/learning-app/passcode-hash");
    expect(put?.type).toBe("SecureString");
    expect(put?.overwrite).toBe(true);
    expect(put?.mode).toBe(0o600);
    expect(put?.value).toMatch(/^scrypt\$\d+\$\d+\$\d+\$/);
    // It is the hash that packages/api checks the login against.
    expect(await passcodeMatches(secret, put?.value)).toBe(true);
    expect(await passcodeMatches("blue-42-sun", put?.value)).toBe(false);
  });

  it.each([
    ["a line feed", `${secret}\n`],
    ["a carriage return and a line feed", `${secret}\r\n`],
    ["no end of line", secret],
    ["a byte order mark", `\uFEFF${secret}\n`],
  ])("takes the passcode without %s", async (_name, content) => {
    writeFileSync(file(), content);
    const { run, puts } = awsThatStores();
    await setPasscode(options(run));
    expect(await passcodeMatches(secret, puts[0]?.value)).toBe(true);
  });

  it("keeps spaces inside and around the passcode: they are part of it", async () => {
    writeFileSync(file(), "  a b c d  \n");
    const { run, puts } = awsThatStores();
    await setPasscode(options(run));
    expect(await passcodeMatches("  a b c d  ", puts[0]?.value)).toBe(true);
    expect(await passcodeMatches("a b c d", puts[0]?.value)).toBe(false);
  });

  it("accepts characters that are not ASCII", async () => {
    writeFileSync(file(), "пароль-密码-🔑\n");
    const { run, puts } = awsThatStores();
    await setPasscode(options(run));
    expect(await passcodeMatches("пароль-密码-🔑", puts[0]?.value)).toBe(true);
  });

  it("shows neither the passcode nor its hash on any command line or in any line", async () => {
    writeFileSync(file(), `${secret}\n`);
    const { run, calls, puts } = awsThatStores();
    const report = fakeReport();
    await setPasscode(options(run, { report }));
    const shown = everythingShown(calls, report);
    expect(shown).not.toContain(secret);
    expect(shown).not.toContain(puts[0]?.value ?? "");
    expect(shown).not.toContain("scrypt$");
    expect(shown).toContain("passcode.txt");
  });

  it("removes its temporary file after success", async () => {
    writeFileSync(file(), secret);
    const { run, puts } = awsThatStores();
    await setPasscode(options(run));
    expect(existsSync(puts[0]?.path ?? "")).toBe(false);
    expect(readdirSync(join(dir, ".deploy"))).toEqual([]);
  });

  it("removes its temporary file, and names the step, after a failed aws call", async () => {
    writeFileSync(file(), secret);
    const { run, puts } = awsThatStores(() =>
      failed("An error occurred (AccessDeniedException)"),
    );
    const failure = await setPasscode(options(run)).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("passcode");
    expect((failure as DeployError).message).toContain("AccessDeniedException");
    expect((failure as DeployError).message).not.toContain(secret);
    expect((failure as DeployError).message).not.toContain("scrypt$");
    expect(existsSync(puts[0]?.path ?? "")).toBe(false);
    expect(readdirSync(join(dir, ".deploy"))).toEqual([]);
  });

  it("removes its temporary file after a write that fails half-way, and calls aws no more", async () => {
    writeFileSync(file(), secret);
    const { run, calls } = awsThatStores();
    const failure = await setPasscode(
      options(run, { files: failingWrite }),
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).message).toContain("ENOSPC");
    expect(calls).toEqual([]);
    expect(readdirSync(join(dir, ".deploy"))).toEqual([]);
  });

  describe("refuses a file that is not a good passcode, before aws is called", () => {
    /** What the file holds: text or bytes, "folder" for a folder, undefined for no file at all. */
    const bad: [string, string | Buffer | undefined, RegExp][] = [
      ["an empty file", "", /6 to 200 characters/],
      ["a file with only a line feed", "\n", /6 to 200 characters/],
      ["a short passcode (5)", "abc12\n", /6 to 200 characters/],
      ["a long passcode (201)", `${"a".repeat(201)}\n`, /6 to 200 characters/],
      ["two lines", "abcdef\nghijkl\n", /one line/],
      ["a carriage return inside", "abc\rdefgh\n", /one line/],
      ["a file that is far too big", "a".repeat(5000), /too big/],
      [
        "bytes that are not UTF-8",
        Buffer.from([0x61, 0x62, 0xff, 0xfe, 0x63, 0x64, 0x65]),
        /UTF-8/,
      ],
      ["a missing file", undefined, /is not there/],
      ["a folder", "folder", /not a file/],
    ];
    it.each(bad)("%s", async (name, content, why) => {
      if (name === "a folder") {
        mkdirSync(file());
      } else if (content !== undefined) {
        writeFileSync(file(), content);
      }
      const { run, calls } = awsThatStores();
      const failure = await setPasscode(options(run)).catch(
        (error: unknown) => error,
      );
      expect(failure).toBeInstanceOf(DeployError);
      expect((failure as DeployError).step).toBe("passcode");
      expect((failure as DeployError).message).toMatch(why);
      expect(calls).toEqual([]);
      expect(existsSync(join(dir, ".deploy"))).toBe(false);
    });
  });

  it("does not repeat a refused passcode in its message", async () => {
    writeFileSync(file(), "abc12\n");
    const { run } = awsThatStores();
    const failure = await setPasscode(options(run)).catch(
      (error: unknown) => error,
    );
    expect((failure as DeployError).message).not.toContain("abc12");
  });

  describe("in a dry run", () => {
    it("checks the file, runs nothing, writes nothing, and shows … for the value", async () => {
      writeFileSync(file(), `${secret}\n`);
      const { run, calls } = awsThatStores();
      const report = fakeReport();
      await setPasscode(options(run, { report, dryRun: true }));
      expect(calls).toEqual([]);
      expect(existsSync(join(dir, ".deploy"))).toBe(false);
      const said = report.said.join("\n");
      expect(said).toContain(
        "would run: aws ssm put-parameter --name /learning-app/passcode-hash --type SecureString --overwrite --value …",
      );
      expect(said).toContain("passcode.txt");
      expect(said).not.toContain(secret);
    });

    it("still refuses a file that is not a good passcode", async () => {
      writeFileSync(file(), "abc\n");
      const { run } = awsThatStores();
      await expect(setPasscode(options(run, { dryRun: true }))).rejects.toThrow(
        /passcode: .*6 to 200 characters/,
      );
    });
  });
});
