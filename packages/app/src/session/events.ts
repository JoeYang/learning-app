import {
  studyEventInputSchema,
  type StudyEventInput,
} from "@joes-learning-app/schema";
import type { AnswerStep, Rating } from "./types";

/** What happened, before it has an id, a session and a time. */
export type EventDraft =
  | {
      readonly type: "progress";
      readonly item: string;
      readonly data: { readonly at: number; readonly of: number };
    }
  | {
      readonly type: "answer";
      readonly item: string;
      readonly data: {
        readonly q: string;
        readonly choice: number;
        readonly correct: boolean;
        readonly firstTry: boolean;
        readonly step: AnswerStep;
      };
    }
  | { readonly type: "done"; readonly item: string }
  | {
      readonly type: "rating";
      readonly item: string;
      readonly data: { readonly rating: Rating };
    };

/**
 * Makes one event for the outbox: a new UUID, the ISO time of `now`, and the session. The
 * event is parsed with the schema before it is returned, so the outbox never holds an event
 * that the server would refuse. A draft that does not fit is a bug in the app, and throws.
 */
export function makeEvent(
  draft: EventDraft,
  session: string,
  now: Date,
  newId: () => string = () => crypto.randomUUID(),
): StudyEventInput {
  return studyEventInputSchema.parse({
    id: newId(),
    type: draft.type,
    item: draft.item,
    session,
    at: now.toISOString(),
    data: "data" in draft ? draft.data : {},
  });
}
