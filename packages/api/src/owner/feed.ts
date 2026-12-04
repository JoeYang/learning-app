import {
  setFeedInputSchema,
  type Feed,
  type FeedEntry,
  type Manifest,
  type SetFeedAnswer,
} from "@joes-learning-app/schema";
import { reasonOf } from "../events";
import { say } from "../respond";
import type { Answer, Request } from "../types";
import { orUnavailable } from "../unavailable";
import type { OwnerDeps } from "./deps";

/** The most problems a 400 lists. The rest are counted. */
const mostProblems = 20;

/**
 * GET /api/owner/feed: the feed as the phone gets it, with its version (0 and no
 * entries before one is set) and `lastFetchedAt`, when a phone last fetched it (null if
 * none has). It records no fetch: only the phone's own request does. A fault of the
 * store is a 503.
 */
export function getOwnerFeed({ store, log }: OwnerDeps): Promise<Answer> {
  return orUnavailable(async () => {
    const { version, entries, lastFetchedAt } = await store.readFeed();
    const body: Feed = { version, entries: [...entries], lastFetchedAt };
    return { status: 200, body };
  }, log);
}

/**
 * What is wrong with the entries of a feed, each problem as "where: what". The items
 * and the questions are those of the live manifests: an entry's item and each warm-up's
 * item must be live, and each warm-up's `q` must be a question of that item. Only an id
 * that passed the schema is repeated.
 */
function problemsWith(
  entries: readonly FeedEntry[],
  live: ReadonlyMap<string, Manifest>,
): string[] {
  const problems: string[] = [];
  for (const [at, entry] of entries.entries()) {
    if (!live.has(entry.item)) {
      problems.push(`entries.${String(at)}.item: no live item "${entry.item}"`);
    }
    for (const [place, { item, q }] of entry.warmup.entries()) {
      const where = `entries.${String(at)}.warmup.${String(place)}`;
      const manifest = live.get(item);
      if (manifest === undefined) {
        problems.push(`${where}.item: no live item "${item}"`);
      } else if (!(manifest.questions ?? []).some((one) => one.id === q)) {
        problems.push(`${where}.q: "${q}" is not a question of "${item}"`);
      }
    }
  }
  return problems;
}

/**
 * POST /api/owner/feed {version, entries}: replaces the feed. `version` is the one that
 * Claude read last; the feed is stored at the next version only if that is still the
 * stored one, so that two writers cannot overwrite each other, and an older version is a
 * 409 that says the current one. The entries have the rules of the feed (ranks and items
 * unique, no warm-up from its own item). Each entry's item and each warm-up's item must be
 * live, and each warm-up's question must be a question of its item; the 400 names every
 * one that is not. A fault of the store is a 503 and nothing is written.
 */
export function setOwnerFeed(
  request: Request,
  { store, now, log }: OwnerDeps,
): Promise<Answer> {
  return orUnavailable(async () => {
    const input = setFeedInputSchema.safeParse(request.body ?? {});
    if (!input.success) {
      return say(
        400,
        `send {"version": <the version you read>, "entries": [...]}; ${reasonOf(input.error)}`,
      );
    }
    const { version, entries } = input.data;
    const live = new Map(
      (await store.listAllItems())
        .filter((item) => item.retiredAt === null)
        .map((item) => [item.manifest.id, item.manifest]),
    );
    const problems = problemsWith(entries, live);
    if (problems.length > 0) {
      const count = problems.length;
      const shown =
        count > mostProblems
          ? [
              ...problems.slice(0, mostProblems),
              `and ${String(count - mostProblems)} more`,
            ]
          : problems;
      return {
        status: 400,
        body: {
          error: `the feed has ${String(count)} ${count === 1 ? "problem" : "problems"}; the first is ${problems[0] ?? ""}`,
          problems: shown,
        },
      };
    }
    const result = await store.setFeed(version, entries, now().toISOString());
    if (result.result === "conflict") {
      return {
        status: 409,
        body: {
          error: `the feed is at version ${String(result.version)}, not ${String(version)}; read the feed again and set it again`,
          version: result.version,
        },
      };
    }
    const body: SetFeedAnswer = { version: result.version };
    return { status: 200, body };
  }, log);
}
