import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

// sw.js is a script for a browser, so it is run here as one, with the worker's globals
// replaced by fakes: a cache that is a Map, a fetch that answers from a table, and the
// events that the browser would send.
const source = readFileSync(
  join(resolve(dirname(fileURLToPath(import.meta.url)), ".."), "site", "sw.js"),
  "utf8",
);

const origin = "https://site.example";
const folder = `${origin}/spike/`;
const files = ["index.html", "spike.js", "item.html", "listen.wav"];

type Handler = (event: unknown) => void;

/** A cache storage: caches by name, each a Map from an address to a Response. */
function fakeStorage(start: Record<string, Record<string, string>> = {}) {
  const all = new Map<string, Map<string, Response>>();
  for (const [name, entries] of Object.entries(start)) {
    all.set(
      name,
      new Map(
        Object.entries(entries).map(([address, text]) => [
          address,
          new Response(text),
        ]),
      ),
    );
  }
  const open = (name: string) => {
    let entries = all.get(name);
    if (entries === undefined) {
      entries = new Map();
      all.set(name, entries);
    }
    const kept = entries;
    return Promise.resolve({
      put: (address: string, answer: Response) => {
        kept.set(address, answer);
        return Promise.resolve();
      },
      match: (address: string) =>
        Promise.resolve(kept.get(address)?.clone() ?? undefined),
    });
  };
  return {
    all,
    storage: {
      open,
      keys: () => Promise.resolve([...all.keys()]),
      delete: (name: string) => Promise.resolve(all.delete(name)),
    },
  };
}

interface Options {
  /** What the network answers, by address; an Error is a network failure. */
  network?: Record<string, Response | Error>;
  caches?: Record<string, Record<string, string>>;
}

/** Runs sw.js with fakes, and answers the events that it listens for. */
function load(options: Options = {}) {
  const handlers = new Map<string, Handler>();
  const asked: { address: string; init: RequestInit | undefined }[] = [];
  const { all, storage } = fakeStorage(options.caches);
  const calls = { skipWaiting: 0, claim: 0 };
  const network = (input: string | Request, init?: RequestInit) => {
    const address = typeof input === "string" ? input : input.url;
    asked.push({ address, init });
    const answer = options.network?.[address];
    if (answer === undefined) {
      return Promise.resolve(new Response("not found", { status: 404 }));
    }
    return answer instanceof Error
      ? Promise.reject(answer)
      : Promise.resolve(answer.clone());
  };
  const self = {
    location: new URL(`${folder}sw.js`),
    addEventListener: (type: string, handler: Handler) => {
      handlers.set(type, handler);
    },
    skipWaiting: () => {
      calls.skipWaiting += 1;
      return Promise.resolve();
    },
    clients: {
      claim: () => {
        calls.claim += 1;
        return Promise.resolve();
      },
    },
  };
  runInNewContext(
    source,
    { self, caches: storage, fetch: network, URL, Response, Request, Headers },
    { filename: "sw.js" },
  );

  /** Sends an event that is waited on with waitUntil; answers when the worker is done. */
  async function lifecycle(type: "install" | "activate"): Promise<void> {
    let waiting: Promise<unknown> = Promise.resolve();
    handlers.get(type)?.({
      waitUntil: (work: Promise<unknown>) => {
        waiting = work;
      },
    });
    await waiting;
  }

  /** Sends a fetch. Answers the Response, or "passed" when the worker did not answer. */
  async function get(
    address: string,
    headers: Record<string, string> = {},
    method = "GET",
  ): Promise<Response | "passed"> {
    let answer: Promise<Response> | undefined;
    handlers.get("fetch")?.({
      request: new Request(address, { method, headers }),
      respondWith: (reply: Promise<Response>) => {
        answer = reply;
      },
    });
    return answer === undefined ? "passed" : await answer;
  }

  /** Sends a message that asks for the status; answers what the worker posts back. */
  async function status(): Promise<unknown> {
    let waiting: Promise<unknown> = Promise.resolve();
    let reply: unknown;
    handlers.get("message")?.({
      data: { type: "status" },
      ports: [
        {
          postMessage: (message: unknown) => {
            reply = message;
          },
        },
      ],
      waitUntil: (work: Promise<unknown>) => {
        waiting = work;
      },
    });
    await waiting;
    return reply;
  }

  return { handlers, asked, all, calls, lifecycle, get, status };
}

/** A network where every listed file is there. */
const everyFile = (): Record<string, Response> =>
  Object.fromEntries(
    files.map((name) => [`${folder}${name}`, new Response(`the ${name}`)]),
  );

/** A cache of the current version that has every listed file. */
const fullCache = (): Record<string, string> =>
  Object.fromEntries(files.map((name) => [`${folder}${name}`, `the ${name}`]));

/** A cache without some of its files. */
const without = (
  cache: Record<string, string>,
  ...names: string[]
): Record<string, string> =>
  Object.fromEntries(
    Object.entries(cache).filter(
      ([address]) => !names.some((name) => address === `${folder}${name}`),
    ),
  );

describe("sw.js: install", () => {
  it("fetches every listed file, from the network and not the browser's cache, and keeps them", async () => {
    const worker = load({ network: everyFile() });
    await worker.lifecycle("install");
    expect(worker.asked.map((one) => one.address).sort()).toEqual(
      files.map((name) => `${folder}${name}`).sort(),
    );
    for (const one of worker.asked) {
      expect(one.init?.cache).toBe("reload");
    }
    const kept = worker.all.get("spike-v1");
    expect([...(kept?.keys() ?? [])].sort()).toEqual(
      files.map((name) => `${folder}${name}`).sort(),
    );
    expect(worker.calls.skipWaiting).toBe(1);
  });

  it.each([
    ["a 404", 404],
    ["a 403 from the gate, which would save the login page", 403],
    ["a 500", 500],
  ])(
    "fails when a file answers %s, and removes the half-filled cache",
    async (_name, status) => {
      const network = everyFile();
      network[`${folder}item.html`] = new Response("<html>login</html>", {
        status,
      });
      const worker = load({ network });
      await expect(worker.lifecycle("install")).rejects.toThrow(
        new RegExp(`item.html answered ${String(status)}`),
      );
      expect(worker.all.has("spike-v1")).toBe(false);
      expect(worker.calls.skipWaiting).toBe(0);
    },
  );

  it("fails when the network does", async () => {
    const network: Record<string, Response | Error> = everyFile();
    network[`${folder}listen.wav`] = new TypeError("Failed to fetch");
    const worker = load({ network });
    await expect(worker.lifecycle("install")).rejects.toThrow(
      "Failed to fetch",
    );
    expect(worker.all.has("spike-v1")).toBe(false);
  });
});

describe("sw.js: activate", () => {
  it("removes the spike's old caches, keeps the current one, and leaves the origin's other caches alone", async () => {
    const worker = load({
      caches: {
        "spike-v0": { a: "old" },
        "spike-v1": fullCache(),
        "app-v7": { b: "the app's own" },
      },
    });
    await worker.lifecycle("activate");
    expect([...worker.all.keys()].sort()).toEqual(["app-v7", "spike-v1"]);
    expect(worker.calls.claim).toBe(1);
  });
});

describe("sw.js: fetch", () => {
  const withFiles = () => load({ caches: { "spike-v1": fullCache() } });

  it.each([
    [`${folder}index.html`, "the index.html"],
    [folder, "the index.html"],
    [`${folder}index.html?from=home-screen`, "the index.html"],
    [`${folder}spike.js`, "the spike.js"],
    [`${folder}item.html`, "the item.html"],
  ])(
    "answers %s from the cache, and never asks the network",
    async (address, text) => {
      const worker = withFiles();
      const answer = await worker.get(address);
      expect(answer).not.toBe("passed");
      expect(await (answer as Response).text()).toBe(text);
      expect(worker.asked).toEqual([]);
    },
  );

  it("goes to the network, once, for a listed file that the cache has not got", async () => {
    const cache = without(fullCache(), "item.html");
    const worker = load({
      caches: { "spike-v1": cache },
      network: { [`${folder}item.html`]: new Response("from the network") },
    });
    const answer = await worker.get(`${folder}item.html`);
    expect(await (answer as Response).text()).toBe("from the network");
    expect(worker.asked).toHaveLength(1);
  });

  it("fails as the network fails when the file is not cached and there is no network", async () => {
    const cache = without(fullCache(), "item.html");
    const worker = load({
      caches: { "spike-v1": cache },
      network: { [`${folder}item.html`]: new TypeError("Failed to fetch") },
    });
    await expect(worker.get(`${folder}item.html`)).rejects.toThrow(
      "Failed to fetch",
    );
  });

  it.each([
    ["a file that is not listed", `${folder}other.html`],
    ["an address outside the folder", `${origin}/api/ping`],
    ["the root of the site", `${origin}/`],
    ["another site", "https://other.example/spike/index.html"],
  ])("leaves %s to the browser", async (_name, address) => {
    expect(await withFiles().get(address)).toBe("passed");
  });

  it("leaves a request that is not a GET to the browser", async () => {
    expect(await withFiles().get(`${folder}index.html`, {}, "POST")).toBe(
      "passed",
    );
  });
});
