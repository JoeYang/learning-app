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
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { failed, fakeRunner, type Answer, type Call } from "../testing/fakes";
import { made, world } from "../testing/world";
import {
  newKeysAction,
  newOwnerTokenAction,
  publishAction,
  setPasscodeAction,
} from "./deploy";
import type { Fetcher, Reply } from "./publish";
import { DeployError } from "./run";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "actions-test-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const signInLine =
  "aws configure export-credentials --profile deploy --format process";
const keys = {
  AccessKeyId: "ASIAEXAMPLEKEYID",
  SecretAccessKey: "wJalrXUtnFEMI/EXAMPLESECRETKEY",
};

/** A pretend aws that signs in, and stores whatever it is given. */
function machine(fail?: (call: Call) => Error | undefined) {
  const fake = fakeRunner((call): Answer => {
    const failure = fail?.(call);
    if (failure !== undefined) {
      return failure;
    }
    return call.line === signInLine ? JSON.stringify(keys) : "";
  });
  const said: string[] = [];
  const options = (extra: { dryRun?: boolean; file?: string } = {}) => ({
    profile: "deploy",
    dryRun: false,
    root,
    run: fake.run,
    say: (line: string) => said.push(line),
    base: { PATH: "/usr/bin" },
    ...extra,
  });
  return { ...fake, said, options };
}

const puts = (m: ReturnType<typeof machine>) =>
  m.lines().filter((line) => line.includes("put-parameter"));

describe("set-passcode", () => {
  const writePasscode = (text = "blue-42-moon\n") => {
    mkdirSync(join(root, "private"), { recursive: true });
    writeFileSync(join(root, "private/passcode.txt"), text);
  };

  it("signs in first, stores the hash, and says to delete the file", async () => {
    writePasscode();
    const m = machine();
    await setPasscodeAction({ ...m.options(), file: "private/passcode.txt" });
    expect(m.calls[0]?.line).toBe(signInLine);
    expect(puts(m)).toHaveLength(1);
    expect(puts(m)[0]).toContain(
      "--name /learning-app/passcode-hash --type SecureString",
    );
    expect(m.said).toContain(
      "The passcode is set. Delete private/passcode.txt now.",
    );
  });

  it("reads a relative file from the root of the repository", async () => {
    writePasscode();
    const m = machine();
    await expect(
      setPasscodeAction({ ...m.options(), file: "private/passcode.txt" }),
    ).resolves.toBeUndefined();
    await expect(
      setPasscodeAction({ ...m.options(), file: "private/nothing.txt" }),
    ).rejects.toThrow(/is not there/);
  });

  it("stops at once when it cannot sign in, and reads no file", async () => {
    writePasscode();
    const m = machine((call) =>
      call.line === signInLine ? failed("no such profile") : undefined,
    );
    await expect(
      setPasscodeAction({ ...m.options(), file: "private/passcode.txt" }),
    ).rejects.toThrow(/sign in: could not sign in with the deploy profile/);
    expect(m.lines()).toEqual([signInLine]);
  });

  it("stops at a passcode that is not good, with nothing stored and no dry-run ending", async () => {
    writePasscode("abc\n");
    const m = machine();
    const failure = await setPasscodeAction({
      ...m.options(),
      file: "private/passcode.txt",
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("passcode");
    expect(puts(m)).toEqual([]);
    expect(m.said.join("\n")).not.toContain("Dry run");
  });

  it("stops at a failed store, and names the step", async () => {
    writePasscode();
    const m = machine((call) =>
      call.line.includes("put-parameter")
        ? failed("AccessDeniedException")
        : undefined,
    );
    await expect(
      setPasscodeAction({ ...m.options(), file: "private/passcode.txt" }),
    ).rejects.toThrow(/passcode: .*AccessDeniedException/);
  });

  describe("in a dry run", () => {
    it("stores nothing, and ends with the line that says so", async () => {
      writePasscode();
      const m = machine();
      await setPasscodeAction({
        ...m.options({ dryRun: true }),
        file: "private/passcode.txt",
      });
      expect(puts(m)).toEqual([]);
      expect(m.said.at(-1)).toBe("Dry run: nothing was changed on AWS.");
      expect(m.said.join("\n")).toContain(
        "would store the hash of the passcode in passcode.txt",
      );
      expect(m.said.join("\n")).not.toContain("Delete");
    });

    it("signs in if it can, and notes it and goes on if it cannot", async () => {
      writePasscode();
      const m = machine((call) =>
        call.line === signInLine ? failed("no such profile") : undefined,
      );
      await setPasscodeAction({
        ...m.options({ dryRun: true }),
        file: "private/passcode.txt",
      });
      expect(m.said.at(-2)).toBe("Dry run: nothing was changed on AWS.");
      expect(m.said.at(-1)).toMatch(
        /^Note: could not sign in with the deploy profile/,
      );
    });

    it("still refuses a passcode that is not good, and shows the notes it has", async () => {
      writePasscode("abc\n");
      const m = machine((call) =>
        call.line === signInLine ? failed("no such profile") : undefined,
      );
      await expect(
        setPasscodeAction({
          ...m.options({ dryRun: true }),
          file: "private/passcode.txt",
        }),
      ).rejects.toThrow(/6 to 200 characters/);
      expect(m.said.at(-1)).toMatch(/^Note: could not sign in/);
    });
  });
});

describe("new-keys", () => {
  it("signs in first, stores the pair, and says that every device logs in again", async () => {
    const m = machine();
    await newKeysAction(m.options());
    expect(m.calls[0]?.line).toBe(signInLine);
    expect(puts(m).map((line) => /--name (\S+)/.exec(line)?.[1])).toEqual([
      "/learning-app/signing-public",
      "/learning-app/signing-key",
    ]);
    expect(m.said.at(-1)).toContain("every device must then log in again");
    expect(readdirSync(join(root, ".deploy"))).toEqual(["signing-public.pem"]);
  });

  it("stops, names the step and says to run it again, when a store fails", async () => {
    const m = machine((call) =>
      call.line.includes("signing-key")
        ? failed("ThrottlingException")
        : undefined,
    );
    const failure = await newKeysAction(m.options()).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("keys");
    expect((failure as DeployError).message).toContain("run new-keys again");
    expect(m.said.join("\n")).not.toContain("every device");
  });

  it("makes nothing in a dry run, and ends with the line that says so", async () => {
    const m = machine();
    await newKeysAction(m.options({ dryRun: true }));
    expect(puts(m)).toEqual([]);
    expect(existsSync(join(root, ".deploy"))).toBe(false);
    expect(m.said).toContain("Dry run: nothing was changed on AWS.");
    expect(m.said.join("\n")).toContain("would make a new signing key pair");
  });
});

describe("new-owner-token", () => {
  const tokenFile = () => join(root, ".deploy/owner-token");

  it("signs in first, stores the hash only, writes the token for this user alone, and says where the token is", async () => {
    const m = machine();
    await newOwnerTokenAction(m.options());
    expect(m.calls[0]?.line).toBe(signInLine);
    expect(puts(m).map((line) => /--name (\S+)/.exec(line)?.[1])).toEqual([
      "/learning-app/owner-token-hash",
    ]);
    expect(readdirSync(join(root, ".deploy"))).toEqual(["owner-token"]);
    expect(statSync(tokenFile()).mode & 0o777).toBe(0o600);
    const said = m.said.join("\n");
    expect(said).toContain(tokenFile());
    expect(said).toContain("STUDY_OWNER_TOKEN");
    expect(said).toContain("5 minutes");
  });

  it("shows neither the token nor its hash", async () => {
    const m = machine();
    await newOwnerTokenAction(m.options());
    const token = readFileSync(tokenFile(), "utf8").trim();
    const shown = [...m.lines(), ...m.said].join("\n");
    expect(shown).not.toContain(token);
    expect(shown).not.toMatch(/[0-9a-f]{64}/);
  });

  it("replaces a token that is there: a new one, and the old file is gone", async () => {
    mkdirSync(join(root, ".deploy"), { recursive: true });
    writeFileSync(tokenFile(), "old-token\n", { mode: 0o600 });
    const m = machine();
    await newOwnerTokenAction(m.options());
    expect(readFileSync(tokenFile(), "utf8")).not.toBe("old-token\n");
    expect(readdirSync(join(root, ".deploy"))).toEqual(["owner-token"]);
  });

  it("stops, names the step, keeps the old token and does not say it is done, when the store fails", async () => {
    mkdirSync(join(root, ".deploy"), { recursive: true });
    writeFileSync(tokenFile(), "old-token\n", { mode: 0o600 });
    const m = machine((call) =>
      call.line.includes("owner-token-hash")
        ? failed("ThrottlingException")
        : undefined,
    );
    const failure = await newOwnerTokenAction(m.options()).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("owner token");
    expect((failure as DeployError).message).toContain("old token still works");
    expect(readFileSync(tokenFile(), "utf8")).toBe("old-token\n");
    expect(m.said.join("\n")).not.toContain("STUDY_OWNER_TOKEN");
  });

  it("stops at the sign-in when it fails, and stores nothing", async () => {
    const m = machine((call) =>
      call.line === signInLine ? failed("the sso session expired") : undefined,
    );
    const failure = await newOwnerTokenAction(m.options()).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    expect(puts(m)).toEqual([]);
    expect(existsSync(join(root, ".deploy"))).toBe(false);
  });

  it("makes nothing in a dry run, and ends with the line that says so", async () => {
    const m = machine();
    await newOwnerTokenAction(m.options({ dryRun: true }));
    expect(puts(m)).toEqual([]);
    expect(existsSync(join(root, ".deploy"))).toBe(false);
    expect(m.said).toContain("Dry run: nothing was changed on AWS.");
    expect(m.said.join("\n")).toContain("would make a new owner token");
    expect(m.said.join("\n")).not.toContain("STUDY_OWNER_TOKEN");
  });
});

describe("publish", () => {
  const loginPage = "<label>Passcode</label>";
  const answers: Record<string, Reply> = {
    "/": { status: 403, frameOptions: "SAMEORIGIN", body: loginPage },
    "/login.html": { status: 200, frameOptions: "SAMEORIGIN", body: loginPage },
    "/api/ping": { status: 403, frameOptions: null, body: "" },
    "/items/probe.html": { status: 403, frameOptions: null, body: "" },
    "/spike/index.html": { status: 403, frameOptions: null, body: "" },
  };
  const fetcher =
    (change: Record<string, Reply> = {}): Fetcher =>
    (url) => {
      const path = url.replace(`https://${made.domain}`, "");
      return Promise.resolve(
        change[path] ??
          answers[path] ?? { status: 404, frameOptions: null, body: "" },
      );
    };

  function pretend(extra: Parameters<typeof world>[1] = {}) {
    const w = world(root, extra);
    const said: string[] = [];
    const options = (more: { dryRun?: boolean; fetcher?: Fetcher } = {}) => ({
      profile: "deploy",
      dryRun: false,
      root,
      run: w.run,
      say: (line: string) => said.push(line),
      base: { PATH: "/usr/bin" },
      fetcher: fetcher(),
      ...more,
    });
    return { ...w, said, options };
  }

  it("signs in first, builds, uploads, tells CloudFront, checks the gate, and says where", async () => {
    const p = pretend();
    const address = await publishAction(p.options());
    expect(address).toBe(`https://${made.domain}/`);
    expect(p.calls[0]?.line).toBe(signInLine);
    expect(
      p
        .lines()
        .slice(1)
        .map((line) => line.split(" ").slice(0, 2).join(" ")),
    ).toEqual([
      "npm run",
      "npm run",
      "terraform -chdir=" + join(root, "infra"),
      "aws s3",
      "aws s3",
      "aws cloudfront",
    ]);
    expect(p.said.at(-1)).toBe(`Published: https://${made.domain}/`);
    expect(p.said.join("\n")).toContain("ok      /login.html");
  });

  it("does not run checks, tests, Terraform's plan or the keys: it only publishes", async () => {
    const p = pretend();
    await publishAction(p.options());
    const lines = p.lines().join("\n");
    expect(lines).not.toContain("git status");
    expect(lines).not.toContain("npm test");
    expect(lines).not.toContain(" plan ");
    expect(lines).not.toContain("ssm");
  });

  it("stops, and does not say Published, when the gate is not as it should be", async () => {
    const p = pretend();
    const open = fetcher({
      "/items/probe.html": { status: 200, frameOptions: null, body: "an item" },
    });
    const failure = await publishAction(p.options({ fetcher: open })).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("smoke check");
    expect(p.said.join("\n")).not.toContain("Published:");
  });

  it("stops, and uploads nothing, when Terraform has made nothing", async () => {
    const p = pretend({ outputs: {} });
    await expect(publishAction(p.options())).rejects.toThrow(
      /run deploy first/,
    );
    expect(p.changes()).toEqual([]);
  });

  it("in a dry run, changes nothing and ends with the line that says so", async () => {
    const p = pretend();
    await publishAction(p.options({ dryRun: true }));
    expect(p.changes()).toEqual([]);
    expect(p.said).toContain("Dry run: nothing was changed on AWS.");
    expect(p.said.join("\n")).not.toContain("Published:");
    expect(p.said.join("\n")).not.toContain(
      "What a browser with no cookies gets",
    );
  });
});
