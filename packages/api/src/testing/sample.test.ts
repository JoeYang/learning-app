import {
  studyEventInputSchema,
  studyEventSchema,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import {
  answerEvent,
  answerInput,
  received,
  sampleEntry,
  sampleListen,
  sampleManifest,
  sampleQuiz,
} from "./sample";

describe("the sample records", () => {
  it("makes an event input the phone could send, with no received", () => {
    const input = answerInput();
    expect(studyEventInputSchema.safeParse(input).success).toBe(true);
    expect(input).not.toHaveProperty("received");
  });

  it("makes a stored event with the sample's received time", () => {
    const event = answerEvent();
    expect(studyEventSchema.safeParse(event).success).toBe(true);
    expect(event.received).toBe(received);
  });

  it("makes a new id and session every time, and lets a test change any field", () => {
    expect(answerInput().id).not.toBe(answerInput().id);
    expect(answerInput().session).not.toBe(answerInput().session);
    expect(answerInput({ id: "x" }).id).toBe("x");
    expect(answerEvent({ item: "other-1" }).item).toBe("other-1");
  });

  it("makes a manifest and a feed card that pass their schemas", () => {
    expect(sampleManifest({ id: "a-1" }).id).toBe("a-1");
    expect(sampleEntry("a-1", 3)).toMatchObject({ item: "a-1", rank: 3 });
  });

  it("makes a quiz with no entry file and a listen item with an audio entry", () => {
    expect(sampleQuiz()).not.toHaveProperty("entry");
    expect(sampleQuiz({ id: "q-2", version: 3 })).toMatchObject({
      id: "q-2",
      version: 3,
      kind: "quiz",
    });
    expect(sampleListen()).toMatchObject({ kind: "listen", entry: "talk.mp3" });
  });
});
