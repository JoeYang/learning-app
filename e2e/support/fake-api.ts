import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import {
  MAX_BATCH_EVENTS,
  REFUSED_ID_MAX,
  REFUSED_REASON_MAX,
  eventBatchSchema,
  studyEventInputSchema,
} from "@joes-learning-app/schema";
import type { Plugin } from "vite";

/**
 * A stand-in for the site, for the browser tests that run on the built app (port 5182). It is a
 * plugin of `vite preview`: it answers the API and the item files from a state kept for each
 * test run, and it serves the files of build A or build B, as the run says.
 *
 * A run is named by the cookie `e2e-run`. The control routes under `/__e2e/runs/<id>/` set the
 * state up (see `RunControl` in `offline-fixture.ts`):
 *
 * - `POST seed` replaces the items and the item files.
 * - `POST build` chooses the build whose files the run is served: `a` or `b`.
 * - `POST fail-posts` makes the next N posts to `/api/events` fail with a status.
 * - `POST network` with `{down: true}` drops every request of the run, as if there were no network.
 * - `POST break-assets` makes the files under `/assets/` of build B answer with a status.
 * - `GET events` lists the events the server received, with how many times each id arrived.
 * - `GET requests` lists the API and item requests, as `METHOD path`.
 */

export interface SeedItem {
  id: string;
  version: number;
  entry: string;
  contentType: string;
  /** The file, in base64. */
  body: string;
}

export interface Seed {
  index: unknown;
  items: SeedItem[];
  /** The live topics (`GET /api/topics`). None: every item is under Other. */
  topics?: unknown;
  /** The progress (`GET /api/progress`). None: nothing is done. */
  progress?: unknown;
}

export interface FakeApiOptions {
  /** The folders of the two builds. */
  readonly builds: { readonly a: string; readonly b: string };
}

interface Run {
  seed: Seed | null;
  build: "a" | "b";
  failPosts: { count: number; status: number };
  brokenAssets: number | null;
  down: boolean;
  received: Map<string, { count: number; json: string }>;
  requests: string[];
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json",
};

const COOKIE = "e2e-run";

function send(
  res: ServerResponse,
  status: number,
  body: string | Buffer,
  type = "text/plain; charset=utf-8",
): void {
  res.statusCode = status;
  res.setHeader("content-type", type);
  res.setHeader("cache-control", "no-cache");
  res.end(body);
}

const sendJson = (res: ServerResponse, status: number, body: unknown): void => {
  send(res, status, JSON.stringify(body), "application/json");
};

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      resolve(Buffer.concat(chunks));
    });
    req.on("error", reject);
  });
}

function runOf(req: IncomingMessage): string | null {
  const header = req.headers.cookie ?? "";
  for (const part of header.split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === COOKIE) return value.join("=");
  }
  return null;
}

/** The file of `folder` that the path names, or null when there is none or it leaves the folder. */
function fileIn(folder: string, path: string): string | null {
  const root = normalize(folder + sep);
  const wanted = normalize(join(folder, path === "/" ? "/index.html" : path));
  if (!wanted.startsWith(root)) return null;
  return existsSync(wanted) && statSync(wanted).isFile() ? wanted : null;
}

export function fakeApi(options: FakeApiOptions): Plugin {
  const runs = new Map<string, Run>();
  const runFor = (id: string): Run => {
    let run = runs.get(id);
    if (run === undefined) {
      run = {
        seed: null,
        build: "a",
        failPosts: { count: 0, status: 503 },
        brokenAssets: null,
        down: false,
        received: new Map(),
        requests: [],
      };
      runs.set(id, run);
    }
    return run;
  };

  async function control(
    req: IncomingMessage,
    res: ServerResponse,
    id: string,
    action: string,
  ): Promise<void> {
    const run = runFor(id);
    const body = (): Promise<unknown> =>
      readBody(req).then((b): unknown =>
        JSON.parse(b.toString("utf8") || "{}"),
      );
    if (req.method === "GET" && action === "events") {
      sendJson(res, 200, {
        events: [...run.received].map(([eventId, { count, json }]) => ({
          id: eventId,
          count,
          event: JSON.parse(json) as unknown,
        })),
      });
      return;
    }
    if (req.method === "GET" && action === "requests") {
      sendJson(res, 200, { requests: run.requests });
      return;
    }
    if (req.method !== "POST") {
      send(res, 405, "no");
      return;
    }
    const given = (await body()) as Record<string, unknown>;
    switch (action) {
      case "seed":
        run.seed = given as unknown as Seed;
        break;
      case "build":
        run.build = given.build === "b" ? "b" : "a";
        break;
      case "fail-posts":
        run.failPosts = {
          count: Number(given.count),
          status: Number(given.status),
        };
        break;
      case "network":
        run.down = given.down === true;
        break;
      case "break-assets":
        run.brokenAssets = given.status === null ? null : Number(given.status);
        break;
      default:
        send(res, 404, "no such control");
        return;
    }
    sendJson(res, 200, { ok: true });
  }

  function postEvents(run: Run, raw: Buffer, hash: string | undefined) {
    if (hash !== createHash("sha256").update(raw).digest("hex")) {
      return { status: 400, body: { error: "x-amz-content-sha256 is wrong" } };
    }
    let json: unknown;
    try {
      json = JSON.parse(raw.toString("utf8"));
    } catch {
      return { status: 400, body: { error: "the body is not JSON" } };
    }
    const batch = eventBatchSchema.safeParse(json);
    if (!batch.success) {
      return {
        status: 400,
        body: {
          error: `send {"events": [1 to ${String(MAX_BATCH_EVENTS)} events]}`,
        },
      };
    }
    const stored: string[] = [];
    const refused: { index: number; id: string | null; reason: string }[] = [];
    batch.data.events.forEach((candidate, index) => {
      const event = studyEventInputSchema.safeParse(candidate);
      const rawId = (candidate as { id?: unknown } | null)?.id;
      const id =
        typeof rawId === "string" && rawId.length <= REFUSED_ID_MAX
          ? rawId
          : null;
      if (!event.success) {
        const issue = event.error.issues[0];
        refused.push({
          index,
          id,
          reason:
            `${issue?.path.join(".") ?? ""}: ${issue?.message ?? "not valid"}`.slice(
              0,
              REFUSED_REASON_MAX,
            ),
        });
        return;
      }
      const text = JSON.stringify(event.data);
      const seen = run.received.get(event.data.id);
      if (seen !== undefined && seen.json !== text) {
        refused.push({
          index,
          id: event.data.id,
          reason: "id: another event has already been stored with this id",
        });
        return;
      }
      run.received.set(event.data.id, {
        count: (seen?.count ?? 0) + 1,
        json: text,
      });
      stored.push(event.data.id);
    });
    return { status: 200, body: { stored, refused } };
  }

  async function api(
    req: IncomingMessage,
    res: ServerResponse,
    run: Run,
    path: string,
  ): Promise<void> {
    run.requests.push(`${req.method ?? "GET"} ${path}`);
    if (path === "/api/events") {
      if (req.method !== "POST") {
        send(res, 405, "this address takes POST only");
        return;
      }
      const raw = await readBody(req);
      if (run.failPosts.count > 0) {
        run.failPosts.count -= 1;
        send(res, run.failPosts.status, "the server could not take it");
        return;
      }
      const answer = postEvents(
        run,
        raw,
        req.headers["x-amz-content-sha256"] as string | undefined,
      );
      sendJson(res, answer.status, answer.body);
      return;
    }
    if (run.seed === null) {
      send(res, 503, "the run has no seed");
      return;
    }
    if (path === "/api/items") {
      sendJson(res, 200, run.seed.index);
      return;
    }
    // A seed with no topics and no progress puts every item under Other.
    if (path === "/api/topics") {
      sendJson(res, 200, run.seed.topics ?? { topics: [] });
      return;
    }
    if (path === "/api/progress") {
      sendJson(res, 200, run.seed.progress ?? { progress: [] });
      return;
    }
    const [, , id, version, entry] = path.split("/");
    const item = run.seed.items.find(
      (i) =>
        i.id === id &&
        String(i.version) === version &&
        i.entry === decodeURIComponent(entry ?? ""),
    );
    if (item === undefined) {
      send(res, 404, "not found");
      return;
    }
    send(res, 200, Buffer.from(item.body, "base64"), item.contentType);
  }

  return {
    name: "e2e-fake-api",
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = new URL(req.url ?? "/", "http://x").pathname;
        const control_ = /^\/__e2e\/runs\/([^/]+)\/([^/]+)$/.exec(path);
        const handle = async (): Promise<void> => {
          if (control_?.[1] !== undefined && control_[2] !== undefined) {
            await control(req, res, control_[1], control_[2]);
            return;
          }
          const id = runOf(req);
          const run = id === null ? null : runFor(id);
          if (run?.down === true) {
            // No answer at all, as when the network is gone.
            req.socket.destroy();
            return;
          }
          if (path.startsWith("/api/") || path.startsWith("/items/")) {
            if (run === null) {
              send(res, 403, "no run");
              return;
            }
            await api(req, res, run, path);
            return;
          }
          if (run?.build !== "b") {
            next();
            return;
          }
          if (run.brokenAssets !== null && path.startsWith("/assets/")) {
            send(res, run.brokenAssets, "broken");
            return;
          }
          const file = fileIn(options.builds.b, path);
          if (file === null) {
            send(res, 404, "not found");
            return;
          }
          send(
            res,
            200,
            readFileSync(file),
            TYPES[extname(file)] ?? "application/octet-stream",
          );
        };
        handle().catch((error: unknown) => {
          send(res, 500, String(error));
        });
      });
    },
  };
}
