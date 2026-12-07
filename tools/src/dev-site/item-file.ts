import { join } from "node:path";
import { StudyError, readRegularFile } from "@joes-learning-app/mcp";
import { contentTypeOf } from "@joes-learning-app/api";
import {
  ITEM_MAX_BYTES,
  type ItemsIndexEntry,
} from "@joes-learning-app/schema";
import { itemFolder } from "./folder";

export interface ItemFileDeps {
  /** The `content/` folder. */
  readonly contentDir: string;
  /** The items that the seed gave: only these are served, and only the file that each one names. */
  readonly items: () => Promise<readonly ItemsIndexEntry[]>;
  /** Takes one line of the terminal for a file that is there but cannot be served. */
  readonly log: (line: string) => void;
}

/** What to send back for one request to `/items/...`. */
export interface FileAnswer {
  readonly status: 200 | 404 | 405 | 500;
  readonly headers: Readonly<Record<string, string>>;
  /** Empty for a HEAD and for an error that has no body. */
  readonly body: Buffer;
}

/** The headers of every answer: nothing is cached, and nothing is sniffed into another type. */
const always = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
} as const;

function problem(
  status: 404 | 405 | 500,
  error: string,
  headers: Record<string, string> = {},
): FileAnswer {
  const body = Buffer.from(JSON.stringify({ error }));
  return {
    status,
    headers: {
      ...always,
      "content-type": "application/json",
      "content-length": String(body.length),
      ...headers,
    },
    body,
  };
}

const notFound = (): FileAnswer => problem(404, "no such file");

/**
 * The three names of `/items/<id>/<version>/<entry>`, decoded, or undefined for anything else:
 * another number of segments, an empty one, or an escape that is not valid.
 */
function namesOf(path: string): [string, string, string] | undefined {
  const [first, items, ...names] = path.split("/");
  if (first !== "" || items !== "items" || names.length !== 3) {
    return undefined;
  }
  try {
    const [id, version, file] = names.map(decodeURIComponent);
    return id === undefined || version === undefined || file === undefined
      ? undefined
      : [id, version, file];
  } catch {
    return undefined;
  }
}

/**
 * The answer to `GET` or `HEAD /items/<id>/<version>/<entry>`, as CloudFront and S3 give it on
 * the site, from `content/<id>/<entry>`. `path` is the path as it came, with its escapes.
 *
 * Only a file that a seeded manifest names is served: the id, the version and the entry must
 * all be the manifest's own, so that `..`, an escaped slash and any other name have nothing to
 * match, and the folder is `content/<id>` and nothing else. Anything else is a 404, and so is
 * a file or a folder that is gone. The folder is resolved as publishing resolves it, and the
 * file is read with `readRegularFile`: a link is never followed and a named pipe is never
 * waited for. A file that is there and cannot be served (a link, a pipe, a folder, over 25
 * MiB) is a 500 that says why, and it is written to `log`. The page is sent with
 * `Content-Security-Policy: sandbox allow-scripts`, as the site sends it.
 */
export async function itemFile(
  method: string,
  path: string,
  deps: ItemFileDeps,
): Promise<FileAnswer> {
  if (method !== "GET" && method !== "HEAD") {
    return problem(405, "this address takes GET or HEAD only", {
      allow: "GET, HEAD",
    });
  }
  const names = namesOf(path);
  if (names === undefined) {
    return notFound();
  }
  const [id, version, file] = names;
  const manifest = (await deps.items()).find(
    (item) => item.manifest.id === id,
  )?.manifest;
  if (
    manifest === undefined ||
    !("entry" in manifest) ||
    manifest.entry !== file ||
    String(manifest.version) !== version
  ) {
    return notFound();
  }
  try {
    const folder = await itemFolder(deps.contentDir, id);
    const { bytes } = await readRegularFile({
      file: join(folder, file),
      what: `the entry file ${file}`,
      maxBytes: ITEM_MAX_BYTES,
      limit: "25 MiB",
    });
    return {
      status: 200,
      headers: {
        ...always,
        "content-type": contentTypeOf(file) ?? "application/octet-stream",
        "content-length": String(bytes.length),
        "content-security-policy": "sandbox allow-scripts",
      },
      body: method === "HEAD" ? Buffer.alloc(0) : bytes,
    };
  } catch (error) {
    if (!(error instanceof StudyError)) {
      throw error;
    }
    if (error.kind === "not-found") {
      return notFound();
    }
    deps.log(
      `could not serve ${JSON.stringify(`${id}/${file}`)}: ${error.message}`,
    );
    return problem(500, error.message);
  }
}
