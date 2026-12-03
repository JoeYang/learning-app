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
 * gated API address and an item address must be refused. A timeout, a refused connection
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

  for (const path of ["/api/ping", "/items/probe.html"]) {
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
