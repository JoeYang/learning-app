import { postEvents } from "./events";
import { getFeed } from "./feed";
import { getItems } from "./items";
import { isOwnerPath } from "./owner/router";
import { getProgress } from "./progress";
import { RESET_TOPIC_PATH, postResetTopic } from "./reset";
import { say } from "./respond";
import type { StudyStore } from "./store";
import { getTopics } from "./topics";
import type { Answer, Request, Routes } from "./types";
import type { Log } from "./unavailable";

/** What the study routes need. */
export interface RoutesDeps {
  readonly store: StudyStore;
  /** The time, as a function so that a test can set it. Default: the clock. */
  readonly now?: (() => Date) | undefined;
  /** Where a fault of the store is written. Default: the console. */
  readonly log?: Log | undefined;
  /** What answers every address under /api/owner/ (the owner routes). Without it, they are 404. */
  readonly owner?: Routes | undefined;
}

function defaultLog(message: string, error: unknown): void {
  console.error(message, error);
}

/** The one method an address takes. */
function only(
  method: string,
  request: Request,
  answer: () => Promise<Answer>,
): Promise<Answer> {
  return request.method === method
    ? answer()
    : Promise.resolve(say(405, `this address takes ${method} only`));
}

/**
 * The routes the app uses, for the gate to call (`deps.routes` of `respond`). They sit
 * behind the gate, so CloudFront has checked the cookies and the gate has checked the
 * rules for a POST before any of them runs.
 *
 * | Address           | Method | What                                                     |
 * | ----------------- | ------ | -------------------------------------------------------- |
 * | /api/events       | POST   | store a batch of events, each once                       |
 * | /api/feed         | GET    | the feed with its version; records the time of the fetch |
 * | /api/items        | GET    | the index of published items                             |
 * | /api/topics       | GET    | the live topics                                          |
 * | /api/progress     | GET    | the progress of each item, since its latest reset        |
 * | /api/topics/reset | POST   | start the progress of a topic's items again              |
 *
 * Another method on one of them is a 405. Any other address is a 404. Every address under
 * /api/owner/ goes to `owner`, the owner routes (owner/router.ts), which check the owner
 * token first; with none given they are 404.
 */
export function createRoutes({ store, now, log, owner }: RoutesDeps): Routes {
  const clock = now ?? (() => new Date());
  const write = log ?? defaultLog;
  return (request) => {
    if (owner !== undefined && isOwnerPath(request.path)) {
      return owner(request);
    }
    switch (request.path) {
      case "/api/events":
        return only("POST", request, () =>
          postEvents(request, { store, now: clock, log: write }),
        );
      case "/api/feed":
        return only("GET", request, () =>
          getFeed({ store, now: clock, log: write }),
        );
      case "/api/items":
        return only("GET", request, () => getItems({ store, log: write }));
      case "/api/topics":
        return only("GET", request, () => getTopics({ store, log: write }));
      case "/api/progress":
        return only("GET", request, () => getProgress({ store, log: write }));
      case RESET_TOPIC_PATH:
        return only("POST", request, () =>
          postResetTopic(request, { store, now: clock, log: write }),
        );
      default:
        return Promise.resolve(say(404, "no such address"));
    }
  };
}
