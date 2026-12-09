import { topicSchema, type Topic } from "@joes-learning-app/schema";

/**
 * A topic for the tests, checked against the schema: by default `java-patterns`, version 1,
 * a phone topic of two phases that list the quiz `java-observer-1` and the deck
 * `java-observer-deck` of `items.ts`.
 */
export function sampleTopic(over: Partial<Topic> = {}): Topic {
  return topicSchema.parse({
    id: "java-patterns",
    version: 1,
    title: "Java design patterns",
    summary: "The patterns that show up in most Java code, one at a time.",
    screen: "phone",
    phases: [
      { title: "The quiz", items: ["java-observer-1"] },
      { title: "The slides", items: ["java-observer-deck"] },
    ],
    ...over,
  });
}
