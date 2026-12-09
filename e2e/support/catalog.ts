import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  manifestSchema,
  type Feed,
  type ItemsIndex,
  type Manifest,
  type ProgressIndex,
  type TopicsIndex,
} from "@joes-learning-app/schema";
import { bridgeClientScript } from "../../packages/kits/src/bridge-client";
import { templateFiles } from "../../packages/kits/src/templates";

/** What the pages of the app get from the (mocked) site: three items, a feed and their files. */

export interface FixtureItem {
  manifest: Manifest;
  /** The entry file, or null for a quiz. */
  entry: { body: Buffer | string; contentType: string } | null;
}

export interface Catalog {
  items: FixtureItem[];
  index: ItemsIndex;
  feed: Feed;
  /** The live topics (`GET /api/topics`). None when left out. */
  topics?: TopicsIndex;
  /** The server's progress of each item (`GET /api/progress`). Nothing done when left out. */
  progress?: ProgressIndex;
}

/** The items are published one hour apart, in the order of the list, from this time. */
const FIRST_PUBLISHED = Date.parse("2026-12-04T09:00:00.000Z");
const HOUR = 3_600_000;

/** The time an item at this place of the list was published. */
export const publishedAt = (place: number): string =>
  new Date(FIRST_PUBLISHED + place * HOUR).toISOString();

const fileText = (body: string | Buffer | undefined): string => {
  if (body === undefined) throw new Error("a template file is missing");
  return body.toString();
};

/** The manifest of a template, as the schema parses it. */
function manifestOf(
  files: ReturnType<typeof templateFiles>,
  over: object,
): Manifest {
  const base: unknown = JSON.parse(fileText(files["manifest.json"]));
  return manifestSchema.parse({ ...(base as object), ...over });
}

const extra = (id: string, slide?: number) => ({
  id,
  prompt: `Question ${id}: which one is right?`,
  options: ["The right one", "A wrong one", "Another wrong one"],
  answer: 0,
  why: `Because ${id} says so.`,
  ...(slide === undefined ? {} : { slide }),
});

/** A quiz: `strategy-quiz`, questions q-1 and q-2. */
export function strategyQuiz(): FixtureItem {
  const files = templateFiles("quiz", "strategy-quiz");
  return {
    manifest: manifestOf(files, { title: "Strategy quiz" }),
    entry: null,
  };
}

/**
 * The deck: T-5's template, with the three manifest questions of the plan. Its slide 2 asks
 * `q-1`; `q-2` and `q-3` are for the check. `q-1` names slide 2 and `q-2` names slide 3.
 */
export function observerDeck(): FixtureItem {
  const files = templateFiles("deck", "observer-deck");
  const base = manifestOf(files, {});
  const first = base.questions?.[0];
  if (first === undefined) throw new Error("the deck template has no question");
  return {
    manifest: manifestOf(files, {
      title: "The Observer pattern",
      questions: [{ ...first, slide: 2 }, extra("q-2", 3), extra("q-3")],
    }),
    entry: {
      body: fileText(files["index.html"]),
      contentType: "text/html; charset=utf-8",
    },
  };
}

/** The listen: T-5's silent MP3, with one question for the check. */
export function medianVoter(): FixtureItem {
  const files = templateFiles("listen", "median-voter");
  const audio = files["audio.mp3"];
  if (audio === undefined || typeof audio === "string") {
    throw new Error("the listen template has no audio");
  }
  return {
    manifest: manifestOf(files, {
      title: "The median voter",
      questions: [extra("m-1")],
    }),
    entry: { body: audio, contentType: "audio/mpeg" },
  };
}

/**
 * An item that attacks the app (`e2e/fixtures/hostile.html`): it tries to read what it must not,
 * and a frame inside it posts a forged answer and done. It is an html item with one question.
 */
export function hostileItem(): FixtureItem {
  const page = readFileSync(
    fileURLToPath(new URL("../fixtures/hostile.html", import.meta.url)),
    "utf8",
  );
  return {
    manifest: manifestSchema.parse({
      id: "hostile-page",
      version: 1,
      title: "A hostile item",
      track: "Tests",
      kind: "html",
      entry: "hostile.html",
      minutes: 1,
      questions: [extra("q-1")],
    }),
    entry: {
      body: page.replace("<!-- the bridge script -->", bridgeClientScript()),
      contentType: "text/html; charset=utf-8",
    },
  };
}

/** What a test can change in the catalog: the feed. The default is the version 1 feed below. */
export interface CatalogOptions {
  feed?: Feed;
}

/**
 * The feed. The entry of the deck still lists warm-up questions, as the real feed does until it
 * is removed: a session ignores them.
 */
export function buildCatalog(
  extraItems: FixtureItem[] = [],
  options: CatalogOptions = {},
): Catalog {
  const items = [
    strategyQuiz(),
    observerDeck(),
    medianVoter(),
    hostileItem(),
    ...extraItems,
  ];
  const entries: Feed["entries"] = [
    {
      item: "observer-deck",
      rank: 1,
      why: "Builds on Strategy.",
      warmup: [
        { item: "strategy-quiz", q: "q-1" },
        { item: "strategy-quiz", q: "q-2" },
      ],
    },
    { item: "median-voter", rank: 2, why: "New.", warmup: [] },
    { item: "strategy-quiz", rank: 3, why: "A drill.", warmup: [] },
    { item: "hostile-page", rank: 4, why: "The sandbox test.", warmup: [] },
  ];
  return {
    items,
    index: {
      items: items.map((i, place) => ({
        manifest: i.manifest,
        publishedAt: publishedAt(place),
      })),
    },
    feed: options.feed ?? { version: 1, entries, lastFetchedAt: null },
  };
}

/** A quiz of the template, with its own id, title and track. Its two questions are q-1 and q-2. */
function trackQuiz(id: string, title: string, track: string): FixtureItem {
  return {
    manifest: manifestOf(templateFiles("quiz", id), { title, track }),
    entry: null,
  };
}

/**
 * Three quizzes for the fallback rules: `a-1` (Track A, published first), `b-1` (Track B,
 * second) and `a-2` (Track A, third), each with the template's two questions. The feed is
 * version 0 with no entries. With `claudeFeed` it is a version 1 feed whose one entry is `a-1`.
 */
export function fallbackCatalog(
  options: { claudeFeed?: boolean } = {},
): Catalog {
  const items = [
    trackQuiz("a-1", "Track A part 1", "Track A"),
    trackQuiz("b-1", "Track B part 1", "Track B"),
    trackQuiz("a-2", "Track A part 2", "Track A"),
  ];
  const feed: Feed = options.claudeFeed
    ? {
        version: 1,
        entries: [{ item: "a-1", rank: 1, why: "Start with A.", warmup: [] }],
        lastFetchedAt: null,
      }
    : { version: 0, entries: [], lastFetchedAt: null };
  return {
    items,
    index: {
      items: items.map((i, place) => ({
        manifest: i.manifest,
        publishedAt: publishedAt(place),
      })),
    },
    feed,
  };
}
