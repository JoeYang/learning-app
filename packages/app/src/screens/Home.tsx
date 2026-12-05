import { useCallback, useEffect, useRef, useState } from "react";
import { FeedCard } from "../components/FeedCard";
import { LoadError } from "../components/LoadError";
import { SyncStatus } from "../components/SyncStatus";
import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";
import { todayCards } from "../feed/today";
import { useTodayData } from "../feed/useTodayData";
import { clock } from "../listen/clock";
import { libraryHash, sessionHash, settingsHash } from "../route";
import { useServices } from "../services";
import type { SessionState } from "../session/types";

type Current =
  | { readonly status: "loading" }
  | {
      readonly status: "ready";
      readonly state: SessionState | null;
      readonly dropped: string | null;
    };

/** Where a session stopped, in words: the line of the Resume card. */
export function whereItStopped(state: SessionState): string {
  const { manifest, step, index } = state;
  switch (step) {
    case "warmup":
      return `Warm-up, question ${String(index + 1)} of ${String(state.warmup.length)}`;
    case "check":
      return `Check, question ${String(index + 1)} of ${String(state.check.length)}`;
    case "done":
      return "Done: see how it went";
    case "main":
      switch (manifest.kind) {
        case "quiz":
          return `Quiz, question ${String(index + 1)} of ${String(manifest.questions.length)}`;
        case "listen":
          return `Resume at ${clock(state.listenPosition)}`;
        case "deck":
        case "html":
          return state.progress === null
            ? `At the start of the ${manifest.kind}`
            : `Resume at slide ${String(state.progress.at)}`;
      }
  }
}

/** How many cards show at first. The rest are under "Later". */
const SHOWN = 3;

/**
 * The home screen, which is today's feed (Figure 1A). When a session was left in the middle, a
 * card offers to resume it (it opens at the step, the question, the slide or the listen
 * position where it stopped) or to discard it; it stays on top, and while it is there the
 * other cards cannot be started. When the saved session could not be read, a note says it was
 * dropped. Below come the first three cards of `todayCards`, and the rest under "Later". A
 * failure of the feed or the index shows Retry; the Resume card shows anyway.
 */
export function Home() {
  const services = useServices();
  const [current, setCurrent] = useState<Current>({ status: "loading" });
  const { data, retry } = useTodayData();

  // The load is kept in a ref: a strict-mode dev build runs the effect twice, and a second read
  // would not see a record that the first one dropped, so the note would be lost.
  const loading = useRef<Promise<Current> | null>(null);
  useEffect(() => {
    const gone = new AbortController();
    loading.current ??= (async (): Promise<Current> => {
      try {
        const loaded = await (await services.store).loadCurrent();
        return { status: "ready", ...loaded };
      } catch (error) {
        return {
          status: "ready",
          state: null,
          dropped:
            error instanceof Error
              ? error.message
              : "The saved session could not be read",
        };
      }
    })();
    void loading.current.then((next) => {
      if (!gone.signal.aborted) setCurrent(next);
    });
    return () => {
      gone.abort();
    };
  }, [services]);

  const discard = useCallback(() => {
    void (async () => {
      await (await services.store).clearCurrent().catch(() => undefined);
      setCurrent({ status: "ready", state: null, dropped: null });
    })();
  }, [services]);

  const inProgress = current.status === "ready" && current.state !== null;
  const cards =
    data.status === "ready"
      ? todayCards(data.feed, data.index, data.finished)
      : [];

  return (
    <Screen
      title="Today"
      right={
        <a className="icon-btn" href={settingsHash()} aria-label="Settings">
          <span aria-hidden="true">⚙</span>
        </a>
      }
      bottom={<TabBar current="today" />}
    >
      <h1 className="pp-h pp-h--1">Joe's Learning App</h1>
      <SyncStatus />
      {current.status === "ready" && current.dropped !== null && (
        <p className="notice notice--warn" role="status">
          The saved session was dropped: {current.dropped}.
        </p>
      )}
      {current.status === "ready" && current.state !== null && (
        <section className="resume" aria-label="A session in progress">
          <p className="pp-tag">In progress</p>
          <h2 className="resume__title">{current.state.manifest.title}</h2>
          <p className="resume__where">{whereItStopped(current.state)}</p>
          <div className="notice__actions">
            <a className="btn" href={sessionHash()}>
              Resume
            </a>
            <button type="button" className="btn btn--ghost" onClick={discard}>
              Discard
            </button>
          </div>
        </section>
      )}
      {data.status === "loading" && <p className="notice">Loading…</p>}
      {data.status === "failed" && (
        <LoadError error={data.error} onRetry={retry} />
      )}
      {data.status === "ready" && cards.length === 0 && (
        <p className="notice">
          Everything is done. <a href={libraryHash()}>Open the Library</a> to
          start any item again.
        </p>
      )}
      {cards.length > 0 && (
        <>
          <ol className="cards" aria-label="Today">
            {cards.slice(0, SHOWN).map((card) => (
              <FeedCard
                key={card.manifest.id}
                card={card}
                disabled={inProgress}
              />
            ))}
          </ol>
          {cards.length > SHOWN && (
            <details className="later">
              <summary>Later ({cards.length - SHOWN})</summary>
              <ol className="cards">
                {cards.slice(SHOWN).map((card) => (
                  <FeedCard
                    key={card.manifest.id}
                    card={card}
                    disabled={inProgress}
                  />
                ))}
              </ol>
            </details>
          )}
        </>
      )}
    </Screen>
  );
}
