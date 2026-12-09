import { useEffect, useRef, useState } from "react";
import { CopyNote } from "../components/CopyNote";
import { LoadError } from "../components/LoadError";
import { SyncStatus } from "../components/SyncStatus";
import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";
import { useCatalog } from "../feed/useCatalog";
import { clock } from "../listen/clock";
import { libraryHash, sessionHash, settingsHash } from "../route";
import { useServices } from "../services";
import type { SessionState } from "../session/types";
import { homeView, sessionCardOf } from "../topics/home";
import { foldLabel, foldName } from "../topics/library";
import { useScreen } from "../topics/useScreen";
import type { HomeRow } from "../topics/views";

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

/** The session on its own (`sessionCardOf`): its title, where it stopped, and Resume. */
function SessionCard({ state }: { state: SessionState }) {
  return (
    <section className="resume" aria-label="A session in progress">
      <p className="pp-tag">In progress</p>
      <h2 className="resume__title">{state.manifest.title}</h2>
      <p className="resume__where">{whereItStopped(state)}</p>
      <div className="notice__actions">
        <a className="btn" href={sessionHash()}>
          Resume
        </a>
      </div>
    </section>
  );
}

/**
 * One topic in progress: its title, done of total, and Resume, to its Continue target. While a
 * session of another topic is in progress, Resume is a disabled button.
 */
function TopicRow({ row }: { row: HomeRow }) {
  const { id, title } = row.topic.topic;
  const label = `Resume ${title}`;
  return (
    <li className="shelf__item" data-topic={id}>
      <div className="shelf__text">
        <p className="shelf__title">{title}</p>
        <p className="shelf__meta">{row.count}</p>
      </div>
      <div className="shelf__actions">
        {row.resume !== null &&
          (row.resumeDisabled ? (
            <button type="button" className="btn" disabled aria-label={label}>
              Resume
            </button>
          ) : (
            <a className="btn" href={row.resume.href} aria-label={label}>
              Resume
            </a>
          ))}
      </div>
    </li>
  );
}

/**
 * Home: the topics in progress, from the catalog hook (`homeView`), each with its done of total
 * and Resume; the other screen's topics folded under its name. While a session is in progress,
 * Resume on another topic cannot be tapped, and a session that no listed topic resumes has a
 * card of its own, which shows when a route failed too. When the saved session could not be
 * read, a note says it was dropped. Loading, a failed route (with Retry), the copy on the phone
 * and nothing in progress each say so.
 */
export function Home() {
  const services = useServices();
  const [current, setCurrent] = useState<Current>({ status: "loading" });
  const { data, retry } = useCatalog();
  const screen = useScreen();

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

  // Home waits for the session as well as the catalog: which topic holds it decides what shows.
  const session = current.status === "ready" ? current.state : null;
  const view =
    current.status === "loading"
      ? ({ status: "loading" } as const)
      : homeView(data, screen, session);
  const onItsOwn = sessionCardOf(view, session);

  return (
    <Screen
      title="Home"
      right={
        <a className="icon-btn" href={settingsHash()} aria-label="Settings">
          <span aria-hidden="true">⚙</span>
        </a>
      }
      bottom={<TabBar current="home" />}
    >
      <h1 className="pp-h pp-h--1">Joe's Learning App</h1>
      <SyncStatus />
      {current.status === "ready" && current.dropped !== null && (
        <p className="notice notice--warn" role="status">
          The saved session was dropped: {current.dropped}.
        </p>
      )}
      {onItsOwn !== null && <SessionCard state={onItsOwn} />}
      {view.status === "loading" && <p className="notice">Loading…</p>}
      {view.status === "failed" && (
        <LoadError error={view.error} onRetry={retry} />
      )}
      {view.status === "ready" && (
        <>
          <CopyNote fromCopy={view.fromCopy} />
          {view.empty && (
            <p className="notice">
              Nothing in progress. <a href={libraryHash()}>Open the Library</a>{" "}
              to start a topic.
            </p>
          )}
          {view.topics.length > 0 && (
            <ul className="shelf shelf--tiles" aria-label="Topics in progress">
              {view.topics.map((row) => (
                <TopicRow key={row.topic.topic.id} row={row} />
              ))}
            </ul>
          )}
          {view.folded.topics.length > 0 && (
            <details className="later fold">
              <summary>
                {foldLabel({
                  screen: view.folded.screen,
                  topics: view.folded.topics.map((r) => r.topic),
                })}
              </summary>
              <ul
                className="shelf shelf--tiles"
                aria-label={foldName(view.folded.screen)}
              >
                {view.folded.topics.map((row) => (
                  <TopicRow key={row.topic.topic.id} row={row} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </Screen>
  );
}
