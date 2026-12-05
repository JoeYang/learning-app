import type { Feed, ItemsIndex } from "@joes-learning-app/schema";
import { useCallback, useEffect, useState } from "react";
import { ContentError } from "../content/source";
import { useServices } from "../services";
import type { SessionState } from "../session/types";

export type TodayData =
  | { readonly status: "loading" }
  | {
      readonly status: "ready";
      readonly feed: Feed;
      readonly index: ItemsIndex;
      /** The finished sessions, newest first. Empty when the store cannot list them. */
      readonly finished: readonly SessionState[];
    }
  | { readonly status: "failed"; readonly error: ContentError };

/**
 * Loads what the screens of the feed need: the feed, the items index and the finished
 * sessions. A failure of the feed or the index is `failed`, with its error. A failure of the
 * history is not an error: the history is then empty. `retry` loads again.
 */
export function useTodayData(): { data: TodayData; retry: () => void } {
  const services = useServices();
  const [data, setData] = useState<TodayData>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const gone = new AbortController();
    void (async () => {
      try {
        const [feed, index, finished] = await Promise.all([
          services.source.feed(),
          services.source.items(),
          (async () => (await services.store).listFinished())().catch(
            (): readonly SessionState[] => [],
          ),
        ]);
        if (!gone.signal.aborted)
          setData({ status: "ready", feed, index, finished });
      } catch (error) {
        if (gone.signal.aborted) return;
        setData({
          status: "failed",
          error:
            error instanceof ContentError
              ? error
              : new ContentError("status", "The feed could not be loaded.", {
                  cause: error,
                }),
        });
      }
    })();
    return () => {
      gone.abort();
    };
  }, [services, attempt]);

  const retry = useCallback(() => {
    setData({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);
  return { data, retry };
}
