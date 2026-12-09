import { OWNER_RESET_TOPIC_PATH, postResetTopic } from "../reset";
import { say } from "../respond";
import type { Answer, Request, Routes, Settings, Tries } from "../types";
import { getOwnerFeed, setOwnerFeed } from "./feed";
import { getOwnerItems } from "./items";
import {
  postConfirm,
  postPublish,
  PUBLISH_PATH,
  type PublishDeps,
} from "./publish";
import { getResults } from "./results";
import { postRetire } from "./retire";
import { postSpeech, type SpeechDeps } from "./speech";
import { checkOwner } from "./token";
import {
  PUBLISH_TOPIC_PATH,
  RETIRE_TOPIC_PATH,
  TOPICS_PATH,
  getOwnerTopics,
  postPublishTopic,
  postRetireTopic,
} from "./topics";

/** The address that every owner route is under. */
export const OWNER_PREFIX = "/api/owner/";

/** What the owner routes need, all of it made once by the Lambda. */
export interface OwnerRoutesDeps extends PublishDeps, SpeechDeps {
  /** The gate's settings: the owner token's hash is read from them on every request. */
  readonly settings: () => Promise<Settings>;
  readonly tries: Tries;
}

/** The methods that an address takes, and what each does. */
type Handlers = Readonly<Record<string, (request: Request) => Promise<Answer>>>;

/** Whether an address is one of the owner's. */
export function isOwnerPath(path: string): boolean {
  return path.startsWith(OWNER_PREFIX);
}

/**
 * The owner routes (design 5.4), for `createRoutes` to send every `/api/owner/*` request
 * to. They sit behind the cookie gate, and the first thing each does is check the owner
 * token (token.ts): a request with no right token gets its 401 (or 429, or 503) before
 * anything else is looked at, an address that does not exist included. Then:
 *
 * | Address                       | Method | What                                           |
 * | ----------------------------- | ------ | ---------------------------------------------- |
 * | /api/owner/results            | GET    | the events since a time, in pages              |
 * | /api/owner/feed               | GET    | the feed, its version and when a phone fetched |
 * | /api/owner/feed               | POST   | set the feed, at the version that was read     |
 * | /api/owner/items              | GET    | every item with its times and scores           |
 * | /api/owner/publish            | POST   | check a manifest, hand out an upload form      |
 * | /api/owner/publish/confirm    | POST   | make an uploaded version live                  |
 * | /api/owner/retire             | POST   | hide an item, keep its results                 |
 * | /api/owner/speech             | POST   | text to an MP3 with Amazon Polly               |
 * | /api/owner/topics             | GET    | the live topics, as the app gets them          |
 * | /api/owner/topics/publish     | POST   | make a version of a topic live                 |
 * | /api/owner/topics/retire      | POST   | take a topic out of the list, free its items   |
 * | /api/owner/topics/reset       | POST   | start a topic's progress again (as the phone)  |
 *
 * Another method on one of them is a 405, and any other address a 404. A POST has been
 * through the gate's rules for every POST (JSON, the site's own origin, the body hash and
 * the size) before it gets here.
 */
export function createOwnerRoutes(deps: OwnerRoutesDeps): Routes {
  const { settings, tries, now, log } = deps;
  const routes: Readonly<Record<string, Handlers>> = {
    "/api/owner/results": { GET: (r) => getResults(r, deps) },
    "/api/owner/feed": {
      GET: () => getOwnerFeed(deps),
      POST: (r) => setOwnerFeed(r, deps),
    },
    "/api/owner/items": { GET: (r) => getOwnerItems(r, deps) },
    [PUBLISH_PATH]: { POST: (r) => postPublish(r, deps) },
    [`${PUBLISH_PATH}/confirm`]: { POST: (r) => postConfirm(r, deps) },
    "/api/owner/retire": { POST: (r) => postRetire(r, deps) },
    "/api/owner/speech": { POST: (r) => postSpeech(r, deps) },
    [TOPICS_PATH]: { GET: () => getOwnerTopics(deps) },
    [PUBLISH_TOPIC_PATH]: { POST: (r) => postPublishTopic(r, deps) },
    [RETIRE_TOPIC_PATH]: { POST: (r) => postRetireTopic(r, deps) },
    [OWNER_RESET_TOPIC_PATH]: { POST: (r) => postResetTopic(r, deps) },
  };
  return async (request) => {
    const refused = await checkOwner(request, { settings, tries, now, log });
    if (refused !== undefined) {
      return refused;
    }
    const methods = Object.hasOwn(routes, request.path)
      ? routes[request.path]
      : undefined;
    if (methods === undefined) {
      return say(404, "no such address");
    }
    const handler = Object.hasOwn(methods, request.method)
      ? methods[request.method]
      : undefined;
    if (handler === undefined) {
      return say(
        405,
        `this address takes ${Object.keys(methods).join(" or ")} only`,
      );
    }
    return handler(request);
  };
}
