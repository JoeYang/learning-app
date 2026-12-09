import { describe, expect, it } from "vitest";
import * as schema from "./index";

describe("@joes-learning-app/schema", () => {
  it("exports every validator, each with safeParse", () => {
    const validators = [
      "slugId",
      "uuid",
      "utcTimestamp",
      "questionSchema",
      "manifestSchema",
      "phaseSchema",
      "topicSchema",
      "progressMessageSchema",
      "answerMessageSchema",
      "doneMessageSchema",
      "bridgeMessageSchema",
      "startMessageSchema",
      "hostMessageSchema",
      "studyEventInputSchema",
      "studyEventSchema",
      "feedEntrySchema",
      "feedSchema",
      "eventBatchSchema",
      "refusedEventSchema",
      "eventBatchAnswerSchema",
      "itemsIndexEntrySchema",
      "itemsIndexSchema",
      "topicsIndexEntrySchema",
      "topicsIndexSchema",
      "progressEntrySchema",
      "progressIndexSchema",
      "resetTopicInputSchema",
      "resetTopicAnswerSchema",
      "resultsCursorSchema",
      "resultsQuerySchema",
      "resultsPageSchema",
      "setFeedInputSchema",
      "setFeedAnswerSchema",
      "ownerItemSchema",
      "ownerItemsQuerySchema",
      "ownerItemsSchema",
      "publishInputSchema",
      "publishAnswerSchema",
      "publishTopicInputSchema",
      "publishTopicAnswerSchema",
      "confirmInputSchema",
      "confirmAnswerSchema",
      "retireInputSchema",
      "retireAnswerSchema",
      "speechInputSchema",
      "speechAnswerSchema",
    ] as const;
    for (const name of validators) {
      expect(typeof schema[name].safeParse).toBe("function");
    }
  });

  it("exports the constants", () => {
    expect(schema.LIMITS.slug).toBe(64);
    expect(schema.ITEM_MAX_BYTES).toBe(25 * 1024 * 1024);
    expect(schema.MANIFEST_MAX_BYTES).toBe(256 * 1024);
    expect(schema.TOPIC_MAX_BYTES).toBe(256 * 1024);
    expect(schema.ITEM_KINDS).toEqual(["deck", "quiz", "listen", "html"]);
    expect(schema.SCREENS).toEqual(["phone", "desktop"]);
    expect(schema.BRIDGE_VERSION).toBe(1);
    expect(schema.KNOWN_BRIDGE_VERSIONS).toContain(schema.BRIDGE_VERSION);
    expect(schema.THEMES).toEqual(["day", "night"]);
    expect(schema.ANSWER_STEPS).toEqual(["warmup", "main", "check"]);
    expect(schema.RATINGS).toEqual(["too-easy", "about-right", "too-hard"]);
    expect(schema.MAX_BATCH_EVENTS).toBe(100);
    expect(schema.REFUSED_ID_MAX).toBe(64);
    expect(schema.REFUSED_REASON_MAX).toBe(200);
    expect(schema.RESET_ITEMS_MAX).toBe(33);
    expect(schema.OWNER_TOKEN_HEADER).toBe("x-owner-token");
    expect(schema.RESULTS_PAGE_MAX).toBe(500);
    expect(schema.SPEECH_MAX_CHARS).toBe(3000);
    expect(schema.SPEECH_VOICES[0]).toBe("Olivia");
  });
});
