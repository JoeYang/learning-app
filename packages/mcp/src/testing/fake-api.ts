import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import {
  LOGIN_PAGE,
  REQUIRED_COOKIES,
  act,
  cookieSet,
  say,
  send,
  type Answer,
  type Reaction,
  type RecordedRequest,
} from "./fake-http";

/*
 * A stand-in for the site, for the tests of this package: CloudFront in front of the Lambda,
 * on 127.0.0.1 and in memory. It answers like them: with no cookies, every address gets the
 * login page (a 403, as the real edge does, or a 200 when `edgeStatus` says so). What each
 * route does is added in `routes`, and a fault is set with `fail`.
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
}

/** The fake site: its address, its secrets, the requests it was sent and the switches to break it. */
export class FakeApi {
  /** Every request, in the order it came, also those that were refused. */
  readonly requests: RecordedRequest[] = [];
  /** The sets of cookies that let a request in. */
  readonly cookieSets: Record<string, string>[] = [cookieSet("one")];
  readonly now: () => Date;
  readonly pageSize: number;
  readonly edgeStatus: 200 | 403;
  /** The owner routes, added by `fake-owner.ts` and `fake-publish.ts`: the first that answers wins. */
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
    await fake.listen(0);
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
    if (!this.signedIn(request.headers)) {
      return "edge";
    }
    for (const route of this.routes) {
      const answer = route(request);
      if (answer !== undefined) {
        return answer;
      }
    }
    return say(404, "no such address");
  }
}
