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
const files = [
  "index.html",
  "spike.js",
  "manifest.json",
  "item.html",
  "listen.wav",
];

type Handler = (event: unknown) => void;

/** A cache storage: caches by name, each a Map from an address to a Response. */
type Kept = Record<string, string | Response>;

function fakeStorage(start: Record<string, Kept> = {}) {
  const all = new Map<string, Map<string, Response>>();
  for (const [name, entries] of Object.entries(start)) {
    all.set(
      name,
      new Map(
        Object.entries(entries).map(([address, text]) => [
          address,
          typeof text === "string" ? new Response(text) : text,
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
  caches?: Record<string, Kept>;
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

const wavLike = "0123456789".repeat(10); // 100 bytes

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

describe("sw.js: a range of the listen", () => {
  const listen = `${folder}listen.wav`;
  const worker = () =>
    load({
      caches: {
        "spike-v1": { ...fullCache(), [listen]: wavLike },
      },
    });

  async function ranged(range: string) {
    const answer = (await worker().get(listen, { Range: range })) as Response;
    return {
      status: answer.status,
      range: answer.headers.get("Content-Range"),
      length: answer.headers.get("Content-Length"),
      text: await answer.text(),
    };
  }

  // A media element that got the first bytes from the network and the next ones from the
  // worker takes a slice with other validators for a changed file, and stops (Chromium
  // does: a seek never finishes). So a slice carries the saved file's own.
  it.each(["bytes=10-19", "bytes=-5", "bytes=0-1"])(
    "gives the slice for %s the saved file's ETag and Last-Modified",
    async (range) => {
      const saved = new Response(wavLike, {
        headers: {
          "Content-Type": "audio/wav",
          ETag: 'W/"abc"',
          "Last-Modified": "Fri, 04 Dec 2026 08:16:34 GMT",
        },
      });
      const worker = load({
        caches: { "spike-v1": { ...fullCache(), [listen]: saved } },
      });
      const answer = (await worker.get(listen, { Range: range })) as Response;
      expect(answer.status).toBe(206);
      expect(answer.headers.get("ETag")).toBe('W/"abc"');
      expect(answer.headers.get("Last-Modified")).toBe(
        "Fri, 04 Dec 2026 08:16:34 GMT",
      );
      expect(answer.headers.get("Content-Type")).toBe("audio/wav");
    },
  );

  it("sends no validators that the saved file did not have", async () => {
    const answer = await ranged("bytes=0-9");
    const response = (await worker().get(listen, {
      Range: "bytes=0-9",
    })) as Response;
    expect(answer.status).toBe(206);
    expect(response.headers.has("ETag")).toBe(false);
    expect(response.headers.has("Last-Modified")).toBe(false);
  });

  it("answers a first-to-last range with that slice, 206", async () => {
    expect(await ranged("bytes=10-19")).toEqual({
      status: 206,
      range: "bytes 10-19/100",
      length: "10",
      text: "0123456789",
    });
  });

  it("answers an open range from a start to the end", async () => {
    const answer = await ranged("bytes=95-");
    expect(answer.status).toBe(206);
    expect(answer.range).toBe("bytes 95-99/100");
    expect(answer.text).toBe("56789");
  });

  it("answers a range for the last bytes", async () => {
    const answer = await ranged("bytes=-3");
    expect(answer.range).toBe("bytes 97-99/100");
    expect(answer.text).toBe("789");
  });

  it("answers the first two bytes that Safari asks for first", async () => {
    const answer = await ranged("bytes=0-1");
    expect(answer.status).toBe(206);
    expect(answer.text).toBe("01");
  });

  it("cuts an end that is past the file to the end of the file", async () => {
    const answer = await ranged("bytes=90-5000");
    expect(answer.range).toBe("bytes 90-99/100");
  });

  it("answers a last-bytes range that is longer than the file with the whole file as a slice", async () => {
    const answer = await ranged("bytes=-500");
    expect(answer.status).toBe(206);
    expect(answer.range).toBe("bytes 0-99/100");
  });

  it.each(["bytes=100-", "bytes=5000-6000", "bytes=-0"])(
    "answers 416 for %s, which is past the end",
    async (range) => {
      const answer = await ranged(range);
      expect(answer.status).toBe(416);
      expect(answer.range).toBe("bytes */100");
    },
  );

  it.each([
    "bytes=20-10",
    "bytes=",
    "bytes=-",
    "bytes=0-1,5-6",
    "items=0-5",
    "nonsense",
  ])(
    "sends the whole file for the header %j, which it cannot use",
    async (range) => {
      const answer = await ranged(range);
      expect(answer.status).toBe(200);
      expect(answer.text).toBe(wavLike);
    },
  );
});

describe("sw.js: status", () => {
  it("says which files are kept and that none is missing", async () => {
    const worker = load({ caches: { "spike-v1": fullCache() } });
    expect(await worker.status()).toEqual({
      cache: "spike-v1",
      files,
      missing: [],
    });
  });

  it("names the files that are missing", async () => {
    const cache = without(fullCache(), "item.html", "listen.wav");
    const worker = load({ caches: { "spike-v1": cache } });
    expect(await worker.status()).toMatchObject({
      missing: ["item.html", "listen.wav"],
    });
  });

  it("says everything is missing when the cache is empty", async () => {
    expect(await load().status()).toMatchObject({ missing: files });
  });

  it("does not answer a message that is not a question about the status, or has no port", () => {
    const worker = load();
    let answered = false;
    worker.handlers.get("message")?.({
      data: { type: "other" },
      ports: [
        {
          postMessage: () => {
            answered = true;
          },
        },
      ],
      waitUntil: () => undefined,
    });
    worker.handlers.get("message")?.({
      data: { type: "status" },
      ports: [],
      waitUntil: () => undefined,
    });
    expect(answered).toBe(false);
  });
});
