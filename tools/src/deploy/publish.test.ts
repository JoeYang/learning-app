import { afterEach, describe, expect, it, vi } from "vitest";
import { realFetcher, smoke, type Fetcher, type Reply } from "./publish";

const domain = "d111111abcdef8.cloudfront.net";

const loginPage = `<!doctype html><html><body><label for="passcode">Passcode</label></body></html>`;

/** What a healthy, gated site answers to a browser that has no cookies. */
const healthy: Record<string, Reply> = {
  "/": { status: 403, frameOptions: "SAMEORIGIN", body: loginPage },
  "/login.html": { status: 200, frameOptions: "SAMEORIGIN", body: loginPage },
  "/api/ping": { status: 403, frameOptions: "SAMEORIGIN", body: loginPage },
  "/items/probe.html": {
    status: 403,
    frameOptions: "SAMEORIGIN",
    body: loginPage,
  },
};

/** A fetch that answers from `replies`, writes down the addresses, and fails for `broken`. */
function fakeFetch(replies: Record<string, Reply | Error> = healthy): {
  fetcher: Fetcher;
  urls: string[];
} {
  const urls: string[] = [];
  const fetcher: Fetcher = (url) => {
    urls.push(url);
    const path = url.replace(`https://${domain}`, "");
    const reply = replies[path];
    if (reply === undefined) {
      return Promise.reject(new Error(`no fake reply for ${path}`));
    }
    return reply instanceof Error
      ? Promise.reject(reply)
      : Promise.resolve(reply);
  };
  return { fetcher, urls };
}

const problems = (lines: string[]) =>
  lines.filter((line) => line.startsWith("PROBLEM"));

describe("smoke: a gated site that is as it should be", () => {
  it("asks for the four addresses, once each, with nothing but the address", async () => {
    const { fetcher, urls } = fakeFetch();
    await smoke(domain, fetcher);
    expect(urls).toEqual([
      `https://${domain}/`,
      `https://${domain}/login.html`,
      `https://${domain}/api/ping`,
      `https://${domain}/items/probe.html`,
    ]);
  });

  it("says ok for each, and finds no problem", async () => {
    const { fetcher } = fakeFetch();
    const lines = await smoke(domain, fetcher);
    expect(lines).toHaveLength(4);
    expect(problems(lines)).toEqual([]);
    expect(lines[0]).toMatch(/^ok {6}\//);
    expect(lines.join("\n")).toContain(
      "the login page is shown in place of the page",
    );
    expect(lines.join("\n")).toContain("/login.html: open to everyone");
  });
});

describe("smoke: a gate that is not right", () => {
  const withReply = (path: string, reply: Reply | Error) =>
    fakeFetch({ ...healthy, [path]: reply });

  it.each([
    ["the page is open (200)", 200],
    ["the page is missing (404)", 404],
    ["the edge fails (502)", 502],
  ])("flags / when %s", async (_name, status) => {
    const { fetcher } = withReply("/", {
      status,
      frameOptions: null,
      body: "x",
    });
    const lines = await smoke(domain, fetcher);
    expect(problems(lines)).toHaveLength(1);
    expect(problems(lines)[0]).toContain("PROBLEM /");
    expect(problems(lines)[0]).toContain(String(status));
  });

  it("flags / when it is refused but the login page is not shown", async () => {
    const { fetcher } = withReply("/", {
      status: 403,
      frameOptions: null,
      body: "<Error><Code>AccessDenied</Code></Error>",
    });
    const lines = await smoke(domain, fetcher);
    expect(problems(lines)).toHaveLength(1);
    expect(problems(lines)[0]).toContain("login page is not shown");
  });

  it.each([
    ["is missing", { status: 404, frameOptions: null, body: "" }],
    ["is refused", { status: 403, frameOptions: null, body: loginPage }],
    [
      "has no login page in it",
      { status: 200, frameOptions: "SAMEORIGIN", body: "<html></html>" },
    ],
  ])("flags /login.html when it %s", async (_name, reply) => {
    const { fetcher } = withReply("/login.html", reply);
    expect(problems(await smoke(domain, fetcher))).toHaveLength(1);
  });

  it.each([
    ["has no frame header", null],
    ["is DENY", "DENY"],
    ["is another value", "ALLOW-FROM https://x.example"],
  ])("flags /login.html when the frame header %s", async (_name, header) => {
    const { fetcher } = withReply("/login.html", {
      status: 200,
      frameOptions: header,
      body: loginPage,
    });
    const found = problems(await smoke(domain, fetcher));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("SAMEORIGIN");
  });

  it.each(["/api/ping", "/items/probe.html"])(
    "flags %s when it is served without the cookies",
    async (path) => {
      const { fetcher } = withReply(path, {
        status: 200,
        frameOptions: null,
        body: "{}",
      });
      const found = problems(await smoke(domain, fetcher));
      expect(found).toHaveLength(1);
      expect(found[0]).toContain(path);
      expect(found[0]).toContain("gate");
    },
  );

  it.each([401, 403])("accepts %i for a gated address", async (status) => {
    const { fetcher } = fakeFetch({
      ...healthy,
      "/api/ping": { status, frameOptions: null, body: "" },
    });
    expect(problems(await smoke(domain, fetcher))).toEqual([]);
  });

  it("flags a gated address that is not found: the edge did not refuse it", async () => {
    const { fetcher } = withReply("/items/probe.html", {
      status: 404,
      frameOptions: null,
      body: "",
    });
    expect(problems(await smoke(domain, fetcher))).toHaveLength(1);
  });

  it("shows only the start of a long body in a problem line", async () => {
    const { fetcher } = withReply("/", {
      status: 200,
      frameOptions: null,
      body: `${"x".repeat(300)}END`,
    });
    const line = problems(await smoke(domain, fetcher))[0] ?? "";
    expect(line).not.toContain("END");
    expect(line.length).toBeLessThan(260);
  });
});

describe("smoke: a site that cannot be reached", () => {
  it.each([
    [
      "a timeout",
      Object.assign(new Error("The operation was aborted due to timeout"), {
        name: "TimeoutError",
      }),
    ],
    [
      "a refused connection",
      new TypeError("fetch failed", {
        cause: Object.assign(new Error("connect ECONNREFUSED 1.2.3.4:443"), {
          code: "ECONNREFUSED",
        }),
      }),
    ],
    [
      "a name that does not resolve",
      new TypeError("fetch failed", {
        cause: new Error("getaddrinfo ENOTFOUND x.cloudfront.net"),
      }),
    ],
  ])(
    "turns %s into a PROBLEM line, not a crash, and checks the rest",
    async (_name, error) => {
      const { fetcher, urls } = fakeFetch({ ...healthy, "/": error });
      const lines = await smoke(domain, fetcher);
      expect(urls).toHaveLength(4);
      expect(problems(lines)).toHaveLength(1);
      expect(problems(lines)[0]).toMatch(
        /^PROBLEM \/: could not be fetched \(/,
      );
    },
  );

  it("has one PROBLEM for each address when nothing answers", async () => {
    const down = new Error("connect ECONNREFUSED");
    const { fetcher } = fakeFetch({
      "/": down,
      "/login.html": down,
      "/api/ping": down,
      "/items/probe.html": down,
    });
    expect(problems(await smoke(domain, fetcher))).toHaveLength(4);
  });

  it("says what the error was, and includes the cause that fetch hides", async () => {
    const error = new TypeError("fetch failed", {
      cause: new Error("connect ECONNREFUSED 1.2.3.4:443"),
    });
    const { fetcher } = fakeFetch({ ...healthy, "/login.html": error });
    const line = problems(await smoke(domain, fetcher))[0] ?? "";
    expect(line).toContain("fetch failed");
    expect(line).toContain("ECONNREFUSED");
  });
});

describe("realFetcher", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks without following redirects or sending cookies, and reads the start of the body", async () => {
    const seen: { url: string; init: RequestInit | undefined }[] = [];
    const fake = (url: string | URL | Request, init?: RequestInit) => {
      seen.push({ url: typeof url === "string" ? url : "not a string", init });
      return Promise.resolve(
        new Response("y".repeat(9000), {
          status: 403,
          headers: { "X-Frame-Options": "SAMEORIGIN" },
        }),
      );
    };
    const reply = await realFetcher(fake)("https://x.example/");
    expect(reply.status).toBe(403);
    expect(reply.frameOptions).toBe("SAMEORIGIN");
    expect(reply.body.length).toBeLessThanOrEqual(4000);
    expect(seen[0]?.url).toBe("https://x.example/");
    expect(seen[0]?.init?.redirect).toBe("manual");
    expect(seen[0]?.init?.credentials).toBe("omit");
    expect(seen[0]?.init?.signal).toBeInstanceOf(AbortSignal);
    expect(seen[0]?.init?.headers).toBeUndefined();
  });

  it("passes on a failure, for smoke to turn into a PROBLEM line", async () => {
    const fake = () => Promise.reject(new TypeError("fetch failed"));
    await expect(
      realFetcher(fake as unknown as typeof fetch)("https://x.example/"),
    ).rejects.toThrow("fetch failed");
  });

  it("uses the global fetch by default, which a test cannot reach", async () => {
    const stub = vi.fn(() => Promise.resolve(new Response("ok")));
    vi.stubGlobal("fetch", stub);
    await realFetcher()("https://x.example/");
    expect(stub).toHaveBeenCalledTimes(1);
  });
});
