import { scryptSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { addressOf, limits, login } from "./login";
import { hashPasscode } from "./passcode";
import { MemoryTries } from "./testing/memory-tries";
import { statuses } from "./types";

const now = new Date("2026-12-12T06:30:00Z");
const later = (seconds: number) => new Date(now.getTime() + seconds * 1000);
const home = "203.0.113.7";

/** A hash made here at the lowest cost that is allowed, so that many tries stay quick. */
function quickHash(passcode: string): string {
  const salt = Buffer.from("0123456789abcdef");
  const digest = scryptSync(passcode, salt, 32, { N: 1024, r: 8, p: 1 });
  return `scrypt$1024$8$1$${salt.toString("base64")}$${digest.toString("base64")}`;
}

const stored = quickHash("blue42");

function attempt(
  tries: MemoryTries,
  passcode: unknown = "blue42",
  options: { address?: string; at?: Date } = {},
) {
  return login(
    { passcode },
    options.address ?? home,
    stored,
    tries,
    options.at ?? now,
  );
}

describe("addressOf", () => {
  it("reads the viewer's address without its port", () => {
    expect(
      addressOf({ "cloudfront-viewer-address": "203.0.113.7:46532" }),
    ).toBe("203.0.113.7");
  });

  it("reads an IPv6 address without its port", () => {
    expect(
      addressOf({ "cloudfront-viewer-address": "2001:db8::1:46532" }),
    ).toBe("2001:db8::1");
    expect(
      addressOf({ "cloudfront-viewer-address": "[2001:db8::1]:46532" }),
    ).toBe("2001:db8::1");
  });

  it("falls back to the last X-Forwarded-For entry, which CloudFront adds and a viewer cannot set", () => {
    expect(addressOf({ "x-forwarded-for": "10.0.0.1, 198.51.100.9" })).toBe(
      "198.51.100.9",
    );
    expect(addressOf({ "x-forwarded-for": " 198.51.100.9 " })).toBe(
      "198.51.100.9",
    );
  });

  it("prefers CloudFront's own header to X-Forwarded-For", () => {
    const headers = {
      "cloudfront-viewer-address": "203.0.113.7:46532",
      "x-forwarded-for": "198.51.100.9",
    };
    expect(addressOf(headers)).toBe("203.0.113.7");
  });

  it.each([
    ["has no headers", {}],
    ["has an empty X-Forwarded-For", { "x-forwarded-for": "" }],
    [
      "has a trailing comma in X-Forwarded-For",
      { "x-forwarded-for": "1.2.3.4," },
    ],
    [
      "has an X-Forwarded-For that is not an address",
      { "x-forwarded-for": "a b; drop table" },
    ],
    [
      "has a viewer address that is not an address",
      { "cloudfront-viewer-address": "evil/../x:1" },
    ],
    [
      "has a very long X-Forwarded-For",
      { "x-forwarded-for": "1".repeat(1000) },
    ],
  ])("answers unknown when the request %s", (_name, headers) => {
    expect(addressOf(headers)).toBe("unknown");
  });

  it("reads a bad viewer address as absent and goes on to X-Forwarded-For", () => {
    const headers = {
      "cloudfront-viewer-address": "no port here",
      "x-forwarded-for": "198.51.100.9",
    };
    expect(addressOf(headers)).toBe("198.51.100.9");
  });
});

describe("login", () => {
  it("lets the right passcode in and keeps no count of it", async () => {
    const tries = new MemoryTries();
    expect(await attempt(tries)).toEqual({ status: 200, body: { ok: true } });
    expect(tries.used()).toEqual({});
  });

  it("works with a hash made by hashPasscode", async () => {
    const real = await hashPasscode("blue42");
    const tries = new MemoryTries();
    expect(
      (await login({ passcode: "blue42" }, home, real, tries, now)).status,
    ).toBe(200);
    expect(
      (await login({ passcode: "blue43" }, home, real, tries, now)).status,
    ).toBe(401);
  });

  it("refuses a wrong passcode with a 401 and counts it for the address and for the site", async () => {
    const tries = new MemoryTries();
    const answer = await attempt(tries, "nope42");
    expect(answer.status).toBe(401);
    expect(JSON.stringify(answer.body)).toContain("not the passcode");
    const window = Math.floor(now.getTime() / 1000 / limits.addressWindow);
    const hour = Math.floor(now.getTime() / 1000 / limits.siteWindow);
    expect(tries.used()).toEqual({
      [`address#${home}#${String(window)}`]: 1,
      [`all#${String(hour)}`]: 1,
    });
  });

  it("tells the store when each window ends", async () => {
    const tries = new MemoryTries();
    await attempt(tries, "nope42");
    const stamp = now.getTime() / 1000;
    const ends = [...tries.untils.values()].sort((a, b) => a - b);
    expect(ends).toEqual([
      (Math.floor(stamp / limits.addressWindow) + 1) * limits.addressWindow,
      (Math.floor(stamp / limits.siteWindow) + 1) * limits.siteWindow,
    ]);
  });

  it("locks an address after 5 wrong tries, even for the right passcode, until its window passes", async () => {
    const tries = new MemoryTries();
    for (let n = 0; n < limits.perAddress; n++) {
      expect((await attempt(tries, "wrong1")).status).toBe(401);
    }
    const locked = await attempt(tries);
    expect(locked.status).toBe(429);
    expect(JSON.stringify(locked.body)).toContain("wait");
    expect((await attempt(tries, "wrong1")).status).toBe(429);
    expect(
      (await attempt(tries, "blue42", { address: "198.51.100.9" })).status,
    ).toBe(200);
    const nextWindow = later(limits.addressWindow);
    expect((await attempt(tries, "blue42", { at: nextWindow })).status).toBe(
      200,
    );
  });

  it("does not keep counting for a locked address, so the lock cannot be stretched", async () => {
    const tries = new MemoryTries();
    for (let n = 0; n < limits.perAddress + 10; n++) {
      await attempt(tries, "wrong1");
    }
    expect(Math.max(...tries.counts.values())).toBe(limits.perAddress);
    expect(Object.values(tries.used()).sort()).toEqual([
      limits.perAddress,
      limits.perAddress,
    ]);
  });

  it("caps the whole site at 20 wrong tries an hour, however many addresses guess", async () => {
    const tries = new MemoryTries();
    for (let n = 0; n < limits.siteWide; n++) {
      expect(
        (await attempt(tries, "wrong1", { address: `198.51.100.${String(n)}` }))
          .status,
      ).toBe(401);
    }
    const newcomer = { address: "203.0.113.200" };
    expect((await attempt(tries, "blue42", newcomer)).status).toBe(429);
    const nextHour = later(limits.siteWindow);
    expect(
      (await attempt(tries, "blue42", { ...newcomer, at: nextHour })).status,
    ).toBe(200);
  });

  it("gives the address's try back when the site is full", async () => {
    const tries = new MemoryTries();
    for (let n = 0; n < limits.siteWide; n++) {
      await attempt(tries, "wrong1", { address: `198.51.100.${String(n)}` });
    }
    await attempt(tries, "wrong1", { address: "203.0.113.200" });
    expect(tries.used()).not.toHaveProperty(
      `address#203.0.113.200#${String(Math.floor(now.getTime() / 1000 / limits.addressWindow))}`,
    );
  });

  it.each([
    ["has no passcode", {}],
    ["has a passcode that is a number", { passcode: 42 }],
    ["has a passcode that is null", { passcode: null }],
    ["has a passcode that is a list", { passcode: ["blue42"] }],
    ["has a passcode that is an object", { passcode: { value: "blue42" } }],
    ["has a passcode of 201 characters", { passcode: "x".repeat(201) }],
    ["has a passcode of 300 characters", { passcode: "x".repeat(300) }],
  ])(
    "refuses a body that %s with a 400 and does not count it",
    async (_name, body) => {
      const tries = new MemoryTries();
      const answer = await login(body, home, stored, tries, now);
      expect(answer.status).toBe(400);
      expect(JSON.stringify(answer.body)).toContain("passcode");
      expect(tries.calls).toEqual([]);
    },
  );

  it("takes a passcode of exactly 200 characters, and an empty one as a wrong try", async () => {
    const tries = new MemoryTries();
    expect((await attempt(tries, "x".repeat(200))).status).toBe(401);
    expect((await attempt(tries, "")).status).toBe(401);
  });

  it("is not answered with a 403, whatever the try", async () => {
    const tries = new MemoryTries();
    const seen = new Set<number>();
    seen.add((await attempt(tries)).status);
    seen.add((await attempt(tries, "wrong1")).status);
    seen.add((await attempt(tries, 42)).status);
    for (let n = 0; n < limits.perAddress; n++) {
      seen.add((await attempt(tries, "wrong1")).status);
    }
    seen.add((await attempt(tries)).status);
    tries.down = true;
    seen.add(
      (await attempt(tries, "blue42", { address: "198.51.100.1" })).status,
    );
    expect(seen).toEqual(new Set([200, 401, 400, 429, 503]));
    for (const status of seen) {
      expect(statuses).toContain(status);
    }
  });
});

describe("login when the store of tries fails", () => {
  it("lets nobody in when the counts cannot be read, not even with the right passcode", async () => {
    const tries = new MemoryTries();
    tries.down = true;
    const answer = await attempt(tries);
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).toContain("try again");
    expect(JSON.stringify(answer.body)).not.toContain("table");
  });

  it("gives the address's try back when the site's count cannot be reserved", async () => {
    const tries = new MemoryTries();
    tries.failWhen = (call, key) => call === "take" && key.startsWith("all#");
    expect((await attempt(tries, "wrong1")).status).toBe(503);
    expect(tries.used()).toEqual({});
  });

  it("lets nobody in when a try cannot be given back, so a right passcode is a 503 too", async () => {
    const tries = new MemoryTries();
    tries.failWhen = (call) => call === "give";
    expect((await attempt(tries)).status).toBe(503);
  });

  it("answers 503 and not 429 when the store fails while a full site's try is given back", async () => {
    const tries = new MemoryTries();
    for (let n = 0; n < limits.siteWide; n++) {
      await attempt(tries, "wrong1", { address: `198.51.100.${String(n)}` });
    }
    tries.failWhen = (call) => call === "give";
    expect(
      (await attempt(tries, "blue42", { address: "203.0.113.200" })).status,
    ).toBe(503);
  });

  it("does not hide a fault that is not the store's", async () => {
    const tries = new MemoryTries();
    tries.failWhen = () => {
      throw new RangeError("a bug");
    };
    await expect(attempt(tries)).rejects.toThrow("a bug");
  });
});

describe("login when tries arrive at once", () => {
  it("counts exactly 5 from one address, however many are sent together", async () => {
    const tries = new MemoryTries();
    const answers = await Promise.all(
      Array.from({ length: 30 }, () => attempt(tries, "wrong1")),
    );
    const codes = answers.map((answer) => answer.status);
    expect(codes.filter((status) => status === 401)).toHaveLength(5);
    expect(codes.filter((status) => status === 429)).toHaveLength(25);
    const window = Math.floor(now.getTime() / 1000 / limits.addressWindow);
    expect(tries.counts.get(`address#${home}#${String(window)}`)).toBe(5);
  });

  it("counts at most 20 for the site, however many addresses are sending together", async () => {
    const tries = new MemoryTries();
    const answers = await Promise.all(
      Array.from({ length: 30 }, (_, n) =>
        attempt(tries, "wrong1", { address: `198.51.100.${String(n)}` }),
      ),
    );
    const codes = answers.map((answer) => answer.status);
    expect(codes.filter((status) => status === 401)).toHaveLength(20);
    expect(codes.filter((status) => status === 429)).toHaveLength(10);
    const hour = Math.floor(now.getTime() / 1000 / limits.siteWindow);
    expect(tries.counts.get(`all#${String(hour)}`)).toBe(20);
    const kept = Object.keys(tries.used()).filter((key) =>
      key.startsWith("address#"),
    );
    expect(kept).toHaveLength(20);
  });

  it("does not let a right passcode through a full address while wrong ones are in flight", async () => {
    const tries = new MemoryTries();
    const wrong = Array.from({ length: limits.perAddress }, () =>
      attempt(tries, "wrong1"),
    );
    const right = attempt(tries);
    expect((await right).status).toBe(429);
    expect(
      (await Promise.all(wrong)).every((answer) => answer.status === 401),
    ).toBe(true);
  });
});
