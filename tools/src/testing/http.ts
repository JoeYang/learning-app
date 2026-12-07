import {
  createServer,
  request,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";

/** A server of a test, on a port that the system picks, on the loopback address only. */
export interface TestServer {
  readonly port: number;
  /** `http://127.0.0.1:<port>`, as a browser sends it in `Origin`. */
  readonly origin: string;
  close(): Promise<void>;
}

export async function startServer(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
): Promise<TestServer> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    port,
    origin: `http://127.0.0.1:${String(port)}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      }),
  };
}

/** One request to ask a server. */
export interface Asked {
  readonly method?: string;
  /** The path as it goes on the wire, with its escapes. */
  readonly path: string;
  readonly headers?: Readonly<Record<string, string>>;
  /** The body, in one piece. With `chunks` it is sent in pieces instead. */
  readonly body?: string | Buffer;
  /** The body, in pieces and with no Content-Length: the server cannot know its size beforehand. */
  readonly chunks?: readonly Buffer[];
}

/** An answer, whole. */
export interface Reply {
  readonly status: number;
  readonly headers: IncomingHttpHeaders;
  readonly body: Buffer;
  text(): string;
  json(): unknown;
}

/** Asks `port` on the loopback address, with a connection of its own. */
export function ask(port: number, asked: Asked): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: "127.0.0.1",
        port,
        method: asked.method ?? "GET",
        path: asked.path,
        headers: asked.headers,
        agent: false,
      },
      (res) => {
        const parts: Buffer[] = [];
        res.on("data", (part: Buffer) => parts.push(part));
        res.on("end", () => {
          const body = Buffer.concat(parts);
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body,
            text: () => body.toString("utf8"),
            json: () => JSON.parse(body.toString("utf8")) as unknown,
          });
        });
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    if (asked.chunks === undefined) {
      req.end(asked.body);
      return;
    }
    for (const chunk of asked.chunks) {
      req.write(chunk);
    }
    req.end();
  });
}
