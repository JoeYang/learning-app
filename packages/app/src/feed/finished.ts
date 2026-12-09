import type { SessionState } from "../session/types";
import type { SessionStore } from "../store/types";

/**
 * This phone's finished sessions, newest first, as the store lists them. A store that did not
 * open or cannot list them gives an empty history and no error: the screen that shows the
 * history still shows the rest. It never rejects.
 */
export async function loadFinished(
  store: Promise<Pick<SessionStore, "listFinished">>,
): Promise<readonly SessionState[]> {
  try {
    return await (await store).listFinished();
  } catch {
    return [];
  }
}
