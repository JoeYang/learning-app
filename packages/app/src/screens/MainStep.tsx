import { useState } from "react";
import type { BridgeMessage } from "@joes-learning-app/schema";
import { BottomBar } from "../components/BottomBar";
import { LoadError } from "../components/LoadError";
import { useWakeLock } from "../device/wake-lock";
import type { EntryManifest } from "../content/source";
import { ItemFrame } from "../item/ItemFrame";
import { useEntry } from "../item/useEntry";
import { ListenPlayer } from "../listen/ListenPlayer";
import { useServices } from "../services";
import type { SessionAction, SessionState } from "../session/types";
import { appliedTheme } from "../theme";
import { themeEnv } from "../themeEnv";
import { SessionFrame } from "./SessionFrame";

/** The message of an item, as an action of the session. */
function actionOf(message: BridgeMessage): SessionAction {
  switch (message.type) {
    case "progress":
      return { type: "progress", at: message.at, of: message.of };
    case "answer":
      return {
        type: "itemAnswer",
        q: message.q,
        choice: message.choice,
        correct: message.correct,
        firstTry: message.firstTry,
      };
    case "done":
      return { type: "itemDone" };
  }
}

/**
 * The main step of a deck, an html item or a listen (a quiz is a list of questions, in
 * QuestionStep). The entry file is fetched, and a failure shows its words with Retry (and a link
 * to the login page when the gate said no). A page runs in the sandboxed frame, a listen is
 * played by the app. When the item is finished the person taps Continue; Finish leaves an item
 * before it says it is done, and counts it as done all the same.
 */
export function MainStep({
  state,
  manifest,
  notSaved,
  dispatch,
}: {
  state: SessionState;
  manifest: EntryManifest;
  notSaved: boolean;
  dispatch: (action: SessionAction) => void;
}) {
  const { source } = useServices();
  const { state: entry, retry } = useEntry(source, manifest);
  const [theme] = useState(() => appliedTheme(themeEnv));
  const isListen = manifest.kind === "listen";
  // A deck plays for minutes with no touch: the screen stays on while it is on the screen.
  useWakeLock(
    manifest.kind === "deck" && entry.status === "ready" && !state.mainFinished,
  );
  const place =
    state.progress === null
      ? undefined
      : `${String(state.progress.at)} of ${String(state.progress.of)}`;

  return (
    <SessionFrame
      state={state}
      title={manifest.title}
      place={isListen ? undefined : place}
      notSaved={notSaved}
      flush={!isListen && entry.status === "ready"}
      bottom={
        <BottomBar>
          {state.mainFinished ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                dispatch({ type: "next" });
              }}
            >
              Continue ›
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                dispatch({ type: "finishMain" });
              }}
            >
              Finish
            </button>
          )}
        </BottomBar>
      }
    >
      {entry.status === "loading" && <p className="notice">Loading…</p>}
      {entry.status === "error" && (
        <LoadError error={entry.error} onRetry={retry} />
      )}
      {entry.status === "ready" &&
        (isListen ? (
          <ListenPlayer
            entry={entry.blob}
            title={manifest.title}
            track={manifest.track}
            startAt={state.listenPosition}
            onPosition={(seconds) => {
              dispatch({ type: "listenPosition", seconds });
            }}
            onEnded={() => {
              dispatch({ type: "listenEnded" });
            }}
          />
        ) : (
          <ItemFrame
            entry={entry.blob}
            manifest={manifest}
            at={state.progress?.at ?? 1}
            theme={theme}
            onMessage={(message) => {
              dispatch(actionOf(message));
            }}
          />
        ))}
    </SessionFrame>
  );
}
