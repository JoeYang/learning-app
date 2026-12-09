import type { IncomingMessage, ServerResponse } from "node:http";
import { createRoutes } from "@joes-learning-app/api";
import { resetTopicInputSchema } from "@joes-learning-app/schema";
import { handleApi, send } from "./api-route";
import { itemFile } from "./item-file";
import { MemoryStore } from "./memory-store";
import { seedItems, tidy } from "./seed";
import { seedTopics } from "./topics";

export interface DevSiteOptions {
  /** The `content/` folder. */
  readonly contentDir: string;
  /** Takes one line of the terminal. */
  readonly log: (line: string) => void;
  /** Where events and the index are kept. Default: a new empty one. A test gives its own. */
  readonly store?: MemoryStore | undefined;
  /** The time that every item is published at, read once. Default: the clock. */
  readonly now?: (() => Date) | undefined;
}

/** What `createDevSite` makes: a middleware, and the seed it needs before the first request. */
export interface DevSite {
  readonly store: MemoryStore;
  /**
   * Reads the items of `content/` and the topics of `content/topics/` into the store. A fault is
   * written to `log` and leaves what it had not read yet as it was.
   */
  seed(): Promise<void>;
  /**
   * Answers `/api` and `/api/...` with the study routes, and `/items/...` with the entry files
   * of the seeded items, and leaves every other address to `next`.
   */
  readonly middleware: (
    req: IncomingMessage,
    res: ServerResponse,
    next: (error?: unknown) => void,
  ) => void;
}

const describe = (error: unknown): string =>
  tidy(error instanceof Error ? error.message : String(error));

/** The path of a request: its address with no query. */
function pathOf(url: string): string {
  const split = url.indexOf("?");
  return split < 0 ? url : url.slice(0, split);
}

/**
 * The part of the site that the dev server stands in for: what CloudFront sends to the Lambda
 * (`/api/*`) and to S3 (`/items/*`). The API is `createRoutes` over a `MemoryStore`, seeded from
 * `content/` and `content/topics/`; the files are `content/<id>/<entry>`. `GET /api/items` and
 * `GET /api/topics` read them again, so that a new or changed item or topic shows after a reload,
 * and so does `POST /api/topics/reset`, once the gate's rules and its body have passed.
 */
export function createDevSite(options: DevSiteOptions): DevSite {
  const { contentDir, log } = options;
  const store = options.store ?? new MemoryStore();
  const publishedAt = (options.now ?? (() => new Date()))().toISOString();
  const fault = (message: string, error: unknown): void => {
    log(`${message}: ${describe(error)}`);
  };
  const routes = createRoutes({ store, log: fault });

  async function seed(): Promise<void> {
    try {
      const items = await seedItems({ contentDir, publishedAt, log });
      store.setItems(items);
      store.setTopics(
        await seedTopics({
          contentDir,
          publishedAt,
          items: new Set(items.map((i) => i.manifest.id)),
          log,
        }),
      );
    } catch (error) {
      fault("the items and topics of content/ could not be read", error);
    }
  }

  async function api(req: IncomingMessage, res: ServerResponse, path: string) {
    // The files are read again for each request that shows them, so that a change shows after
    // a reload.
    if (
      req.method === "GET" &&
      (path === "/api/items" || path === "/api/topics")
    ) {
      await seed();
    }
    // A browser names the site's own address in Origin. Vite has checked Host before this runs.
    const host =
      req.headers.host ?? `127.0.0.1:${String(req.socket.localPort)}`;
    await handleApi(req, res, {
      routes,
      origin: `http://${host}`,
      log: fault,
      // A reset resets the topic as its file is now, but content/ is read only for a request
      // that the gate's rules let through, with a body that names a topic.
      prepare: async (request) => {
        if (
          request.path === "/api/topics/reset" &&
          resetTopicInputSchema.safeParse(request.body ?? {}).success
        ) {
          await seed();
        }
      },
    });
  }

  async function file(req: IncomingMessage, res: ServerResponse, path: string) {
    try {
      const answer = await itemFile(req.method ?? "", path, {
        contentDir,
        items: () => store.listItems(),
        log,
      });
      res.writeHead(answer.status, answer.headers);
      res.end(answer.body);
    } catch (error) {
      fault("the request failed", error);
      send(res, 500, {
        error: "something went wrong here; try again in a moment",
      });
    }
  }

  return {
    store,
    seed,
    middleware: (req, res, next) => {
      const path = pathOf(req.url ?? "");
      if (path === "/api" || path.startsWith("/api/")) {
        void api(req, res, path);
      } else if (path.startsWith("/items/")) {
        void file(req, res, path);
      } else {
        next();
      }
    },
  };
}
