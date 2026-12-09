import {
  manifestSchema,
  type ProgressEntry,
  type Topic,
  type TopicsIndexEntry,
} from "@joes-learning-app/schema";
import { templateFiles } from "../../packages/kits/src/templates";
import { buildCatalog, type Catalog, type FixtureItem } from "./catalog";

/** The topics of the Library and topic page specs, over the items of `buildCatalog`. */

const PUBLISHED = "2026-12-04T08:00:00.000Z";

/** A quiz in no topic: `loose-quiz`, with the template's two questions. It shows under "Other". */
function looseQuiz(): FixtureItem {
  const files = templateFiles("quiz", "loose-quiz");
  const base: unknown = JSON.parse(String(files["manifest.json"]));
  return {
    manifest: manifestSchema.parse({
      ...(base as object),
      title: "A loose quiz",
    }),
    entry: null,
  };
}

const entry = (topic: Omit<Topic, "version">): TopicsIndexEntry => ({
  topic: { version: 1, ...topic },
  publishedAt: PUBLISHED,
});

/** The server counts one done of `item`. */
export const doneOnServer = (item: string): ProgressEntry => ({
  item,
  done: 1,
  lastDoneAt: "2026-12-05T10:00:00.000Z",
  resetAt: null,
});

/**
 * The items of `buildCatalog` and a loose quiz, in four topics, in this order on the server:
 *
 * - `voting`, phone, finished: The median voter (done on the server).
 * - `patterns`, phone, 1 of 2: phase "Strategy" has the quiz (done on the server), phase
 *   "Observer" the deck and `retired-deck`, which is not live.
 * - `sandbox`, desktop, 0 of 1: the hostile page.
 * - `gone`, phone: only `old-quiz`, which is not live, so nothing to study.
 *
 * `loose-quiz` is in no topic: it shows under "Other".
 */
export function topicCatalog(): Catalog {
  return {
    ...buildCatalog([looseQuiz()]),
    topics: {
      topics: [
        entry({
          id: "voting",
          title: "Voting",
          summary: "How a vote picks the middle.",
          screen: "phone",
          phases: [{ title: "Listen", items: ["median-voter"] }],
        }),
        entry({
          id: "patterns",
          title: "Design patterns",
          summary: "Strategy first, then Observer.",
          screen: "phone",
          phases: [
            { title: "Strategy", items: ["strategy-quiz"] },
            { title: "Observer", items: ["observer-deck", "retired-deck"] },
          ],
        }),
        entry({
          id: "sandbox",
          title: "The sandbox",
          summary: "An item that tries to break out.",
          screen: "desktop",
          phases: [{ title: "Attack", items: ["hostile-page"] }],
        }),
        entry({
          id: "gone",
          title: "Old quizzes",
          summary: "Quizzes that were retired.",
          screen: "phone",
          phases: [{ title: "Old", items: ["old-quiz"] }],
        }),
      ],
    },
    progress: {
      progress: [doneOnServer("median-voter"), doneOnServer("strategy-quiz")],
    },
  };
}

/**
 * `topicCatalog`, with the desktop topic `sandbox` in progress too: it lists the hostile page
 * and `loose-quiz`, which is done on the server (1 of 2). So Home lists "Design patterns"
 * (phone) and "The sandbox" (desktop), each folded on the other screen. No item is under Other.
 */
export function homeCatalog(): Catalog {
  const catalog = topicCatalog();
  const topics = (catalog.topics?.topics ?? []).map((entry) =>
    entry.topic.id === "sandbox"
      ? {
          ...entry,
          topic: {
            ...entry.topic,
            phases: [
              { title: "Attack", items: ["hostile-page", "loose-quiz"] },
            ],
          },
        }
      : entry,
  );
  const progress = catalog.progress?.progress ?? [];
  return {
    ...catalog,
    topics: { topics },
    progress: { progress: [...progress, doneOnServer("loose-quiz")] },
  };
}
