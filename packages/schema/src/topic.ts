import { z } from "zod";
import { LIMITS, boundedText, slugId } from "./common";

/** The screens a topic is written for: a short phone topic or a longer desktop one. */
export const SCREENS = ["phone", "desktop"] as const;

/** One phase of a topic: a title and the ids of its items, in the order to study them. */
export const phaseSchema = z.strictObject({
  title: boundedText(LIMITS.title),
  items: z.array(slugId).min(1).max(LIMITS.phaseItemsMax),
});

/** The phases in order. An item is in the topic once: a repeat is refused where it is repeated. */
const phaseList = z
  .array(phaseSchema)
  .min(1)
  .max(LIMITS.phasesMax)
  .check((ctx) => {
    const seen = new Set<string>();
    ctx.value.forEach((phase, p) => {
      phase.items.forEach((item, i) => {
        if (seen.has(item)) {
          ctx.issues.push({
            code: "custom",
            message: `the item ${item} is in the topic twice`,
            input: item,
            path: [p, "items", i],
          });
        }
        seen.add(item);
      });
    });
  });

/**
 * A topic: its own versioned record that puts items in order. Items do not change when a topic
 * does. `screen` says where the topic is shown first: `phone` or `desktop`.
 */
export const topicSchema = z.strictObject({
  id: slugId,
  version: z.int().min(1),
  title: boundedText(LIMITS.title),
  summary: boundedText(LIMITS.summary),
  screen: z.enum(SCREENS),
  phases: phaseList,
});

export type Screen = (typeof SCREENS)[number];
export type Phase = z.infer<typeof phaseSchema>;
export type Topic = z.infer<typeof topicSchema>;
