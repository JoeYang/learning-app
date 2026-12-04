import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  failed,
  fakeReport,
  fakeRunner,
  type Answer,
  type Call,
} from "../testing/fakes";
import {
  publish,
  realFetcher,
  smoke,
  type Fetcher,
  type Reply,
} from "./publish";
import { DeployError } from "./run";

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
  "/spike/index.html": {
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
  it("asks for the five addresses, once each, with nothing but the address", async () => {
    const { fetcher, urls } = fakeFetch();
    await smoke(domain, fetcher);
    expect(urls).toEqual([
      `https://${domain}/`,
      `https://${domain}/login.html`,
      `https://${domain}/api/ping`,
      `https://${domain}/items/probe.html`,
      `https://${domain}/spike/index.html`,
    ]);
  });

  it("says ok for each, and finds no problem", async () => {
    const { fetcher } = fakeFetch();
    const lines = await smoke(domain, fetcher);
    expect(lines).toHaveLength(5);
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

  it.each(["/api/ping", "/items/probe.html", "/spike/index.html"])(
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

  it.each(["/items/probe.html", "/spike/index.html"])(
    "flags %s when it is not found: the edge did not refuse it",
    async (path) => {
      const { fetcher } = withReply(path, {
        status: 404,
        frameOptions: null,
        body: "",
      });
      const found = problems(await smoke(domain, fetcher));
      expect(found).toHaveLength(1);
      expect(found[0]).toContain(path);
    },
  );

  it("finds /spike/index.html refused without cookies, as the gate refuses it", async () => {
    const { fetcher } = fakeFetch();
    const lines = await smoke(domain, fetcher);
    expect(lines.at(-1)).toMatch(
      /^ok {6}\/spike\/index\.html: not served without the cookies \(403\)/,
    );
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
      expect(urls).toHaveLength(5);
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
      "/spike/index.html": down,
    });
    expect(problems(await smoke(domain, fetcher))).toHaveLength(5);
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

describe("publish", () => {
  let work: string;

  beforeEach(() => {
    work = mkdtempSync(join(tmpdir(), "publish-test-"));
  });

  afterEach(() => {
    rmSync(work, { recursive: true, force: true });
  });

  const outputs = (values: Record<string, string>) =>
    JSON.stringify(
      Object.fromEntries(
        Object.entries(values).map(([name, value]) => [
          name,
          { value, type: "string", sensitive: false },
        ]),
      ),
    );

  const made = {
    domain: "d111111abcdef8.cloudfront.net",
    distribution_id: "E1ABCDEF234567",
    bucket: "learning-app-123456789012",
    table: "learning-app",
  };

  /** Where the spike goes in the bucket: its own folder. */
  const spikeTarget = "s3://learning-app-123456789012/spike/";

  interface Setup {
    readonly built?: Error;
    readonly files?: string[];
    readonly output?: string | Error;
    readonly sync?: string | Error;
    readonly invalidate?: string | Error;
    /** The spike's build (npm run spike:build): it fails, or makes these files. */
    readonly spikeBuilt?: Error;
    readonly spikeFiles?: string[];
    readonly spikeSync?: string | Error;
  }

  function setup(options: Setup = {}) {
    const distDir = join(work, "dist");
    const spikeDir = join(work, "spike-dist");
    const infraDir = join(work, "infra");
    const fake = fakeRunner((call: Call): Answer => {
      if (call.line === "npm run build -w packages/app") {
        if (options.built !== undefined) {
          return options.built;
        }
        mkdirSync(distDir, { recursive: true });
        for (const name of options.files ?? ["index.html", "login.html"]) {
          writeFileSync(join(distDir, name), "<html></html>");
        }
        return "built";
      }
      if (call.line === "npm run spike:build -w tools") {
        if (options.spikeBuilt !== undefined) {
          return options.spikeBuilt;
        }
        mkdirSync(spikeDir, { recursive: true });
        for (const name of options.spikeFiles ?? ["index.html", "sw.js"]) {
          writeFileSync(join(spikeDir, name), "<html></html>");
        }
        return "spike built";
      }
      if (call.args.includes("output")) {
        return options.output ?? outputs(made);
      }
      if (call.args.includes("sync") && call.args.includes(spikeTarget)) {
        return (
          options.spikeSync ??
          "upload: spike-dist/index.html to s3://learning-app-123456789012/spike/index.html\n"
        );
      }
      if (call.args.includes("sync")) {
        return (
          options.sync ??
          "upload: dist/index.html to s3://learning-app-123456789012/index.html\nupload: dist/login.html to s3://learning-app-123456789012/login.html\n"
        );
      }
      if (call.args.includes("create-invalidation")) {
        return options.invalidate ?? "{}";
      }
      return "";
    });
    const report = fakeReport();
    return {
      ...fake,
      report,
      distDir,
      spikeDir,
      infraDir,
      options: (extra: { dryRun?: boolean } = {}) => ({
        run: fake.run,
        env: { AWS_ACCESS_KEY_ID: "ASIATESTONLY" },
        report,
        dryRun: false,
        infraDir,
        distDir,
        spikeDir,
        ...extra,
      }),
    };
  }

  const aws = (s: ReturnType<typeof setup>) =>
    s.lines().filter((line) => line.startsWith("aws "));

  describe("a real run", () => {
    it("builds the app and the spike, reads the outputs, syncs the app without the items and the spike, then the spike, then tells CloudFront", async () => {
      const s = setup();
      const address = await publish(s.options());
      expect(address).toBe("https://d111111abcdef8.cloudfront.net/");
      expect(s.lines()).toEqual([
        "npm run build -w packages/app",
        "npm run spike:build -w tools",
        `terraform -chdir=${s.infraDir} output -json`,
        `aws s3 sync ${s.distDir} s3://learning-app-123456789012 --delete --exclude items/* --exclude spike/* --cache-control no-cache`,
        `aws s3 sync ${s.spikeDir} ${spikeTarget} --delete --cache-control no-cache`,
        "aws cloudfront create-invalidation --distribution-id E1ABCDEF234567 --paths /*",
      ]);
    });

    it("never deletes what is under items/ or spike/ with the app's sync: it excludes both", async () => {
      const s = setup();
      await publish(s.options());
      const sync = s.calls.find(
        (call) =>
          call.args.includes("sync") && !call.args.includes(spikeTarget),
      );
      const args = sync?.args ?? [];
      expect(args).toContain("--delete");
      const excluded = args.flatMap((arg, i) =>
        arg === "--exclude" ? [args[i + 1]] : [],
      );
      expect(excluded).toEqual(["items/*", "spike/*"]);
      expect(args).not.toContain("--include");
      expect(args).not.toContain("--dryrun");
    });

    it("puts the spike in the spike/ folder of the bucket, and deletes there only what the spike no longer has", async () => {
      const s = setup();
      await publish(s.options());
      const sync = s.calls.find((call) => call.args.includes(spikeTarget));
      const args = sync?.args ?? [];
      expect(args.slice(0, 4)).toEqual(["s3", "sync", s.spikeDir, spikeTarget]);
      expect(args).toContain("--delete");
      expect(args).toContain("--cache-control");
      expect(args).not.toContain("--exclude");
      expect(args).not.toContain("--dryrun");
    });

    it("gives every program but the builds the signed-in environment", async () => {
      const s = setup();
      await publish(s.options());
      const programs = s.calls.filter((call) => call.command !== "npm");
      expect(programs.length).toBeGreaterThanOrEqual(4);
      for (const call of programs) {
        expect(call.env).toEqual({ AWS_ACCESS_KEY_ID: "ASIATESTONLY" });
      }
    });

    it("says how many files were uploaded and deleted, for the app and for the spike", async () => {
      const s = setup({
        sync: "upload: a to s3://b/a\nupload: c to s3://b/c\ndelete: s3://b/old\n",
        spikeSync:
          "upload: x to s3://b/spike/x\ndelete: s3://b/spike/y\ndelete: s3://b/spike/z\n",
      });
      await publish(s.options());
      const said = s.report.said.join("\n");
      expect(said).toContain("2 uploaded, 1 deleted");
      expect(said).toContain("spike: 1 uploaded, 2 deleted");
    });

    it("stops, and uploads nothing, when the spike does not build", async () => {
      const s = setup({
        spikeBuilt: failed("spike build: the template could not be read"),
      });
      const failure = await publish(s.options()).catch(
        (error: unknown) => error,
      );
      expect(failure).toBeInstanceOf(DeployError);
      expect((failure as DeployError).step).toBe("publish");
      expect((failure as DeployError).message).toContain(
        "the spike was not built",
      );
      expect((failure as DeployError).message).toContain("template");
      // Not even Terraform is asked: nothing is changed or looked up.
      expect(s.lines()).toEqual([
        "npm run build -w packages/app",
        "npm run spike:build -w tools",
      ]);
    });

    it("stops, and uploads nothing, when the spike's build has no index.html", async () => {
      const s = setup({ spikeFiles: ["sw.js"] });
      await expect(publish(s.options())).rejects.toThrow(
        /publish: the spike's build has no index\.html/,
      );
      expect(aws(s)).toEqual([]);
    });

    it("does not build the spike when the app did not build", async () => {
      const s = setup({ built: failed("error during build") });
      await expect(publish(s.options())).rejects.toThrow(
        /the app was not built/,
      );
      expect(s.lines()).toEqual(["npm run build -w packages/app"]);
    });

    it("stops at a failed spike upload, and does not tell CloudFront", async () => {
      const s = setup({
        spikeSync: failed("AccessDenied: s3:PutObject spike/"),
      });
      const failure = await publish(s.options()).catch(
        (error: unknown) => error,
      );
      expect(failure).toBeInstanceOf(DeployError);
      expect((failure as DeployError).message).toContain(
        "the spike upload failed",
      );
      expect((failure as DeployError).message).toContain("AccessDenied");
      // The app was uploaded first: say so, so that it is not thought undone.
      expect((failure as DeployError).message).toContain("app was uploaded");
      expect(
        s.lines().some((line) => line.includes("create-invalidation")),
      ).toBe(false);
    });

    it("does not upload the spike when the app's upload failed", async () => {
      const s = setup({ sync: failed("AccessDenied") });
      await expect(publish(s.options())).rejects.toThrow(/the upload failed/);
      expect(s.lines().some((line) => line.includes(spikeTarget))).toBe(false);
    });

    it("stops, and uploads nothing, when the app does not build", async () => {
      const s = setup({ built: failed("error during build: bad import") });
      const failure = await publish(s.options()).catch(
        (error: unknown) => error,
      );
      expect(failure).toBeInstanceOf(DeployError);
      expect((failure as DeployError).step).toBe("publish");
      expect((failure as DeployError).message).toContain(
        "the app was not built",
      );
      expect((failure as DeployError).message).toContain("bad import");
      expect(aws(s)).toEqual([]);
    });

    it.each(["login.html", "index.html"])(
      "stops, and uploads nothing, when the build has no %s",
      async (missing) => {
        const s = setup({
          files: ["index.html", "login.html"].filter(
            (name) => name !== missing,
          ),
        });
        await expect(publish(s.options())).rejects.toThrow(
          new RegExp(`publish: .*${missing.replace(".", "\\.")}`),
        );
        expect(aws(s)).toEqual([]);
      },
    );

    it("says to run deploy first when Terraform has made nothing, and uploads nothing", async () => {
      const s = setup({ output: "{}" });
      const failure = await publish(s.options()).catch(
        (error: unknown) => error,
      );
      expect(failure).toBeInstanceOf(DeployError);
      expect((failure as DeployError).message).toContain("run deploy first");
      expect((failure as DeployError).message).toContain(
        "no domain, distribution_id, bucket, table",
      );
      expect(aws(s)).toEqual([]);
    });

    it("names what is missing when only some outputs are there", async () => {
      const s = setup({
        output: outputs({ domain: made.domain, bucket: made.bucket }),
      });
      await expect(publish(s.options())).rejects.toThrow(
        /no distribution_id, table/,
      );
      expect(aws(s)).toEqual([]);
    });

    it.each([
      ["Terraform fails", failed("Error: no state")],
      ["it answers text that is not JSON", "Terraform is not ready"],
      ["it answers a list", "[]"],
      ["it answers null", "null"],
    ])("stops when %s", async (_name, output) => {
      const s = setup({ output });
      await expect(publish(s.options())).rejects.toThrow(/publish: /);
      expect(aws(s)).toEqual([]);
    });

    it.each([
      ["a bucket that reads as an option", { bucket: "--delete" }],
      ["a bucket with a space", { bucket: "my bucket" }],
      ["a bucket with a path in it", { bucket: "../elsewhere" }],
      [
        "a distribution that reads as an option",
        { distribution_id: "--paths" },
      ],
      ["a domain that is not CloudFront's", { domain: "evil.example.com" }],
    ])("refuses %s, and uploads nothing", async (_name, change) => {
      const s = setup({ output: outputs({ ...made, ...change }) });
      await expect(publish(s.options())).rejects.toThrow(/publish: .*not a /);
      expect(aws(s)).toEqual([]);
    });

    it("stops at a failed sync, and does not tell CloudFront", async () => {
      const s = setup({ sync: failed("AccessDenied: s3:PutObject") });
      const failure = await publish(s.options()).catch(
        (error: unknown) => error,
      );
      expect((failure as DeployError).message).toContain("the upload failed");
      expect((failure as DeployError).message).toContain("AccessDenied");
      expect(
        s.lines().some((line) => line.includes("create-invalidation")),
      ).toBe(false);
    });

    it("says that the files are up but CloudFront was not told, when the invalidation fails", async () => {
      const s = setup({
        invalidate: failed("AccessDenied: cloudfront:CreateInvalidation"),
      });
      const failure = await publish(s.options()).catch(
        (error: unknown) => error,
      );
      expect((failure as DeployError).message).toContain("uploaded");
      expect((failure as DeployError).message).toContain(
        "CloudFront was not told",
      );
      expect((failure as DeployError).message).toContain("publish again");
    });
  });

  describe("a dry run", () => {
    it("builds both, reads the outputs, runs both syncs with --dryrun, and changes nothing", async () => {
      const s = setup({
        sync: "(dryrun) upload: dist/index.html to s3://learning-app-123456789012/index.html\n",
        spikeSync:
          "(dryrun) upload: spike-dist/index.html to s3://learning-app-123456789012/spike/index.html\n",
      });
      const address = await publish(s.options({ dryRun: true }));
      expect(address).toBe("https://d111111abcdef8.cloudfront.net/");
      expect(s.lines()).toEqual([
        "npm run build -w packages/app",
        "npm run spike:build -w tools",
        `terraform -chdir=${s.infraDir} output -json`,
        `aws s3 sync ${s.distDir} s3://learning-app-123456789012 --delete --exclude items/* --exclude spike/* --cache-control no-cache --dryrun`,
        `aws s3 sync ${s.spikeDir} ${spikeTarget} --delete --cache-control no-cache --dryrun`,
      ]);
      const said = s.report.said.join("\n");
      expect(said).toContain("(dryrun) upload: dist/index.html");
      expect(said).toContain("(dryrun) upload: spike-dist/index.html");
      expect(said).toContain(
        "would run: aws cloudfront create-invalidation --distribution-id E1ABCDEF234567 --paths /*",
      );
    });

    it("uploads nothing: every sync has --dryrun, and CloudFront is not told", async () => {
      const s = setup();
      await publish(s.options({ dryRun: true }));
      const syncs = s.calls.filter((call) => call.args.includes("sync"));
      expect(syncs).toHaveLength(2);
      for (const call of syncs) {
        expect(call.args).toContain("--dryrun");
      }
      expect(
        s.lines().some((line) => line.includes("create-invalidation")),
      ).toBe(false);
    });

    it("lists what the spike would change on its own, after the app's list", async () => {
      const s = setup({
        sync: "(dryrun) upload: dist/index.html to s3://b/index.html\n",
        spikeSync: "(dryrun) delete: s3://b/spike/old.js\n",
      });
      await publish(s.options({ dryRun: true }));
      const said = s.report.said;
      const app = said.findIndex((line) => line.includes("dist/index.html"));
      const spike = said.findIndex((line) => line.includes("spike/old.js"));
      expect(app).toBeGreaterThan(-1);
      expect(spike).toBeGreaterThan(app);
    });

    it("says what it would upload when the resources are not there yet, and calls no aws", async () => {
      const s = setup({ output: "{}" });
      const address = await publish(s.options({ dryRun: true }));
      expect(address).toBeUndefined();
      expect(aws(s)).toEqual([]);
      expect(s.report.said.join("\n")).toContain("would upload the built app");
    });

    it("notes a Terraform that cannot answer, and says what it would upload", async () => {
      const s = setup({
        output: failed("Error: Backend initialization required"),
      });
      const address = await publish(s.options({ dryRun: true }));
      expect(address).toBeUndefined();
      expect(s.report.noted[0]).toContain("Backend initialization required");
      expect(aws(s)).toEqual([]);
    });

    it("notes a dry-run sync that cannot run (no way to sign in), and goes on to the spike's", async () => {
      const s = setup({ sync: failed("Unable to locate credentials") });
      const address = await publish(s.options({ dryRun: true }));
      expect(address).toBe("https://d111111abcdef8.cloudfront.net/");
      expect(s.report.noted[0]).toContain("Unable to locate credentials");
      expect(s.lines().some((line) => line.includes(spikeTarget))).toBe(true);
    });

    it("notes a dry-run sync of the spike that cannot run, on its own", async () => {
      const s = setup({ spikeSync: failed("Unable to locate credentials") });
      const address = await publish(s.options({ dryRun: true }));
      expect(address).toBe("https://d111111abcdef8.cloudfront.net/");
      expect(s.report.noted).toHaveLength(1);
      expect(s.report.noted[0]).toContain("spike");
      expect(s.report.noted[0]).toContain("Unable to locate credentials");
    });

    it("still stops when the app does not build: that needs no AWS", async () => {
      const s = setup({ built: failed("error during build") });
      await expect(publish(s.options({ dryRun: true }))).rejects.toThrow(
        /the app was not built/,
      );
    });

    it("still stops when the spike does not build: that needs no AWS", async () => {
      const s = setup({ spikeBuilt: failed("spike build failed") });
      await expect(publish(s.options({ dryRun: true }))).rejects.toThrow(
        /the spike was not built/,
      );
      expect(aws(s)).toEqual([]);
    });
  });
});
