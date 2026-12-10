import { createHash } from "node:crypto";
import { OWNER_TOKEN_HEADER } from "@joes-learning-app/schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { limits } from "../login";
import { MemoryTries } from "../testing/memory-tries";
import type { Request, Settings } from "../types";
import { checkOwner, type OwnerGate } from "./token";

// Spies on the comparison, and keeps the real one behind it.
const compared = vi.hoisted(() => [] as [number, number][]);
vi.mock("node:crypto", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:crypto")>();
  return {
    ...real,
    timingSafeEqual: (a: NodeJS.ArrayBufferView, b: NodeJS.ArrayBufferView) => {
      compared.push([a.byteLength, b.byteLength]);
      return real.timingSafeEqual(a, b);
    },
  };
});

// Made for these tests: nothing of the real token is kept in the repo.
const token = "k3Zp-9LqX2vB7rTn_Wm4sYhD0aUeJcGf1oIiNx5bQ8E";
const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");
const hash = sha256(token);
const now = new Date("2026-12-12T06:30:00Z");

const settings = (over: Partial<Settings> = {}): Settings => ({
  domain: "d111.cloudfront.net",
  keyPairId: "K2ABC",
  signingKey: "not used here",
  passcodeHash: null,
  ownerTokenHash: hash,
  ...over,
});

function request(
  headers: Record<string, string> = {},
  path = "/api/owner/items",
  address = "203.0.113.7",
): Request {
  return {
    method: "GET",
    path,
    headers: { "x-forwarded-for": address, ...headers },
    cookies: [],
    query: {},
  };
}

const withToken = (value: string, address?: string, path?: string) =>
  request({ [OWNER_TOKEN_HEADER]: value }, path, address);

function setup(over: Partial<Settings> = {}) {
  const tries = new MemoryTries();
  const log = vi.fn();
  let clock = now;
  const gate: OwnerGate = {
    settings: () => Promise.resolve(settings(over)),
    tries,
    now: () => clock,
    log,
  };
  return {
    tries,
    log,
    gate,
    at: (time: Date) => {
      clock = time;
    },
  };
}

/** Everything that was logged, as one text. */
const logged = (log: ReturnType<typeof vi.fn>): string =>
  JSON.stringify(log.mock.calls, (_key, part) =>
    part instanceof Error ? part.message : (part as unknown),
  );

beforeEach(() => {
  compared.length = 0;
});

describe("a right token", () => {
  it("passes, and touches no count and writes no log line", async () => {
    const { gate, tries, log } = setup();
    expect(await checkOwner(withToken(token), gate)).toBeUndefined();
    expect(tries.calls).toEqual([]);
    expect(log).not.toHaveBeenCalled();
  });

  it("is compared as two SHA-256 digests of the same length, in constant time", async () => {
    const { gate } = setup();
    await checkOwner(withToken(token), gate);
    await checkOwner(withToken("short"), gate);
    await checkOwner(withToken("long".repeat(5000)), gate);
    expect(compared).toEqual([
      [32, 32],
      [32, 32],
      [32, 32],
    ]);
  });

  it("is never locked out: it passes when its address and the whole site are full of wrong tries", async () => {
    const { gate, tries } = setup();
    for (let n = 0; n < limits.siteWide; n++) {
      await checkOwner(withToken("wrong", `198.51.100.${String(n)}`), gate);
    }
    for (let n = 0; n < limits.perAddress + 3; n++) {
      await checkOwner(withToken("wrong"), gate);
    }
    const before = JSON.stringify(tries.used());
    expect(await checkOwner(withToken(token), gate)).toBeUndefined();
    expect(
      await checkOwner(withToken(token, "198.51.100.3"), gate),
    ).toBeUndefined();
    expect(JSON.stringify(tries.used())).toBe(before);
  });

  it("passes when the store of counts is down, because it needs no count", async () => {
    const { gate, tries } = setup();
    tries.down = true;
    expect(await checkOwner(withToken(token), gate)).toBeUndefined();
  });

  it("is a token that is exact: the same text with a space, in another case or cut short is wrong", async () => {
    const { gate } = setup();
    for (const text of [
      ` ${token}`,
      `${token} `,
      token.toUpperCase(),
      token.slice(0, -1),
      `${token}x`,
    ]) {
      expect((await checkOwner(withToken(text), gate))?.status).toBe(401);
    }
  });
});

describe("a wrong or missing token", () => {
  it("is a 401 that says only that the token is missing or wrong, and is counted for the address and the site", async () => {
    const { gate, tries } = setup();
    const answer = await checkOwner(withToken("wrong"), gate);
    expect(answer?.status).toBe(401);
    expect(answer?.body).toEqual({
      error: "the owner token is missing or wrong",
    });
    const used = tries.used();
    expect(Object.values(used)).toEqual([1, 1]);
    const keys = Object.keys(used);
    expect(keys.some((key) => key.includes("203.0.113.7"))).toBe(true);
    expect(keys.every((key) => key.startsWith("owner#"))).toBe(true);
  });

  it("is a 401, counted too, when no token is sent at all", async () => {
    const { gate, tries } = setup();
    expect((await checkOwner(request(), gate))?.status).toBe(401);
    expect(Object.values(tries.used())).toEqual([1, 1]);
  });

  it.each([
    ["an empty token", ""],
    ["a token that is one character", "k"],
    ["a token that is far too long", "k".repeat(100_000)],
    ["a token with letters outside ASCII", "tökén-ünïcode-日本語"],
    ["a token of emoji", "🔑".repeat(40)],
    [
      "the hash of the token, as one who has read the parameter would send it",
      hash,
    ],
    ["a token with a line end", `${token}\n`],
    ["a token that is the digest of the digest", sha256(hash)],
  ])("refuses %s with a 401", async (_name, text) => {
    const { gate } = setup();
    expect((await checkOwner(withToken(text), gate))?.status).toBe(401);
  });

  it("counts each address on its own", async () => {
    const { gate, tries } = setup();
    for (let n = 0; n < limits.perAddress; n++) {
      await checkOwner(withToken("wrong", "198.51.100.1"), gate);
    }
    expect(
      (await checkOwner(withToken("wrong", "198.51.100.1"), gate))?.status,
    ).toBe(429);
    expect(
      (await checkOwner(withToken("wrong", "198.51.100.2"), gate))?.status,
    ).toBe(401);
    expect(
      Object.keys(tries.used()).filter((k) => k.includes("198.51.100.2")),
    ).toHaveLength(1);
  });

  it("counts against the address that CloudFront names, when it names one", async () => {
    const { gate, tries } = setup();
    await checkOwner(
      request(
        {
          [OWNER_TOKEN_HEADER]: "wrong",
          "cloudfront-viewer-address": "198.51.100.5:46532",
        },
        "/api/owner/items",
        "10.9.9.9",
      ),
      gate,
    );
    const keys = Object.keys(tries.used());
    expect(keys.some((key) => key.includes("198.51.100.5"))).toBe(true);
    expect(keys.some((key) => key.includes("10.9.9.9"))).toBe(false);
  });

  it("is counted again in the next window, because a window ends", async () => {
    const { gate, at } = setup();
    for (let n = 0; n < limits.perAddress; n++) {
      await checkOwner(withToken("wrong"), gate);
    }
    expect((await checkOwner(withToken("wrong"), gate))?.status).toBe(429);
    at(new Date(now.getTime() + limits.addressWindow * 1000));
    expect((await checkOwner(withToken("wrong"), gate))?.status).toBe(401);
  });

  it("sets each count to end with its window, so that the table drops it later", async () => {
    const { gate, tries } = setup();
    await checkOwner(withToken("wrong"), gate);
    const stamp = Math.floor(now.getTime() / 1000);
    const ends = [...tries.untils.values()].sort((a, b) => a - b);
    expect(ends).toEqual([
      (Math.floor(stamp / limits.addressWindow) + 1) * limits.addressWindow,
      (Math.floor(stamp / limits.siteWindow) + 1) * limits.siteWindow,
    ]);
  });
});

describe("the limits", () => {
  it("count exactly 5 of 30 wrong tokens that arrive at once from one address, and refuse the rest with a 429", async () => {
    const { gate, tries } = setup();
    const answers = await Promise.all(
      Array.from({ length: 30 }, () => checkOwner(withToken("wrong"), gate)),
    );
    const statuses = answers.map((answer) => answer?.status);
    expect(statuses.filter((status) => status === 401)).toHaveLength(5);
    expect(statuses.filter((status) => status === 429)).toHaveLength(25);
    expect(statuses).not.toContain(403);
    expect(Object.values(tries.used()).sort()).toEqual([5, 5]);
  });

  it("allow 20 wrong tokens an hour for the whole site, and refuse the 21st from another address with a 429", async () => {
    const { gate, tries } = setup();
    const statuses: (number | undefined)[] = [];
    for (let n = 0; n < 21; n++) {
      statuses.push(
        (await checkOwner(withToken("wrong", `198.51.100.${String(n)}`), gate))
          ?.status,
      );
    }
    expect(statuses.slice(0, 20)).toEqual(Array<number>(20).fill(401));
    expect(statuses[20]).toBe(429);
    // The 21st gave its address's try back, so that the full site did not also lock it.
    const used = tries.used();
    expect(
      Object.keys(used).filter((key) => key.includes("198.51.100.20")),
    ).toEqual([]);
    expect(
      used[`owner#all#${String(Math.floor(now.getTime() / 3_600_000))}`],
    ).toBe(20);
  });

  it("keep the owner's counts apart from the login's", async () => {
    const { gate, tries } = setup();
    await tries.take("address#203.0.113.7#1", 5, 1);
    for (let n = 0; n < limits.perAddress; n++) {
      await checkOwner(withToken("wrong"), gate);
    }
    expect(tries.used()["address#203.0.113.7#1"]).toBe(1);
  });
});

describe("no token is set", () => {
  it("is a 503 for any request, with no count and a log line", async () => {
    const { gate, tries, log } = setup({ ownerTokenHash: null });
    for (const request of [
      withToken(token),
      withToken("wrong"),
      withToken(""),
    ]) {
      const answer = await checkOwner(request, gate);
      expect(answer?.status).toBe(503);
      expect(JSON.stringify(answer?.body)).toContain("owner token");
    }
    expect(tries.calls).toEqual([]);
    expect(log).toHaveBeenCalledTimes(3);
  });

  it("is a 503 too for a hash that is not a SHA-256, and never throws", async () => {
    for (const bad of ["damaged", "", "z".repeat(64), hash.slice(1)]) {
      const { gate } = setup({ ownerTokenHash: bad });
      expect((await checkOwner(withToken(token), gate))?.status).toBe(503);
    }
  });
});

describe("a store of counts that fails", () => {
  it("is a 503 for a wrong token, and gives back the tries it had taken", async () => {
    const { gate, tries } = setup();
    tries.failWhen = (call, key) =>
      call === "take" && key.startsWith("owner#all#");
    const answer = await checkOwner(withToken("wrong"), gate);
    expect(answer?.status).toBe(503);
    expect(tries.used()).toEqual({});
  });

  it("is a 503 when the store is down for every call", async () => {
    const { gate, tries } = setup();
    tries.down = true;
    expect((await checkOwner(withToken("wrong"), gate))?.status).toBe(503);
    expect((await checkOwner(request(), gate))?.status).toBe(503);
  });

  it("passes on a fault that is not the store's, to be a plain 500 up the line", async () => {
    const { gate, tries } = setup();
    tries.failWhen = () => {
      throw new RangeError("a bug");
    };
    await expect(checkOwner(withToken("wrong"), gate)).rejects.toThrow(
      RangeError,
    );
  });

  it("is a rejection when the settings cannot be read, for the caller to make a 500", async () => {
    const { gate } = setup();
    const broken: OwnerGate = {
      ...gate,
      settings: () => Promise.reject(new Error("parameter store is down")),
    };
    await expect(checkOwner(withToken(token), broken)).rejects.toThrow(
      "parameter store is down",
    );
  });
});

describe("what is logged", () => {
  it("is one line for each refusal, with its reason, the address and the path", async () => {
    const { gate, log } = setup();
    await checkOwner(
      withToken("wrong", "198.51.100.9", "/api/owner/items"),
      gate,
    );
    await checkOwner(request({}, "/api/owner/results", "198.51.100.8"), gate);
    expect(log).toHaveBeenCalledTimes(2);
    const [wrong, missing] = log.mock.calls.map((call) => String(call[0]));
    expect(wrong).toContain("wrong token");
    expect(wrong).toContain("198.51.100.9");
    expect(wrong).toContain("/api/owner/items");
    expect(missing).toContain("no token");
    expect(missing).toContain("198.51.100.8");
    expect(missing).toContain("/api/owner/results");
    expect(wrong).not.toContain("\n");
  });

  it("says why a try was refused when a cap is reached", async () => {
    const { gate, log } = setup();
    for (let n = 0; n < limits.perAddress + 1; n++) {
      await checkOwner(withToken("wrong"), gate);
    }
    expect(String(log.mock.calls.at(-1)?.[0])).toContain("too many");
  });

  it("never holds a token, right or wrong, nor the stored hash, nor a hash of what was sent", async () => {
    const { gate, tries, log } = setup();
    const wrongOnes = ["wrong-token-1", "tökén-日本", hash, "x".repeat(300)];
    for (const text of wrongOnes) {
      await checkOwner(withToken(text), gate);
    }
    await checkOwner(withToken(token), gate);
    tries.down = true;
    await checkOwner(withToken("another wrong one"), gate);
    const written = logged(log);
    expect(written.length).toBeGreaterThan(0);
    for (const secret of [...wrongOnes, "another wrong one", token, hash]) {
      expect(written).not.toContain(secret);
    }
    for (const text of [...wrongOnes, token, "another wrong one"]) {
      expect(written).not.toContain(sha256(text));
    }
  });

  it("never holds the token in the answer either", async () => {
    const { gate } = setup();
    const answer = await checkOwner(withToken("a-wrong-token-text"), gate);
    expect(JSON.stringify(answer)).not.toContain("a-wrong-token-text");
  });
});
