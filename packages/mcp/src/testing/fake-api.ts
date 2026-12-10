import { randomBytes } from "node:crypto";
import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { OWNER_TOKEN_HEADER } from "@joes-learning-app/schema";
import {
  LOGIN_PAGE,
  REQUIRED_COOKIES,
  act,
  cookieSet,
  postRefusal,
  say,
  send,
  setCookies,
  type Answer,
  type Reaction,
  type RecordedRequest,
} from "./fake-http";
import { installOwnerRoutes } from "./fake-owner";
import { installPublishRoutes } from "./fake-publish";
import { FakeStore } from "./fake-store";
import { installTopicRoutes } from "./fake-topics";
import { FakeUploads } from "./fake-upload";

/*
 * A stand-in for the site, for the tests of this package: CloudFront in front of the Lambda,
 * on 127.0.0.1 and in memory. It answers like them: with no cookies, every address but the
 * login gets the login page (a 403, as the real edge does, or a 200 when `edgeStatus` says
 * so); the owner routes want the token (a 401), and a POST must pass the gate's rules (a 415
 * or a 400). What each owner route does is added in `routes`.
 */

interface Rule {
  readonly match: string | RegExp;
  readonly reaction: Reaction;
  skip: number;
  times: number;
}

export interface FakeApiOptions {
  /** What the edge answers to a request with no cookies. The real one answers 403. */
  readonly edgeStatus?: 200 | 403;
  /** The most events in a page of results. The real one has 500. */
  readonly pageSize?: number;
  /** The time that the fake takes as now. */
  readonly now?: () => Date;
  /** Start the server of the upload form too. */
  readonly uploads?: boolean;
}

/** The fake site: its address, its secrets, the requests it was sent and the switches to break it. */
export class FakeApi {
  /** The owner token that the fake accepts. */
  readonly token = randomBytes(32).toString("base64url");
  /** The passcode that the fake's login accepts. */
  readonly passcode = randomBytes(9).toString("base64url");
  /** What the site holds: events, the items and the topics. A test sets it up and reads it. */
  readonly store = new FakeStore();
  /** The S3 form that a publish hands out: a server of its own, started with `uploads: true`. */
  readonly uploads = new FakeUploads(this.store);
  /** Every request, in the order it came, also those that were refused. */
  readonly requests: RecordedRequest[] = [];
  /** The sets of cookies that let a request in. A renewal adds one. */
  readonly cookieSets: Record<string, string>[] = [cookieSet("one")];
  /** When true, a 200 answer to a signed-in request carries a new set of cookies. */
  renewCookies = false;
  /** How many wrong passcodes the login has seen. From the sixth it answers 429. */
  wrongPasscodes = 0;
  readonly now: () => Date;
  readonly pageSize: number;
  readonly edgeStatus: 200 | 403;
  /** The owner routes, added by `fake-owner.ts`, `fake-publish.ts` and `fake-topics.ts`: the first that answers wins. */
  readonly routes: ((request: RecordedRequest) => Answer | undefined)[] = [];

  private readonly rules: Rule[] = [];
  private server: Server;
  private port = 0;

  private constructor(options: FakeApiOptions) {
    this.now = options.now ?? (() => new Date());
    this.pageSize = options.pageSize ?? 500;
    this.edgeStatus = options.edgeStatus ?? 403;
    this.server = this.makeServer();
  }

  /** Starts a fake on a free port of 127.0.0.1. */
  static async start(options: FakeApiOptions = {}): Promise<FakeApi> {
    const fake = new FakeApi(options);
    installOwnerRoutes(fake);
    installPublishRoutes(fake);
    installTopicRoutes(fake);
    await fake.listen(0);
    if (options.uploads === true) {
      await fake.uploads.start();
    }
    return fake;
  }

  /** The origin of the fake, such as `http://127.0.0.1:41233`. */
  get url(): string {
    return `http://127.0.0.1:${String(this.port)}`;
  }

  /** The cookies that a signed-in client sends: the first set. */
  get cookies(): Record<string, string> {
    return { ...this.cookieSets[0] };
  }

  /**
   * Makes a fault: the requests whose path is `match` (the whole path, or a pattern) get
   * `reaction`, after `skip` of them were answered as usual, for `times` requests.
   */
  fail(
    match: string | RegExp,
    reaction: Reaction,
    { skip = 0, times = Infinity }: { skip?: number; times?: number } = {},
  ): void {
    this.rules.push({ match, reaction, skip, times });
  }

  /** Removes every fault. */
  heal(): void {
    this.rules.length = 0;
  }

  /** Stops answering. The port is free again, so a connection is refused. */
  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => {
      this.server.close(() => {
        resolve();
      });
    });
  }

  /** Stops the site and the upload form. */
  async close(): Promise<void> {
    await this.stop();
    await this.uploads.stop();
  }

  /** Starts answering again on the same port, after `stop`. */
  async restart(): Promise<void> {
    this.server = this.makeServer();
    await this.listen(this.port);
  }

  /** The requests that were sent to a path. */
  requestsTo(path: string): RecordedRequest[] {
    return this.requests.filter((request) => request.path === path);
  }

  private makeServer(): Server {
    return createServer((req, res) => {
      // No socket is kept for a next request: the kernel gives a port that a test has freed to
      // another test of the same process, and fetch would send its request on the old socket.
      res.setHeader("connection", "close");
      void this.handle(req, res);
    });
  }

  private async listen(port: number): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.server.once("error", reject);
      this.server.listen(port, "127.0.0.1", () => {
        resolve();
      });
    });
    this.port = (this.server.address() as AddressInfo).port;
  }

  private async handle(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(chunk as Buffer);
    }
    const url = new URL(req.url ?? "/", this.url);
    const request: RecordedRequest = {
      method: req.method ?? "GET",
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      headers: req.headers,
      body: Buffer.concat(chunks).toString("utf8"),
    };
    this.requests.push(request);

    const reaction = this.faultFor(request);
    if (reaction !== undefined) {
      act(reaction, req, res);
      return;
    }
    const answer = this.answer(request);
    if (answer === "edge") {
      res.writeHead(this.edgeStatus, { "content-type": "text/html" });
      res.end(LOGIN_PAGE);
      return;
    }
    send(res, answer);
  }

  private faultFor(request: RecordedRequest): Reaction | undefined {
    for (const rule of this.rules) {
      const hit =
        typeof rule.match === "string"
          ? rule.match === request.path
          : rule.match.test(request.path);
      if (!hit) {
        continue;
      }
      if (rule.skip > 0) {
        rule.skip -= 1;
        return undefined;
      }
      if (rule.times > 0) {
        rule.times -= 1;
        return rule.reaction;
      }
    }
    return undefined;
  }

  private signedIn(headers: IncomingHttpHeaders): boolean {
    const sent = new Map(
      (headers.cookie ?? "").split("; ").map((pair) => {
        const at = pair.indexOf("=");
        return [pair.slice(0, at), pair.slice(at + 1)] as const;
      }),
    );
    return this.cookieSets.some((set) =>
      REQUIRED_COOKIES.every((name) => sent.get(name) === set[name]),
    );
  }

  private answer(request: RecordedRequest): Answer | "edge" {
    if (request.path === "/api/login") {
      return this.login(request);
    }
    if (!this.signedIn(request.headers)) {
      return "edge";
    }
    const isPost = request.method === "POST";
    if (isPost && request.headers["x-amz-content-sha256"] === undefined) {
      // The Lambda URL refuses a POST with no body hash, and the edge shows the login page.
      return "edge";
    }
    if (
      request.path.startsWith("/api/owner/") &&
      request.headers[OWNER_TOKEN_HEADER] !== this.token
    ) {
      return say(401, "the owner token is missing or wrong");
    }
    if (isPost) {
      const refusal = postRefusal(request, this.url);
      if (refusal !== undefined) {
        return refusal;
      }
    }
    for (const route of this.routes) {
      const answer = route(request);
      if (answer !== undefined) {
        return this.renewCookies && answer.status === 200
          ? { ...answer, headers: this.renewal() }
          : answer;
      }
    }
    return say(404, "no such address");
  }

  private renewal(): Record<string, string[]> {
    const next = cookieSet(randomBytes(4).toString("hex"));
    this.cookieSets.push(next);
    return { "set-cookie": setCookies(next) };
  }

  private login(request: RecordedRequest): Answer {
    if (request.method !== "POST") {
      return say(405, "this address takes POST only");
    }
    const refusal = postRefusal(request, this.url);
    if (refusal !== undefined) {
      return refusal;
    }
    const passcode = (JSON.parse(request.body) as { passcode?: unknown })
      .passcode;
    if (typeof passcode !== "string") {
      return say(400, 'send {"passcode": "<text>"}');
    }
    if (this.wrongPasscodes >= 5) {
      return say(429, "too many wrong tries; try again later");
    }
    if (passcode !== this.passcode) {
      this.wrongPasscodes += 1;
      return say(401, "wrong passcode");
    }
    return {
      status: 200,
      body: { ok: true },
      headers: { "set-cookie": setCookies(this.cookies) },
    };
  }
}
