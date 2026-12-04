import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { parseArgs } from "node:util";
import { errorForFault, errorText, redactor } from "../client-errors";
import { parseSetCookies } from "../cookies";
import { readSession, sessionPath, writeSession } from "../session";
import { checkSite } from "../site";
import { REQUEST_TIMEOUT_MS, StudyError } from "../types";
import { consoleIo, isMain, type Io } from "./io";
import { readPasscode } from "./passcode";

export const USAGE = `Usage: npm run study-login [-- --site https://<the site>]

Signs in to the site with the passcode and saves the session (the login cookies) in a file that
only you can read, so that the study MCP server can use the owner routes.

  --site <address>  The address of the site. Needed the first time; later the saved one is used.
  -h, --help        This text.

The passcode is read from stdin: with no echo on a terminal, or the first line of a pipe. It is
never taken from an option or from the environment.
Exit code 0: signed in. 1: the site refused or could not be reached. 2: a usage error.`;

/** Everything the command touches, so that a test can give its own. */
export interface LoginIo extends Io {
  /** Reads the passcode: from stdin, with no echo on a terminal. */
  readPasscode(): Promise<string>;
  /** The environment: `process.env`. */
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly fetch?: typeof fetch;
  readonly now?: () => Date;
  readonly home?: string;
  /** The time the login may take. Default: `REQUEST_TIMEOUT_MS`. */
  readonly timeoutMs?: number;
}

/** The gate gives these three cookies at least; a 200 without them is not the login. */
const NEEDED = [
  "CloudFront-Policy",
  "CloudFront-Signature",
  "CloudFront-Key-Pair-Id",
];

/** The longest passcode that the gate takes. */
const MOST_CHARS = 200;

/**
 * The `study-login` command: asks for the passcode, posts it to the site's login as the phone
 * does, and saves the cookies that come back. Answers the exit code: 0 when signed in, 1 when
 * the site refused or could not be reached, 2 for a usage error. Nothing is written unless the
 * site gave the cookies, and nothing printed repeats the passcode or a cookie.
 */
export async function main(argv: string[], io: LoginIo): Promise<number> {
  const usage = (message: string): number => {
    io.err(`study-login: ${message}`);
    io.err(USAGE);
    return 2;
  };
  const refused = (message: string): number => {
    io.err(`study-login: ${message}`);
    return 1;
  };

  let site: string | undefined;
  let help: boolean;
  try {
    const parsed = parseArgs({
      args: argv,
      options: {
        site: { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    });
    site = parsed.values.site;
    help = parsed.values.help === true;
  } catch (error) {
    const code = (error as { code?: string }).code;
    return usage(
      code === "ERR_PARSE_ARGS_INVALID_OPTION_VALUE"
        ? "--site needs the address of the site."
        : "the arguments are not valid: the only options are --site and --help, and the passcode is never an argument.",
    );
  }
  if (help) {
    io.out(USAGE);
    return 0;
  }

  let file: string;
  try {
    file = sessionPath(io.env, io.home ?? homedir());
    site = site === undefined ? await savedSite(file) : checkSite(site);
  } catch (error) {
    return usage(
      error instanceof StudyError ? error.message : "could not find the site.",
    );
  }

  let passcode: string;
  try {
    passcode = await io.readPasscode();
  } catch (error) {
    return usage(
      `the passcode could not be read (${error instanceof Error ? error.message : "unknown fault"}).`,
    );
  }
  if (passcode === "") {
    return usage("the passcode is empty: give it on stdin.");
  }
  if (passcode.length > MOST_CHARS) {
    return usage(
      `the passcode is longer than ${String(MOST_CHARS)} characters.`,
    );
  }

  const timeoutMs = io.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const body = Buffer.from(JSON.stringify({ passcode }), "utf8");
  let response: Response;
  let text: string;
  try {
    response = await (io.fetch ?? fetch)(`${site}/api/login`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        origin: site,
        "x-amz-content-sha256": createHash("sha256").update(body).digest("hex"),
      },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    text = await response.text();
  } catch (error) {
    return refused(errorForFault(error, timeoutMs).message);
  }

  if (response.status !== 200) {
    return refused(refusal(response.status, text, redactor([passcode])));
  }
  const cookies = parseSetCookies(response.headers.getSetCookie());
  if (!NEEDED.every((name) => name in cookies)) {
    return refused(
      "the site gave no login cookies. Is --site the address of the study site?",
    );
  }
  try {
    await writeSession(file, {
      site,
      cookies,
      savedAt: (io.now ?? (() => new Date()))().toISOString(),
    });
  } catch (error) {
    return refused(
      error instanceof StudyError
        ? error.message
        : "could not save the session.",
    );
  }
  io.out(`study-login: signed in to ${site}`);
  io.out(`study-login: the session is saved in ${file}`);
  return 0;
}

/** The site of the saved session, or a usage error that says to give --site. */
async function savedSite(file: string): Promise<string> {
  try {
    return (await readSession(file)).site;
  } catch {
    throw new StudyError(
      "config",
      "give the address of the site with --site the first time (there is no usable saved session).",
    );
  }
}

/** What to tell a person about a login that the site did not accept. `redact` hides the passcode. */
function refusal(
  status: number,
  body: string,
  redact: (text: string) => string,
): string {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    json = undefined;
  }
  const said = errorText(json, redact);
  switch (status) {
    case 401:
      return "wrong passcode.";
    case 429:
      return "too many wrong tries. The site locks an address after 5 wrong tries: wait 15 minutes, then try again.";
    case 503:
      return `the site is not ready (503): ${said ?? "no passcode is set yet, or it cannot be reached"}.`;
    case 403:
      return "the site answered with its login page, not the login. Is --site the address of the study site?";
    default:
      return `the site refused the login (${String(status)})${said === undefined ? "" : `: ${said}`}.`;
  }
}

// Run as a command, not when a test imports `main`.
if (isMain(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), {
    ...consoleIo,
    readPasscode: () => readPasscode(process.stdin, process.stderr),
    env: process.env,
  });
}
