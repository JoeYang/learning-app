import { useCallback, useEffect, useRef, useState } from "react";
import { useServices } from "../services";
import type { SessionStore } from "../store/types";
import { reduce } from "./machine";
import type { SessionAction, SessionState } from "./types";

/** What the session screen has: nothing yet, nothing to show, or a session to run. */
export type SessionView =
  | { readonly status: "loading" }
  | { readonly status: "none"; readonly note: string | null }
  | {
      readonly status: "ready";
      readonly state: SessionState;
      /** True when the session is not being kept: no IndexedDB, or a write that failed. */
      readonly notSaved: boolean;
      readonly dispatch: (action: SessionAction) => void;
      /** Forgets the current session, so that Home shows no Resume. A finished one stays as history. */
      readonly leave: () => Promise<void>;
    };

/**
 * Runs the current session. It loads the one that was saved (or the one that was handed on when
 * it could not be saved), and turns each action into a new state and events with `reduce`. Every
 * change is saved with its events at once, one save after another, so that the last state is
 * the one that is kept. A save that fails does not stop the session: it goes on in memory and
 * the view says that it is not saved.
 */
export function useSession(): SessionView {
  const services = useServices();
  const [load, setLoad] = useState<
    | { status: "loading" }
    | { status: "none"; note: string | null }
    | { status: "ready" }
  >({ status: "loading" });
  const [state, setState] = useState<SessionState | null>(null);
  const [writeFailed, setWriteFailed] = useState(false);
  const [persistent, setPersistent] = useState(true);
  const latest = useRef<SessionState | null>(null);
  const store = useRef<SessionStore | null>(null);

  useEffect(() => {
    const gone = new AbortController();
    void (async () => {
      let opened: SessionStore;
      let loaded: { state: SessionState | null; dropped: string | null };
      try {
        opened = await services.store;
        const handed = services.handoff.take();
        loaded =
          handed === null
            ? await opened.loadCurrent()
            : { state: handed, dropped: null };
        if (handed !== null && !gone.signal.aborted) setWriteFailed(true);
      } catch (error) {
        if (!gone.signal.aborted) {
          setLoad({
            status: "none",
            note:
              error instanceof Error
                ? error.message
                : "The saved session could not be read.",
          });
        }
        return;
      }
      if (gone.signal.aborted) return;
      store.current = opened;
      setPersistent(opened.persistent);
      latest.current = loaded.state;
      setState(loaded.state);
      setLoad(
        loaded.state === null
          ? { status: "none", note: loaded.dropped }
          : { status: "ready" },
      );
    })();
    return () => {
      gone.abort();
    };
  }, [services]);

  const dispatch = useCallback(
    (action: SessionAction) => {
      const before = latest.current;
      const target = store.current;
      if (before === null || target === null) return;
      const { state: after, events } = reduce(
        before,
        action,
        services.now(),
        services.newId,
      );
      if (after === before) return;
      latest.current = after;
      setState(after);
      target.save(after, events).then(
        () => {
          setWriteFailed(false);
        },
        () => {
          setWriteFailed(true);
        },
      );
    },
    [services],
  );

  const leave = useCallback(async () => {
    latest.current = null;
    await store.current?.clearCurrent().catch(() => undefined);
  }, []);

  if (load.status === "loading") return { status: "loading" };
  if (load.status === "none" || state === null) {
    return { status: "none", note: load.status === "none" ? load.note : null };
  }
  return {
    status: "ready",
    state,
    notSaved: !persistent || writeFailed,
    dispatch,
    leave,
  };
}
