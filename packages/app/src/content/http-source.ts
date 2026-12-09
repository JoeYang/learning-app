import {
  ITEM_MAX_BYTES,
  feedSchema,
  itemsIndexSchema,
  progressIndexSchema,
  topicsIndexSchema,
  type Feed,
  type ItemsIndex,
  type ProgressIndex,
  type TopicsIndex,
} from "@joes-learning-app/schema";
import type { z } from "zod";
import { ContentError, type ContentSource, type EntryManifest } from "./source";

/** How long one request may take. A tunnel can stall a request; this ends it. */
export const FETCH_TIMEOUT_MS = 15_000;

export interface HttpSourceOptions {
  /** Replaces the time limit of a request. Tests use it. */
  timeoutMs?: number;
  /** Replaces the size limit of an entry. Tests use it. */
  maxBytes?: number;
}

const isAbort = (error: unknown) =>
  error instanceof DOMException &&
  (error.name === "AbortError" || error.name === "TimeoutError");

/** Words for a failure that happened before there was an answer, or while its body was read. */
function failure(error: unknown, what: string): ContentError {
  if (error instanceof ContentError) return error;
  if (isAbort(error)) {
    return new ContentError("timeout", `${what}: the server was too slow.`, {
      cause: error,
    });
  }
  if (error instanceof TypeError) {
    return new ContentError("offline", `${what}: there is no connection.`, {
      cause: error,
    });
  }
  return new ContentError("status", `${what}: the request failed.`, {
    cause: error,
  });
}

/**
 * The content source that reads from the site. `fetchFn` is a parameter so that a test can
 * give it a fake. Every request carries same-origin credentials (the login cookies) and ends
 * after `FETCH_TIMEOUT_MS`. Every failure is a `ContentError`.
 */
export function createHttpSource(
  fetchFn: typeof fetch,
  options: HttpSourceOptions = {},
): ContentSource {
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? ITEM_MAX_BYTES;

  /** Asks for `url` and answers its response when it is a success. */
  async function get(url: string, what: string): Promise<Response> {
    let response: Response;
    try {
      response = await fetchFn(url, {
        credentials: "same-origin",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw failure(error, what);
    }
    if (response.ok) return response;
    await response.body?.cancel().catch(() => undefined);
    if (response.status === 403) {
      throw new ContentError(
        "signed-out",
        `${what}: you are signed out. Sign in again.`,
        { status: 403 },
      );
    }
    if (response.status === 404) {
      throw new ContentError("not-found", `${what}: it is not there.`, {
        status: 404,
      });
    }
    throw new ContentError(
      "status",
      `${what}: the server answered ${String(response.status)}.`,
      { status: response.status },
    );
  }

  async function json<T>(
    url: string,
    what: string,
    schema: z.ZodType<T>,
  ): Promise<T> {
    const response = await get(url, what);
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      if (isAbort(error) || error instanceof TypeError) {
        throw failure(error, what);
      }
      throw new ContentError(
        "invalid",
        `${what}: the answer is not what the app expects (it is not JSON).`,
        { cause: error },
      );
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new ContentError(
        "invalid",
        `${what}: the answer is not what the app expects (${issue?.path.join(".") ?? ""}: ${issue?.message ?? "does not fit"}).`,
      );
    }
    return parsed.data;
  }

  const tooBig = (what: string) =>
    new ContentError(
      "too-big",
      `${what}: the file is over ${String(Math.round(maxBytes / (1024 * 1024)))} MB.`,
    );

  /** Reads the body as a Blob, and stops as soon as it is over the limit. */
  async function blobOf(response: Response, what: string): Promise<Blob> {
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) {
      await response.body?.cancel().catch(() => undefined);
      throw tooBig(what);
    }
    const type = response.headers.get("content-type") ?? "";
    if (response.body === null) {
      const blob = await response.blob();
      if (blob.size > maxBytes) throw tooBig(what);
      return blob;
    }
    const reader = response.body.getReader();
    const parts: Uint8Array<ArrayBuffer>[] = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          throw tooBig(what);
        }
        parts.push(value);
      }
    } catch (error) {
      throw failure(error, what);
    }
    return new Blob(parts, { type });
  }

  return {
    feed: (): Promise<Feed> => json("/api/feed", "The feed", feedSchema),
    items: (): Promise<ItemsIndex> =>
      json("/api/items", "The list of items", itemsIndexSchema),
    topics: (): Promise<TopicsIndex> =>
      json("/api/topics", "The list of topics", topicsIndexSchema),
    progress: (): Promise<ProgressIndex> =>
      json("/api/progress", "The progress", progressIndexSchema),
    async entry(manifest: EntryManifest): Promise<Blob> {
      const what = `The file of "${manifest.title}"`;
      const url = `/items/${encodeURIComponent(manifest.id)}/${String(manifest.version)}/${encodeURIComponent(manifest.entry)}`;
      return blobOf(await get(url, what), what);
    },
  };
}
