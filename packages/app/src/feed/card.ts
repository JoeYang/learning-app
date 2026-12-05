import type { Manifest } from "@joes-learning-app/schema";
import type { QuestionRef } from "./types";

/** One card of today's feed: an item, why it is there, and what its session will hold. */
export interface Card {
  readonly manifest: Manifest;
  /** Its place in the feed, from 1, with no gaps. */
  readonly position: number;
  /** Claude's reason, or null for a card the app picked. */
  readonly why: string | null;
  readonly source: "claude" | "app";
  readonly warmups: readonly QuestionRef[];
  readonly warmupCount: number;
  readonly checkCount: number;
  /** The item's minutes, plus 2 for a warm-up and 2 for a check. */
  readonly minutes: number;
}
