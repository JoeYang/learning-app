import { createHash } from "node:crypto";
import { OWNER_TOKEN_HEADER } from "@joes-learning-app/schema";
import { silentMp3 } from "../templates/silent-mp3";
import { secondsFor } from "./speaker";

/** One request that the fake site received. */
export interface Received {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
  /** The signal of the request, so that a test can see that it has a timeout. */
  signal: AbortSignal | undefined;
  redirect: RequestInit["redirect"] | undefined;
}

/** An answer that a test makes the site give, in place of its real one. */
export interface Reply {
  status?: number;
  /** A JSON answer. */
  json?: unknown;
  /** A text answer, with `contentType` (default `text/html`). */
  text?: string;
  contentType?: string;
  /** `Set-Cookie` headers. */
  cookies?: string[];
  /** A fault in place of an answer: the request throws this. */
  fault?: unknown;
  /** The request never answers, until its signal aborts it. */
  hang?: boolean;
  /** The headers arrive but the body never does, until the signal aborts it. */
  hangBody?: boolean;
}

/**
 * The study site, as a `fetch` function, for tests. It answers `POST /api/login` and
 * `POST /api/owner/speech` as the API does: the login needs the passcode and gives cookies, and
 * the speech route needs the cookies, the owner token and the hash of the body, and answers
 * silent MP3 sound whose length follows the text. It counts what it receives. `queue` makes
 * the next requests get a given answer, so that a test can break the site on purpose.
 */
export class FakeSite {
  readonly requests: Received[] = [];
  passcode = "the-right-passcode";
  token = "the-right-owner-token";
  cookies = [
    "CloudFront-Policy=policy-value-1; Path=/; Secure; HttpOnly",
    "CloudFront-Signature=signature-value-2; Path=/; Secure; HttpOnly",
  ];
  private readonly replies: Reply[] = [];

  /** The next requests, one reply for each, in order, whatever they are. */
  queue(...replies: Reply[]): void {
    this.replies.push(...replies);
  }

  get logins(): Received[] {
    return this.requests.filter((r) => r.url.endsWith("/api/login"));
  }

  get speeches(): Received[] {
    return this.requests.filter((r) => r.url.endsWith("/api/owner/speech"));
  }

  readonly fetch: typeof fetch = async (input, init) => {
    const received: Received = {
      url:
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url,
      method: init?.method ?? "GET",
      headers: headersOf(init?.headers),
      body: bodyText(init?.body),
      signal: init?.signal ?? undefined,
      redirect: init?.redirect,
    };
    this.requests.push(received);
    const reply = this.replies.shift() ?? this.answer(received);
    return await respond(reply, received.signal);
  };

  private answer(received: Received): Reply {
    const path = new URL(received.url).pathname;
    const sent = createHash("sha256").update(received.body).digest("hex");
    if (received.headers["x-amz-content-sha256"] !== sent) {
      return { status: 403, text: "<html>the body hash is wrong</html>" };
    }
    if (path === "/api/login") {
      const passcode = (JSON.parse(received.body) as { passcode?: unknown })
        .passcode;
      return passcode === this.passcode
        ? { json: { ok: true }, cookies: this.cookies }
        : { status: 401, json: { error: "that is not the passcode" } };
    }
    if (path === "/api/owner/speech") {
      const cookie = received.headers.cookie ?? "";
      const signedIn = this.cookies.every((c) =>
        cookie.includes(c.split(";", 1)[0] ?? "?"),
      );
      if (!signedIn) return { status: 403, text: "<html>sign in</html>" };
      if (received.headers[OWNER_TOKEN_HEADER] !== this.token) {
        return { status: 401, json: { error: "that is not the owner token" } };
      }
      const { text } = JSON.parse(received.body) as { text: string };
      return {
        json: {
          format: "mp3",
          audio: silentMp3(secondsFor(text)).toString("base64"),
        },
      };
    }
    return { status: 404, json: { error: "no such address" } };
  }
}

async function respond(
  reply: Reply,
  signal: AbortSignal | undefined,
): Promise<Response> {
  if (reply.fault !== undefined) {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- a fault that is not an Error is a case under test
    throw reply.fault;
  }
  if (reply.hang === true) await untilAborted(signal);
  const headers = new Headers();
  headers.set(
    "content-type",
    reply.json !== undefined
      ? "application/json"
      : (reply.contentType ?? "text/html"),
  );
  for (const cookie of reply.cookies ?? [])
    headers.append("set-cookie", cookie);
  const body =
    reply.json !== undefined ? JSON.stringify(reply.json) : (reply.text ?? "");
  if (reply.hangBody === true) {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        signal?.addEventListener("abort", () => {
          controller.error(signal.reason);
        });
      },
    });
    return new Response(stream, { status: reply.status ?? 200, headers });
  }
  return new Response(body, { status: reply.status ?? 200, headers });
}

function untilAborted(signal: AbortSignal | undefined): Promise<never> {
  return new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => {
      reject(signal.reason as Error);
    });
  });
}

function headersOf(headers: RequestInit["headers"]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of new Headers(headers).entries()) out[name] = value;
  return out;
}

function bodyText(body: RequestInit["body"]): string {
  if (typeof body === "string") return body;
  if (body instanceof Uint8Array) return Buffer.from(body).toString("utf8");
  return "";
}
