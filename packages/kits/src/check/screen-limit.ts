import type { Screen } from "@joes-learning-app/schema";

/**
 * The most minutes that one item of a topic takes, by the screen of the topic. A phone topic is
 * short and punchy. A desktop topic is longer and academic. The limit is inclusive: an item of
 * exactly this many minutes is allowed.
 */
export const SCREEN_MINUTES: Record<Screen, number> = {
  phone: 10,
  desktop: 45,
};
