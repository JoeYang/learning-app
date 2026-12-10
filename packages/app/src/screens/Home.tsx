import { useEffect, useMemo, useRef, useState } from "react";
import { CopyNote } from "../components/CopyNote";
import { LoadError } from "../components/LoadError";
import { OfflineBadge } from "../components/OfflineBadge";
import { SyncStatus } from "../components/SyncStatus";
import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";
import { useCatalog } from "../catalog/useCatalog";
import { clock } from "../listen/clock";
import { useSyncSnapshot } from "../offline/useSync";
import { libraryHash, sessionHash, settingsHash } from "../route";
import { useServices } from "../services";
import type { SessionState } from "../session/types";
import { createDiscarder } from "../topics/discard";
import { discardNote, type DiscardNote } from "../topics/discard-note";
import { homeView, sessionCardOf } from "../topics/home";
import { foldLabel, foldName } from "../topics/library";
import { savedOnDevice } from "../topics/saved";
import { useScreen } from "../topics/useScreen";
import type { CatalogTopic } from "../topics/types";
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

/**
 * Resume: a link, or a disabled button while it must wait (another session is in progress, or
 * a Discard waits for the server and could clear what it opens).
 */
function ResumeLink({
  href,
  label,
  disabled,
}: {
  href: string;
  label?: string;
  disabled: boolean;
}) {
  return disabled ? (
    <button type="button" className="btn" disabled aria-label={label}>
      Resume
    </button>
  ) : (
    <a className="btn" href={href} aria-label={label}>
      Resume
    </a>
  );
}

/** The session on its own (`sessionCardOf`): its title, where it stopped, and Resume. */
function SessionCard({
  state,
  waiting,
}: {
  state: SessionState;
  waiting: boolean;
}) {
  return (
    <section className="resume" aria-label="A session in progress">
      <p className="pp-tag">In progress</p>
      <h2 className="resume__title">{state.manifest.title}</h2>
      <p className="resume__where">{whereItStopped(state)}</p>
      <div className="notice__actions">
        <ResumeLink href={sessionHash()} disabled={waiting} />
      </div>
    </section>
  );
}

/** Where a Discard of a topic is: asked to confirm, or waiting for the server. */
type Discarding = {
  readonly topic: string;
  readonly step: "confirm" | "working";
} | null;

/** What the rows of Home do with a Discard. */
interface DiscardControls {
  readonly discarding: Discarding;
  /** The first tap: ask to confirm (or say that Discard needs signal). */
  readonly ask: (topic: CatalogTopic) => void;
  readonly keep: (topic: CatalogTopic) => void;
  readonly confirm: (topic: CatalogTopic) => void;
}

/** The question of a Discard, in its row: it takes the focus when it opens. */
function ConfirmDiscard({
  title,
  working,
  onConfirm,
  onKeep,
}: {
  title: string;
  working: boolean;
  onConfirm: () => void;
  onKeep: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
  }, []);
  return (
    <div
      ref={box}
      className="home-topic__confirm notice notice--warn"
      role="group"
      aria-label={`Discard ${title}?`}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !working) onKeep();
      }}
    >
      <p>
        Discard {title}? Its progress starts again from 0 on every device.
        Answers already sent stay.
      </p>
      <div className="notice__actions">
        <button
          type="button"
          className="btn"
          disabled={working}
          onClick={onConfirm}
        >
          Discard
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          disabled={working}
          onClick={onKeep}
        >
          Keep
        </button>
      </div>
    </div>
  );
}

/**
 * One topic in progress: its title, done of total, Resume, to its Continue target, and
 * Discard, which asks to confirm in the row. While a session of another topic is in progress,
 * or while a Discard waits for the server, Resume is a disabled button.
 */
function TopicRow({
  row,
  controls,
}: {
  row: HomeRow;
  controls: DiscardControls;
}) {
  const { id, title } = row.topic.topic;
  const label = `Resume ${title}`;
  const mine = controls.discarding?.topic === id ? controls.discarding : null;
  // While a Discard waits, nothing starts or resumes: the answer could clear it.
  const waiting = controls.discarding?.step === "working";
  return (
    <li className="shelf__item home-topic" data-topic={id}>
      <div className="shelf__text">
        <p className="shelf__title">{title}</p>
        <p className="shelf__meta">{row.count}</p>
      </div>
      <div className="shelf__actions">
        {row.resume !== null && (
          <ResumeLink
            href={row.resume.href}
            label={label}
            disabled={row.resumeDisabled || waiting}
          />
        )}
        {mine === null && (
          <button
            type="button"
            className="btn btn--ghost"
            data-discard={id}
            aria-label={`Discard ${title}`}
            disabled={waiting}
            onClick={() => {
              controls.ask(row.topic);
            }}
          >
            Discard
          </button>
        )}
      </div>
      {mine !== null && (
        <ConfirmDiscard
          title={title}
          working={mine.step === "working"}
          onConfirm={() => {
            controls.confirm(row.topic);
          }}
          onKeep={() => {
            controls.keep(row.topic);
          }}
        />
      )}
    </li>
  );
}

/**
 * Home: the topics in progress, from the catalog hook (`homeView`), each with its done of total,
 * Resume and Discard; the other screen's topics folded under its name. While a session is in progress,
 * Resume on another topic cannot be tapped, and a session that no listed topic resumes has a
 * card of its own, which shows when a route failed too. When the saved session could not be
 * read, a note says it was dropped. Loading, a failed route (with Retry), the copy on the phone
 * and nothing in progress each say so. Discard asks to confirm, then resets the topic on the
 * server (`createDiscarder`, one at a time) and says how it went (`discardNote`); offline it
 * says it needs signal and calls nothing. Under the topics, a folded "Saved on this device" lists
 * the downloaded items (`savedOnDevice`), each with its offline mark and Remove.
 */
export function Home() {
  const services = useServices();
  const [current, setCurrent] = useState<Current>({ status: "loading" });
  const { data, retry } = useCatalog();
  const screen = useScreen();
  const saved = savedOnDevice(data, useSyncSnapshot()?.downloaded ?? []);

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

  const [discarding, setDiscarding] = useState<Discarding>(null);
  const [note, setNote] = useState<DiscardNote | null>(null);
  // When a Discard answers, its question is gone (and its topic too, when it worked): the focus
  // goes to what it says, not to the page.
  const noteBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (note !== null) noteBox.current?.focus();
  }, [note]);
  // Keep gives the focus back to the topic's Discard button, once it is drawn again.
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    const id = refocus.current;
    if (id === null) return;
    refocus.current = null;
    document
      .querySelector<HTMLButtonElement>(`[data-discard="${id}"]`)
      ?.focus();
  }, [discarding]);
  const discarder = useMemo(
    () =>
      createDiscarder({
        online: () => navigator.onLine,
        // Without the offline layer (no outbox) nothing waits.
        sendOutbox: () =>
          services.offline?.sendOutbox() ?? Promise.resolve("empty"),
        reset: services.resetTopic,
        store: services.store,
      }),
    [services],
  );
  const controls: DiscardControls = {
    discarding,
    ask(topic) {
      setNote(null);
      if (!navigator.onLine) {
        setNote(discardNote({ kind: "needs-signal" }, topic.topic.title));
        return;
      }
      setDiscarding({ topic: topic.topic.id, step: "confirm" });
    },
    keep(topic) {
      refocus.current = topic.topic.id;
      setDiscarding(null);
    },
    confirm(topic) {
      setDiscarding({ topic: topic.topic.id, step: "working" });
      void discarder.discard(topic).then((outcome) => {
        // A second tap while the first waits is ignored: the first one answers.
        if (outcome === null) return;
        setDiscarding(null);
        const said = discardNote(outcome, topic.topic.title);
        setNote(said);
        if (outcome.kind === "discarded" && outcome.session === "cleared") {
          setCurrent({ status: "ready", state: null, dropped: null });
        }
        if (said.reload) retry();
      });
    },
  };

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
      {onItsOwn !== null && (
        <SessionCard
          state={onItsOwn}
          waiting={discarding?.step === "working"}
        />
      )}
      {note !== null && (
        <div
          ref={noteBox}
          className={note.ok ? "notice" : "notice notice--warn"}
          role={note.ok ? "status" : "alert"}
          tabIndex={-1}
        >
          <p>{note.text}</p>
          {note.signIn && (
            <div className="notice__actions">
              <a className="btn" href="/login.html">
                Sign in
              </a>
            </div>
          )}
        </div>
      )}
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
                <TopicRow
                  key={row.topic.topic.id}
                  row={row}
                  controls={controls}
                />
              ))}
            </ul>
          )}
          {view.folded.topics.length > 0 && (
            <details className="fold">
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
                  <TopicRow
                    key={row.topic.topic.id}
                    row={row}
                    controls={controls}
                  />
                ))}
              </ul>
            </details>
          )}
          {saved.length > 0 && (
            <details className="fold">
              <summary>Saved on this device ({saved.length})</summary>
              <ul
                className="shelf shelf--tiles"
                aria-label="Saved on this device"
              >
                {saved.map(({ manifest }) => (
                  <li
                    key={manifest.id}
                    className="shelf__item"
                    data-saved={manifest.id}
                  >
                    <div className="shelf__text">
                      <p className="shelf__title">{manifest.title}</p>
                      <p className="shelf__meta">
                        {manifest.kind} · {manifest.minutes} min
                      </p>
                      <OfflineBadge manifest={manifest} />
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </Screen>
  );
}
