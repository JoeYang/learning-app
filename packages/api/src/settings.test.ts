import { generateKeyPairSync } from "node:crypto";
import {
  SSMClient,
  type GetParametersCommand,
  type GetParametersCommandOutput,
} from "@aws-sdk/client-ssm";
import { describe, expect, it } from "vitest";
import { keepSettingsFor, settingsReader, type SsmClient } from "./settings";

// A key made for this run: no key is kept in the repo.
const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = rsa.privateKey.export({ type: "pkcs8", format: "pem" });
const elliptic = generateKeyPairSync("ec", { namedCurve: "P-256" });
const ecPem = elliptic.privateKey.export({ type: "pkcs8", format: "pem" });

const site = JSON.stringify({
  domain: "d111.cloudfront.net",
  keyPairId: "K2ABC",
});
const hash = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$stored-by-someone";

/** Parameter Store, as far as the gate uses it: GetParameters with names. */
class FakeStore implements SsmClient {
  readonly values = new Map<string, string>([
    ["/study-site/passcode-hash", hash],
    ["/study-site/signing-key", pem],
    ["/study-site/site", site],
  ]);
  readonly calls: GetParametersCommand["input"][] = [];
  failWith: unknown;
  /** Replaces the answer's Parameters, to try an answer that is not what was asked. */
  answer: GetParametersCommandOutput["Parameters"] | undefined;

  send(command: GetParametersCommand): Promise<GetParametersCommandOutput> {
    this.calls.push(command.input);
    if (this.failWith !== undefined) {
      // A fault that is not an Error object is one of the cases under test.
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      return Promise.reject(this.failWith);
    }
    const names = command.input.Names ?? [];
    const found = names.filter((name) => this.values.has(name));
    return Promise.resolve({
      $metadata: {},
      Parameters:
        this.answer ??
        found.map((name) => ({ Name: name, Value: this.values.get(name) })),
      InvalidParameters: names.filter((name) => !this.values.has(name)),
    });
  }
}

function setup(prefix = "/study-site") {
  const store = new FakeStore();
  let clock = 1_000_000;
  const read = settingsReader(store, prefix, () => clock);
  return {
    store,
    read,
    pass: (seconds: number) => {
      clock += seconds * 1000;
    },
  };
}

describe("settingsReader", () => {
  it("is a client the real SSM client can stand in for", () => {
    const real: SsmClient = new SSMClient({ region: "ap-southeast-2" });
    expect(typeof settingsReader(real, "/study-site")).toBe("function");
  });

  it("reads the three parameters in one call, with decryption", async () => {
    const { store, read } = setup();
    await read();
    expect(store.calls).toHaveLength(1);
    expect(store.calls[0]?.WithDecryption).toBe(true);
    expect([...(store.calls[0]?.Names ?? [])].sort()).toEqual([
      "/study-site/passcode-hash",
      "/study-site/signing-key",
      "/study-site/site",
    ]);
  });

  it("gives the settings the gate needs", async () => {
    const { read } = setup();
    expect(await read()).toEqual({
      domain: "d111.cloudfront.net",
      keyPairId: "K2ABC",
      signingKey: pem,
      passcodeHash: hash,
    });
  });

  it("takes a prefix that ends in a slash", async () => {
    const { store, read } = setup("/study-site/");
    await read();
    expect(store.calls[0]?.Names).toContain("/study-site/site");
  });

  it.each(["", "study-site", "/", "/a b", "/a//b", "/study-site?", "//x"])(
    "refuses the prefix %j when it is made",
    (prefix) => {
      expect(() => settingsReader(new FakeStore(), prefix)).toThrow(
        "PARAMETER_PREFIX",
      );
    },
  );

  it("reads a passcode hash that is not there yet as null, so no passcode is set", async () => {
    const { store, read } = setup();
    store.values.delete("/study-site/passcode-hash");
    expect((await read()).passcodeHash).toBeNull();
  });

  it("reads a passcode hash that is empty as null", async () => {
    const { store, read } = setup();
    store.values.set("/study-site/passcode-hash", "");
    expect((await read()).passcodeHash).toBeNull();
  });

  it("passes on a stored hash as it is, damaged or not: only the matcher judges it", async () => {
    const { store, read } = setup();
    store.values.set("/study-site/passcode-hash", "damaged");
    expect((await read()).passcodeHash).toBe("damaged");
  });
});

describe("settingsReader checks what it reads", () => {
  it.each([
    ["the signing key is missing", "/study-site/signing-key"],
    ["the site is missing", "/study-site/site"],
  ])("fails when %s, and names it", async (_name, parameter) => {
    const { store, read } = setup();
    store.values.delete(parameter);
    await expect(read()).rejects.toThrow(parameter);
  });

  it.each([
    ["is not JSON", "{half"],
    ["is a list", "[1]"],
    ["is a string", '"d111.cloudfront.net"'],
    ["is null", "null"],
    ["has no domain", '{"keyPairId":"K2ABC"}'],
    ["has no key pair id", '{"domain":"d111.cloudfront.net"}'],
    ["has a domain that is not text", '{"domain":7,"keyPairId":"K2ABC"}'],
    [
      "has a domain with a scheme",
      '{"domain":"https://d111.cloudfront.net","keyPairId":"K2ABC"}',
    ],
    [
      "has a domain with a path",
      '{"domain":"d111.cloudfront.net/x","keyPairId":"K2ABC"}',
    ],
    [
      "has a domain with capitals",
      '{"domain":"D111.cloudfront.net","keyPairId":"K2ABC"}',
    ],
    ["has a domain with a space", '{"domain":"d111 .net","keyPairId":"K2ABC"}'],
    ["has a domain with a quote", '{"domain":"a\\"b.net","keyPairId":"K2ABC"}'],
    ["has an empty domain", '{"domain":"","keyPairId":"K2ABC"}'],
    [
      "has a key pair id that is not text",
      '{"domain":"d111.cloudfront.net","keyPairId":5}',
    ],
    [
      "has a key pair id with a semicolon",
      '{"domain":"d111.cloudfront.net","keyPairId":"K2;ABC"}',
    ],
    [
      "has an empty key pair id",
      '{"domain":"d111.cloudfront.net","keyPairId":""}',
    ],
  ])("fails when the site %s", async (_name, value) => {
    const { store, read } = setup();
    store.values.set("/study-site/site", value);
    await expect(read()).rejects.toThrow("/study-site/site");
  });

  it.each([
    ["is not a key", "not a key"],
    ["is empty", ""],
    ["is half a key", pem.slice(0, 120)],
    ["is not an RSA key", ecPem],
  ])(
    "fails when the signing key %s, and does not show it",
    async (_name, value) => {
      const { store, read } = setup();
      store.values.set("/study-site/signing-key", value);
      const error = await read().catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain("/study-site/signing-key");
      if (value.length > 20) {
        expect((error as Error).message).not.toContain(value.slice(0, 20));
      }
    },
  );
});

describe("settingsReader keeps what it read", () => {
  it("reads once for 300 seconds, so a warm container does not call Parameter Store each time", async () => {
    expect(keepSettingsFor).toBe(300_000);
    const { store, read, pass } = setup();
    const first = await read();
    pass(299);
    expect(await read()).toBe(first);
    expect(store.calls).toHaveLength(1);
  });

  it("reads again after 300 seconds, so a new passcode works within minutes", async () => {
    const { store, read, pass } = setup();
    await read();
    store.values.set("/study-site/passcode-hash", "a new hash");
    pass(300);
    expect((await read()).passcodeHash).toBe("a new hash");
    expect(store.calls).toHaveLength(2);
  });
});

describe("settingsReader when Parameter Store fails", () => {
  const faults = [
    [
      "a refused connection",
      Object.assign(new Error("connect ECONNREFUSED"), {
        code: "ECONNREFUSED",
      }),
    ],
    [
      "a timeout",
      Object.assign(new Error("timed out"), { name: "TimeoutError" }),
    ],
    [
      "throttling",
      Object.assign(new Error("slow down"), { name: "ThrottlingException" }),
    ],
    [
      "a refusal of access",
      Object.assign(new Error("not allowed"), {
        name: "AccessDeniedException",
      }),
    ],
    ["something that is not an Error", "boom"],
  ] as const;

  it.each(faults)("fails for %s", async (_name, fault) => {
    const { store, read } = setup();
    store.failWith = fault;
    await expect(read()).rejects.toBeDefined();
  });

  it.each([
    ["no parameters at all", []],
    [
      "parameters with no values",
      [{ Name: "/study-site/signing-key" }, { Name: "/study-site/site" }],
    ],
    ["parameters with no names", [{ Value: pem }, { Value: site }]],
  ])("fails for an answer with %s", async (_name, answer) => {
    const { store, read } = setup();
    store.answer = answer;
    await expect(read()).rejects.toThrow("/study-site/");
  });

  it("fails for an answer that has no Parameters at all", async () => {
    const { store, read } = setup();
    store.send = () => Promise.resolve({ $metadata: {} });
    await expect(read()).rejects.toThrow("/study-site/");
  });

  it("never keeps a failure: the next call asks again and can succeed", async () => {
    const { store, read } = setup();
    store.failWith = new Error("connect ECONNREFUSED");
    await expect(read()).rejects.toThrow();
    store.failWith = undefined;
    expect((await read()).domain).toBe("d111.cloudfront.net");
    expect(store.calls).toHaveLength(2);
  });

  it("never keeps a settings error either", async () => {
    const { store, read } = setup();
    store.values.set("/study-site/site", "{half");
    await expect(read()).rejects.toThrow();
    store.values.set("/study-site/site", site);
    expect((await read()).keyPairId).toBe("K2ABC");
  });

  it("does not serve old settings when a refresh fails", async () => {
    const { store, read, pass } = setup();
    await read();
    pass(301);
    store.failWith = new Error("down");
    await expect(read()).rejects.toThrow();
  });
});
