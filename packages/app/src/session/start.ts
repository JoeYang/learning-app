import { ContentError } from "../content/source";
import type { Services } from "../services";
import { newSession } from "./plan";
import type { SessionState } from "./types";

export type StartResult =
  | { readonly ok: true; readonly state: SessionState }
  | { readonly ok: false; readonly error: ContentError };

/**
 * Starts a session on an item: reads the feed (for its version) and the index, plans the
 * session, and saves it as the current one. An item that is not published is a `not-found`
 * error. When the session cannot be saved, it is left in `services.handoff` instead, so that
 * it runs anyway (and the session screen says that it is not saved).
 */
export async function startSession(
  services: Services,
  itemId: string,
): Promise<StartResult> {
  let planned;
  try {
    const [feed, index] = await Promise.all([
      services.source.feed(),
      services.source.items(),
    ]);
    planned = newSession(
      itemId,
      index,
      feed.version,
      services.now(),
      services.newId,
    );
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof ContentError
          ? error
          : new ContentError("status", "The session could not be started.", {
              cause: error,
            }),
    };
  }
  if (!planned.ok) {
    return {
      ok: false,
      error: new ContentError("not-found", planned.message),
    };
  }
  try {
    await (await services.store).save(planned.state, []);
  } catch {
    services.handoff.put(planned.state);
  }
  return { ok: true, state: planned.state };
}
