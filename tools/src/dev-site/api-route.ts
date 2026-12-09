import type { IncomingMessage, ServerResponse } from "node:http";
import {
  maxBody,
  readRequest,
  type Request,
  type Routes,
} from "@joes-learning-app/api";

export interface ApiDeps {
  /** The study routes: `createRoutes` over the dev site's store. */
  readonly routes: Routes;
  /** The site's origin as a browser sends it in `Origin`. A POST that names another one is refused. */
  readonly origin: string;
  /** Where a fault is written. It is never sent to the caller. */
  readonly log: (message: string, error: unknown) => void;
  /**
   * Runs once the request has passed the gate's rules, before the routes answer it: what the
   * site reads from disk for this request is read here, and not for a request that is refused.
   */
  readonly prepare?: ((request: Request) => Promise<void>) | undefined;
}

/**
 * Every answer is JSON that is not cached and not sniffed, as the gate sends it (the API's
 * respond.ts). There is no CORS header.
 */
const headers = {
  "content-type": "application/json",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
} as const;

export function send(
  res: ServerResponse,
  status: number,
  body: unknown,
  more: Record<string, string> = {},
): void {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    ...headers,
    "content-length": String(Buffer.byteLength(text)),
    ...more,
  });
  res.end(text);
}

/** The body of a request in one piece, `"too-large"` once it is over `cap` bytes, or `"hung-up"`. */
function bodyOf(
  req: IncomingMessage,
  cap: number,
): Promise<Buffer | "too-large" | "hung-up"> {
  return new Promise((resolve) => {
    const parts: Buffer[] = [];
    let size = 0;
    let settled = false;
    const settle = (result: Buffer | "too-large" | "hung-up"): void => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };
    req.on("data", (part: Buffer) => {
      size += part.length;
      if (size > cap) {
        parts.length = 0;
        settle("too-large");
      } else if (!settled) {
        parts.push(part);
      }
    });
    req.on("end", () => {
      settle(Buffer.concat(parts));
    });
    req.on("error", () => {
      settle("hung-up");
    });
    req.on("close", () => {
      settle("hung-up");
    });
  });
}

async function answer(
  req: IncomingMessage,
  res: ServerResponse,
  { routes, origin, prepare }: ApiDeps,
): Promise<void> {
  const method = req.method ?? "";
  if (method !== "GET" && method !== "POST") {
    send(
      res,
      405,
      { error: "this address takes GET or POST only" },
      {
        allow: "GET, POST",
      },
    );
    return;
  }
  const url = req.url ?? "/";
  const split = url.indexOf("?");
  const path = split < 0 ? url : url.slice(0, split);
  const query = split < 0 ? "" : url.slice(split + 1);

  let body: Buffer | undefined;
  if (method === "POST") {
    const told = Number(req.headers["content-length"]);
    const read =
      Number.isFinite(told) && told > maxBody
        ? "too-large"
        : await bodyOf(req, maxBody);
    if (read === "hung-up") {
      return;
    }
    if (read === "too-large") {
      // The rest of the body is not read: the answer ends the connection.
      send(
        res,
        400,
        { error: "the request is too large" },
        {
          connection: "close",
        },
      );
      return;
    }
    body = read;
  }

  const read = readRequest(
    {
      rawPath: path,
      requestContext: { http: { method } },
      headers: req.headers,
      queryStringParameters: Object.fromEntries(new URLSearchParams(query)),
      ...(body === undefined
        ? {}
        : { body: body.toString("base64"), isBase64Encoded: true }),
    },
    origin,
  );
  if ("refusal" in read) {
    send(res, read.refusal.status, read.refusal.body);
    return;
  }
  await prepare?.(read.request);
  const reply = await routes(read.request);
  send(res, reply.status, reply.body);
}

/**
 * Answers one request to `/api/...` with the study routes, as the gate does on the site
 * (`respond` in packages/api): only GET and POST (anything else is a 405); a POST must be JSON
 * from the site's own origin, a JSON object of at most 64 KiB, and its hash must be right when
 * it names one, all by `readRequest`, the gate's own reader. The routes decide the rest. A
 * fault of a route is written to `log` and answered with the plain 500 of the gate, which
 * shows nothing of it. It never rejects.
 */
export async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  deps: ApiDeps,
): Promise<void> {
  try {
    await answer(req, res, deps);
  } catch (error) {
    deps.log("the request failed", error);
    if (res.headersSent) {
      res.destroy();
    } else {
      send(res, 500, {
        error: "something went wrong here; try again in a moment",
      });
    }
  }
}
