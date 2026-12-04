import { stat } from "node:fs/promises";
import { join } from "node:path";
import { DeployError, tail, type Env, type Report, type Runner } from "./run";

/** What the smoke check needs of an answer. */
export interface Reply {
  readonly status: number;
  /** The X-Frame-Options header, or null when there is none. */
  readonly frameOptions: string | null;
  /** The start of the body. */
  readonly body: string;
}

/** Fetches an address with no cookies. It rejects when the site cannot be reached. */
export type Fetcher = (url: string) => Promise<Reply>;

const bodyStart = 4000;
const timeout = 20_000;

/**
 * The real fetcher: no cookies, no redirects followed, a timeout, and the start of the
 * body. A test gives smoke a fake instead. `fetchFn` is for a test of this function.
 */
export function realFetcher(fetchFn?: typeof fetch): Fetcher {
  return async (url) => {
    const answer = await (fetchFn ?? globalThis.fetch)(url, {
      method: "GET",
      redirect: "manual",
      credentials: "omit",
      signal: AbortSignal.timeout(timeout),
    });
    const text = await answer.text();
    return {
      status: answer.status,
      frameOptions: answer.headers.get("x-frame-options"),
      body: text.slice(0, bodyStart),
    };
  };
}

/** Why a fetch failed, with the cause that fetch hides in `cause`. */
function whyNot(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  const cause = error.cause instanceof Error ? ` (${error.cause.message})` : "";
  return `${error.message}${cause}`;
}

/** The start of a body, on one line, for a PROBLEM line. */
function glimpse(body: string): string {
  return body.replace(/\s+/g, " ").trim().slice(0, 80);
}

const isLoginPage = (body: string) => body.includes("Passcode");

/**
 * What a browser with no cookies gets from the site, one line for each thing checked:
 * `ok` or `PROBLEM`. The login page must be shown in place of the page (a 403 with the
 * login page), /login.html must be open and frameable by the app (SAMEORIGIN), and a
 * gated API address, an item address and the spike's page must be refused. A timeout, a refused connection
 * or a name that does not resolve is a PROBLEM line, never a crash.
 */
export async function smoke(
  domain: string,
  fetcher: Fetcher = realFetcher(),
): Promise<string[]> {
  const look = async (path: string): Promise<Reply | string> => {
    try {
      return await fetcher(`https://${domain}${path}`);
    } catch (error) {
      return whyNot(error);
    }
  };
  const lines: string[] = [];

  const home = await look("/");
  if (typeof home === "string") {
    lines.push(`PROBLEM /: could not be fetched (${home})`);
  } else if (home.status === 403 && isLoginPage(home.body)) {
    lines.push("ok      /: the login page is shown in place of the page");
  } else if (home.status === 403) {
    lines.push(
      "PROBLEM /: refused, but the login page is not shown in its place; open /login.html to look",
    );
  } else {
    lines.push(
      `PROBLEM /: expected a refusal with the login page, got ${String(home.status)}: ${glimpse(home.body)}`,
    );
  }

  const login = await look("/login.html");
  if (typeof login === "string") {
    lines.push(`PROBLEM /login.html: could not be fetched (${login})`);
  } else if (login.status !== 200 || !isLoginPage(login.body)) {
    lines.push(
      `PROBLEM /login.html: expected the login page, got ${String(login.status)}: ${glimpse(login.body)}`,
    );
  } else if (login.frameOptions?.toUpperCase() !== "SAMEORIGIN") {
    lines.push(
      `PROBLEM /login.html: X-Frame-Options is ${login.frameOptions ?? "missing"}, expected SAMEORIGIN`,
    );
  } else {
    lines.push(
      "ok      /login.html: open to everyone, and frameable by the app",
    );
  }

  for (const path of ["/api/ping", "/items/probe.html", "/spike/index.html"]) {
    const reply = await look(path);
    if (typeof reply === "string") {
      lines.push(`PROBLEM ${path}: could not be fetched (${reply})`);
    } else if (reply.status === 401 || reply.status === 403) {
      lines.push(
        `ok      ${path}: not served without the cookies (${String(reply.status)})`,
      );
    } else {
      lines.push(
        `PROBLEM ${path}: expected the gate to refuse it, got ${String(reply.status)}: ${glimpse(reply.body)}`,
      );
    }
  }
  return lines;
}

// ---------- publish: build the app, upload it, tell CloudFront ----------

export interface PublishOptions {
  readonly run: Runner;
  /** The signed-in environment (see signin.ts). */
  readonly env: Env;
  readonly report: Report;
  readonly dryRun: boolean;
  /** The folder of the Terraform files (infra/): its outputs say where to upload. */
  readonly infraDir: string;
  /** The built app (packages/app/dist). */
  readonly distDir: string;
  /** The built spike (tools/spike/dist). It is published at /spike/. */
  readonly spikeDir: string;
}

/** What Terraform must have made before anything can be published. */
const outputNames = ["domain", "distribution_id", "bucket", "table"] as const;
type OutputName = (typeof outputNames)[number];

/** The shapes of the values that go on a command line: none may read as an option. */
const shapes = {
  bucket: {
    what: "a bucket name",
    test: /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/,
  },
  distribution_id: {
    what: "a distribution id",
    test: /^[A-Z0-9]{8,20}$/,
  },
  domain: {
    what: "a CloudFront address",
    test: /^[a-z0-9]+\.cloudfront\.net$/,
  },
} as const;

function reasonOf(error: unknown): string {
  return tail(error instanceof Error ? error.message : String(error));
}

/** Reads `terraform output -json`: the value of each output, by name. */
function readOutputs(text: string): Partial<Record<OutputName, string>> {
  const found: unknown = JSON.parse(text);
  if (typeof found !== "object" || found === null || Array.isArray(found)) {
    throw new Error("Terraform's outputs are not a JSON object");
  }
  const outputs: Partial<Record<OutputName, string>> = {};
  for (const name of outputNames) {
    const entry = (found as Record<string, unknown>)[name];
    const value =
      typeof entry === "object" && entry !== null
        ? (entry as { value?: unknown }).value
        : undefined;
    if (typeof value === "string" && value !== "") {
      outputs[name] = value;
    }
  }
  return outputs;
}

const listLimit = 30;

/** The lines that `aws s3 sync` printed, as much as is useful to read. */
function showChanges(report: Report, text: string): void {
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  for (const line of lines.slice(0, listLimit)) {
    report.say(`   ${line}`);
  }
  if (lines.length > listLimit) {
    report.say(`   ... and ${String(lines.length - listLimit)} more`);
  }
}

/** How many files an `aws s3 sync` uploaded and deleted, from what it printed. */
function countChanges(text: string): string {
  const lines = text.split("\n");
  const uploaded = lines.filter((line) => line.startsWith("upload:")).length;
  const deleted = lines.filter((line) => line.startsWith("delete:")).length;
  return `${String(uploaded)} uploaded, ${String(deleted)} deleted`;
}

/**
 * Step 6. Builds the app and the spike, uploads them to the bucket and tells CloudFront.
 * The app's upload deletes what the app no longer has, but never what is under items/,
 * which is where the features' own pages go, or under spike/, which is the spike's (the
 * sync excludes items/* and spike/*). The spike (tools/spike, a throwaway page for the
 * iPhone checks) goes to /spike/, with its own upload that deletes only under spike/.
 * Answers the site's address, or undefined when a dry run finds that the resources are
 * not made yet.
 *
 * Both builds come before anything is looked up or uploaded, so a build that fails stops
 * the publish with nothing changed. A real run stops at the first failure. A dry run still
 * builds (that needs no AWS), runs each sync with --dryrun to list what would change, and
 * notes what it cannot do.
 */
export async function publish(
  options: PublishOptions,
): Promise<string | undefined> {
  const { run, env, report, dryRun, infraDir, distDir, spikeDir } = options;
  report.say(
    "6. Publish: build the app and the spike, upload them, tell CloudFront",
  );

  try {
    await run("npm", ["run", "build", "-w", "packages/app"]);
  } catch (error) {
    throw new DeployError(
      "publish",
      `the app was not built: ${reasonOf(error)}`,
      { cause: error },
    );
  }
  // Every refusal shows /login.html, so a bucket without it shows a visitor nothing.
  for (const name of ["index.html", "login.html"]) {
    try {
      await stat(join(distDir, name));
    } catch (error) {
      throw new DeployError(
        "publish",
        `the build has no ${name} in ${distDir}, so nothing was published`,
        { cause: error },
      );
    }
  }
  try {
    await run("npm", ["run", "spike:build", "-w", "tools"]);
  } catch (error) {
    throw new DeployError(
      "publish",
      `the spike was not built: ${reasonOf(error)}`,
      { cause: error },
    );
  }
  try {
    await stat(join(spikeDir, "index.html"));
  } catch (error) {
    throw new DeployError(
      "publish",
      `the spike's build has no index.html in ${spikeDir}, so nothing was published`,
      { cause: error },
    );
  }
  report.say("   built");

  let outputs: Partial<Record<OutputName, string>> = {};
  try {
    outputs = readOutputs(
      await run("terraform", [`-chdir=${infraDir}`, "output", "-json"], env),
    );
  } catch (error) {
    const trouble = `Terraform could not say what exists: ${reasonOf(error)}`;
    if (!dryRun) {
      throw new DeployError("publish", `${trouble}\nRun deploy first.`, {
        cause: error,
      });
    }
    report.note(trouble);
  }

  const missing = outputNames.filter((name) => outputs[name] === undefined);
  if (missing.length > 0) {
    if (!dryRun) {
      throw new DeployError(
        "publish",
        `the AWS resources are not all there yet (no ${missing.join(", ")}), so nothing was published; run deploy first`,
      );
    }
    report.say(
      "   would upload the built app and the spike to the site's bucket, then tell CloudFront (the bucket does not exist yet)",
    );
    return undefined;
  }
  const { domain = "", distribution_id: id = "", bucket = "" } = outputs;
  for (const [name, text] of [
    ["bucket", bucket],
    ["distribution_id", id],
    ["domain", domain],
  ] as const) {
    if (!shapes[name].test.test(text)) {
      throw new DeployError(
        "publish",
        `"${text.slice(0, 60)}" is not ${shapes[name].what}, so nothing was published`,
      );
    }
  }

  const address = `https://${domain}/`;
  const sync = [
    "s3",
    "sync",
    distDir,
    `s3://${bucket}`,
    "--delete",
    "--exclude",
    "items/*",
    "--exclude",
    "spike/*",
    "--cache-control",
    "no-cache",
  ];
  // The spike's own folder of the bucket: --delete here removes only what is under spike/.
  const spikeSync = [
    "s3",
    "sync",
    spikeDir,
    `s3://${bucket}/spike/`,
    "--delete",
    "--cache-control",
    "no-cache",
  ];
  const invalidate = [
    "cloudfront",
    "create-invalidation",
    "--distribution-id",
    id,
    "--paths",
    "/*",
  ];

  if (dryRun) {
    report.say("   would upload (the list is what would change):");
    try {
      showChanges(report, await run("aws", [...sync, "--dryrun"], env));
    } catch (error) {
      report.note(`the dry-run upload could not run: ${reasonOf(error)}`);
    }
    report.say(
      "   would upload the spike to /spike/ (the list is what would change):",
    );
    try {
      showChanges(report, await run("aws", [...spikeSync, "--dryrun"], env));
    } catch (error) {
      report.note(
        `the dry-run upload of the spike could not run: ${reasonOf(error)}`,
      );
    }
    report.say(`   would run: aws ${invalidate.join(" ")}`);
    return address;
  }

  let changes: string;
  try {
    changes = await run("aws", sync, env);
  } catch (error) {
    throw new DeployError("publish", `the upload failed: ${reasonOf(error)}`, {
      cause: error,
    });
  }
  report.say(`   ${countChanges(changes)}`);
  let spikeChanges: string;
  try {
    spikeChanges = await run("aws", spikeSync, env);
  } catch (error) {
    throw new DeployError(
      "publish",
      `the spike upload failed: ${reasonOf(error)}\nThe app was uploaded, but CloudFront was not told, so it may show the old files for a while. Run publish again.`,
      { cause: error },
    );
  }
  report.say(`   spike: ${countChanges(spikeChanges)}`);
  try {
    await run("aws", invalidate, env);
  } catch (error) {
    throw new DeployError(
      "publish",
      `the files are uploaded, but CloudFront was not told, so it may show the old ones for a while: ${reasonOf(error)}\nRun publish again.`,
      { cause: error },
    );
  }
  report.say("   CloudFront was told to drop what it kept");
  return address;
}
