import { isDeepStrictEqual } from "node:util";
import {
  REFUSED_ID_MAX,
  REFUSED_REASON_MAX,
  eventBatchSchema,
  studyEventInputSchema,
  studyEventSchema,
  type EventBatchAnswer,
  type RefusedEvent,
  type StudyEvent,
} from "@joes-learning-app/schema";
import { say } from "./respond";
import type { PutEventResult, StudyStore } from "./store";
import type { Answer, Request } from "./types";
import { orUnavailable, type Log } from "./unavailable";

/** What POST /api/events needs. */
export interface EventsDeps {
  readonly store: StudyStore;
  /** The time, read once for each request, as a function so that a test can set it. */
  readonly now: () => Date;
  readonly log: Log;
}

/** The first problem of a failed parse, as a short text: where it is and what is wrong. Never the value. */
export function reasonOf(error: {
  readonly issues: readonly {
    readonly path: readonly PropertyKey[];
    readonly message: string;
  }[];
}): string {
  const issue = error.issues[0];
  const where = issue?.path.map(String).join(".") ?? "";
  const text = `${where === "" ? "" : `${where}: `}${issue?.message ?? "not valid"}`;
  return text.slice(0, REFUSED_REASON_MAX);
}

/** The id of an event that was refused, when it has one that is short enough to repeat. */
function idOf(raw: unknown): string | null {
  const id = (raw as { id?: unknown } | null)?.id;
  return typeof id === "string" && id.length <= REFUSED_ID_MAX ? id : null;
}

/**
 * POST /api/events: a batch of the phone's events, stored once each by id. Each event is
 * checked alone, so a bad one is refused (with its place, its id and a reason) and does
 * not stop the rest. The server's time is read once and added to each good event as
 * `received`; the phone's own time stays in `at`. `stored` lists every good event, those
 * stored by an earlier batch too, so a resend is harmless. A fault of the store is a 503
 * for the whole batch: what was stored stays, and the phone sends the batch again.
 */
export function postEvents(
  request: Request,
  deps: EventsDeps,
): Promise<Answer> {
  return orUnavailable(() => storeBatch(request, deps), deps.log);
}

async function storeBatch(
  request: Request,
  { store, now }: EventsDeps,
): Promise<Answer> {
  const batch = eventBatchSchema.safeParse(request.body ?? {});
  if (!batch.success) {
    return say(
      400,
      `send {"events": [1 to 100 events]}; ${reasonOf(batch.error)}`,
    );
  }
  const received = now().toISOString();
  const stored = new Set<string>();
  const refused: RefusedEvent[] = [];
  const outcomes = new Map<
    string,
    { event: StudyEvent; result: PutEventResult }
  >();
  for (const [index, raw] of batch.data.events.entries()) {
    const input = studyEventInputSchema.safeParse(raw);
    if (!input.success) {
      refused.push({ index, id: idOf(raw), reason: reasonOf(input.error) });
      continue;
    }
    const event = studyEventSchema.parse({ ...input.data, received });
    const earlier = outcomes.get(event.id);
    if (earlier !== undefined && !isDeepStrictEqual(earlier.event, event)) {
      refused.push({
        index,
        id: event.id,
        reason: "id: another event in this batch has this id",
      });
      continue;
    }
    const result = earlier?.result ?? (await store.putEvent(event));
    outcomes.set(event.id, { event, result });
    if (result === "conflict") {
      refused.push({
        index,
        id: event.id,
        reason: "id: another event has already been stored with this id",
      });
    } else {
      stored.add(event.id);
    }
  }
  const body: EventBatchAnswer = { stored: [...stored], refused };
  return { status: 200, body };
}
