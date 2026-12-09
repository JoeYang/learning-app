import { ITEM_MAX_BYTES } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { deckManifest, listenManifest } from "../testing/fixtures";
import { ContentError, type EntryManifest } from "./source";
import { FETCH_TIMEOUT_MS, createHttpSource } from "./http-source";

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;

/** A fetch that records each call and answers with `handler`. */
function fakeFetch(handler: Handler) {
  const calls: { url: string; init: RequestInit }[] = [];
  // The source only ever calls fetch(url, init) with a string.
  const fetchFn = ((url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    return Promise.resolve(handler(url, init));
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const feed = {
  version: 3,
  lastFetchedAt: null,
  entries: [
    {
      item: "observer-1",
      rank: 1,
      why: "Builds on Strategy.",
      warmup: [{ item: "strategy-1", q: "s-1" }],
    },
  ],
};
const index = {
  items: [
    { manifest: deckManifest(), publishedAt: "2026-12-04T09:00:00.000Z" },
  ],
};

const topics = {
  topics: [
    {
      topic: {
        id: "patterns",
        version: 2,
        title: "Design patterns",
        summary: "The classic ones.",
        screen: "phone",
        phases: [{ title: "Behaviour", items: ["observer-1"] }],
      },
      publishedAt: "2026-12-04T09:00:00.000Z",
    },
  ],
};
const progress = {
  progress: [
    {
      item: "observer-1",
      done: 2,
      lastDoneAt: "2026-12-06T09:00:00.000Z",
      resetAt: "2026-12-05T09:00:00.000Z",
    },
  ],
};

const deck = deckManifest() as EntryManifest;
const listen = listenManifest({ version: 4 }) as EntryManifest;

describe("the requests", () => {
  it("asks GET /api/feed with same-origin credentials and a time limit", async () => {
    const { fetchFn, calls } = fakeFetch(() => json(feed));
    expect(await createHttpSource(fetchFn).feed()).toEqual(feed);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("/api/feed");
    expect(calls[0]?.init.method ?? "GET").toBe("GET");
    expect(calls[0]?.init.credentials).toBe("same-origin");
    expect(calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
  });

  it("asks GET /api/items and parses the index with the schema", async () => {
    const { fetchFn, calls } = fakeFetch(() => json(index));
    expect(await createHttpSource(fetchFn).items()).toEqual(index);
    expect(calls[0]?.url).toBe("/api/items");
    expect(calls[0]?.init.credentials).toBe("same-origin");
  });

  it("asks GET /api/topics and parses the topics with the schema", async () => {
    const { fetchFn, calls } = fakeFetch(() => json(topics));
    expect(await createHttpSource(fetchFn).topics()).toEqual(topics);
    expect(calls[0]?.url).toBe("/api/topics");
    expect(calls[0]?.init.credentials).toBe("same-origin");
    expect(calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
  });

  it("asks GET /api/progress and parses the progress with the schema", async () => {
    const { fetchFn, calls } = fakeFetch(() => json(progress));
    expect(await createHttpSource(fetchFn).progress()).toEqual(progress);
    expect(calls[0]?.url).toBe("/api/progress");
    expect(calls[0]?.init.credentials).toBe("same-origin");
    expect(calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
  });

  it("refuses progress whose done time is before its reset, as the schema does", async () => {
    const before = {
      progress: [
        { ...progress.progress[0], lastDoneAt: "2026-12-04T09:00:00.000Z" },
      ],
    };
    const { fetchFn } = fakeFetch(() => json(before));
    await expect(createHttpSource(fetchFn).progress()).rejects.toMatchObject({
      kind: "invalid",
    });
  });

  it("asks for the entry at /items/<id>/<version>/<entry>, as a Blob", async () => {
    const { fetchFn, calls } = fakeFetch(
      () =>
        new Response("<h1>hi</h1>", {
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
    );
    const blob = await createHttpSource(fetchFn).entry(deck);
    expect(calls[0]?.url).toBe("/items/observer-1/1/index.html");
    expect(calls[0]?.init.credentials).toBe("same-origin");
    expect(await blob.text()).toBe("<h1>hi</h1>");
    expect(blob.type).toBe("text/html; charset=utf-8");
  });

  it("names the version of the manifest in the path of a listen", async () => {
    const { fetchFn, calls } = fakeFetch(() => new Response("ID3"));
    await createHttpSource(fetchFn).entry(listen);
    expect(calls[0]?.url).toBe("/items/median-voter/4/audio.mp3");
  });

  it("sets a limit of 15 seconds on each request", () => {
    expect(FETCH_TIMEOUT_MS).toBe(15_000);
  });
});

describe("the size of an entry", () => {
  it("refuses a Content-Length over ITEM_MAX_BYTES, and cancels the body without reading it", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      cancel() {
        cancelled = true;
      },
    });
    const { fetchFn } = fakeFetch(
      () =>
        new Response(body, {
          headers: { "content-length": String(ITEM_MAX_BYTES + 1) },
        }),
    );
    await expect(createHttpSource(fetchFn).entry(deck)).rejects.toMatchObject({
      kind: "too-big",
    });
    // The stream never produced a byte, so reading it would have waited for ever.
    expect(cancelled).toBe(true);
  });

  it("takes a Content-Length of exactly ITEM_MAX_BYTES", async () => {
    const { fetchFn } = fakeFetch(
      () =>
        new Response("small", {
          headers: { "content-length": String(ITEM_MAX_BYTES) },
        }),
    );
    expect((await createHttpSource(fetchFn).entry(deck)).size).toBe(5);
  });

  it("refuses a body over the limit when there is no Content-Length, and stops reading", async () => {
    let chunks = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunks += 1;
        controller.enqueue(new Uint8Array(4));
      },
    });
    const { fetchFn } = fakeFetch(() => new Response(body));
    await expect(
      createHttpSource(fetchFn, { maxBytes: 10 }).entry(deck),
    ).rejects.toMatchObject({ kind: "too-big" });
    expect(chunks).toBeLessThan(10);
  });

  it("takes a body of exactly the limit, and refuses one byte more", async () => {
    const at = (n: number) => fakeFetch(() => new Response(new Uint8Array(n)));
    const exact = await createHttpSource(at(10).fetchFn, {
      maxBytes: 10,
    }).entry(deck);
    expect(exact.size).toBe(10);
    await expect(
      createHttpSource(at(11).fetchFn, { maxBytes: 10 }).entry(deck),
    ).rejects.toMatchObject({ kind: "too-big" });
  });

  it("ignores a Content-Length that is not a number, and checks the size", async () => {
    const { fetchFn } = fakeFetch(
      () =>
        new Response(new Uint8Array(20), {
          headers: { "content-length": "many" },
        }),
    );
    await expect(
      createHttpSource(fetchFn, { maxBytes: 10 }).entry(deck),
    ).rejects.toMatchObject({ kind: "too-big" });
  });
});

/** The calls that read JSON, then the entry, so that each failure is shown for each of them. */
const jsonCalls = [
  ["feed", (s: ReturnType<typeof createHttpSource>) => s.feed()],
  ["items", (s: ReturnType<typeof createHttpSource>) => s.items()],
  ["topics", (s: ReturnType<typeof createHttpSource>) => s.topics()],
  ["progress", (s: ReturnType<typeof createHttpSource>) => s.progress()],
] as const;
const calls = [
  ...jsonCalls,
  ["entry", (s: ReturnType<typeof createHttpSource>) => s.entry(deck)],
] as const;

describe.each(calls)("a failure of %s", (_name, call) => {
  const fails = (handler: Handler, options = {}) =>
    call(createHttpSource(fakeFetch(handler).fetchFn, options));

  it("is offline when the request never reached a server (a TypeError)", async () => {
    const promise = fails(() => {
      throw new TypeError("Failed to fetch");
    });
    await expect(promise).rejects.toBeInstanceOf(ContentError);
    await expect(promise).rejects.toMatchObject({ kind: "offline" });
  });

  it.each(["AbortError", "TimeoutError"])(
    "is a timeout for a %s",
    async (name) => {
      await expect(
        fails(() => {
          throw new DOMException("too slow", name);
        }),
      ).rejects.toMatchObject({ kind: "timeout" });
    },
  );

  it("is a timeout when the server does not answer in time", async () => {
    await expect(
      fails(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => {
              reject(init.signal?.reason as Error);
            });
          }),
        { timeoutMs: 20 },
      ),
    ).rejects.toMatchObject({ kind: "timeout" });
  });

  it("is signed-out for a 403, the answer of the gate", async () => {
    await expect(
      fails(() => new Response("login", { status: 403 })),
    ).rejects.toMatchObject({
      kind: "signed-out",
    });
  });

  it("is not-found for a 404", async () => {
    await expect(
      fails(() => new Response("", { status: 404 })),
    ).rejects.toMatchObject({
      kind: "not-found",
    });
  });

  it.each([400, 401, 410, 429, 500, 502, 503])(
    "is a status error for %j, with the status",
    async (status) => {
      await expect(
        fails(() => new Response("", { status })),
      ).rejects.toMatchObject({
        kind: "status",
        status,
      });
    },
  );

  it("is a status error for any other error that is thrown", async () => {
    await expect(
      fails(() => {
        throw new RangeError("odd");
      }),
    ).rejects.toMatchObject({ kind: "status" });
  });

  it("is offline when the connection drops while the body is read", async () => {
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new TypeError("network error"));
      },
    });
    await expect(fails(() => new Response(body))).rejects.toMatchObject({
      kind: "offline",
    });
  });
});

describe.each(jsonCalls)(
  "an answer to %s that is not what the schema says",
  (_name, call) => {
    const fails = (handler: Handler) =>
      call(createHttpSource(fakeFetch(handler).fetchFn));

    it("is invalid when it is not JSON", async () => {
      await expect(
        fails(() => new Response("<html>login</html>")),
      ).rejects.toMatchObject({
        kind: "invalid",
      });
    });

    it("is invalid when it is an empty body", async () => {
      await expect(fails(() => new Response(""))).rejects.toMatchObject({
        kind: "invalid",
      });
    });

    it.each([null, [], "text", 5, {}, { version: "x" }])(
      "is invalid when it is %j",
      async (body) => {
        await expect(fails(() => json(body))).rejects.toMatchObject({
          kind: "invalid",
        });
      },
    );

    it("is invalid when a record has an extra key", async () => {
      const extra = { ...feed, ...index, ...topics, ...progress, extra: true };
      await expect(fails(() => json(extra))).rejects.toMatchObject({
        kind: "invalid",
      });
    });

    it("says what was wrong in its message", async () => {
      const error = await fails(() => json({})).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ContentError);
      expect((error as ContentError).message).toMatch(
        /not what the app expects/,
      );
    });
  },
);
