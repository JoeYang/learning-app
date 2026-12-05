import { RATINGS } from "@joes-learning-app/schema";
import { useMemo } from "react";
import { BottomBar } from "../components/BottomBar";
import { todayCards } from "../feed/today";
import { useTodayData } from "../feed/useTodayData";
import { homeHash, lookHash, startHash } from "../route";
import { summarize, type Miss } from "../session/summary";
import type {
  AnswerStep,
  Rating,
  SessionAction,
  SessionState,
} from "../session/types";
import { SessionFrame } from "./SessionFrame";

const RATING_LABEL: Record<Rating, string> = {
  "too-easy": "Too easy",
  "about-right": "About right",
  "too-hard": "Too hard",
};

/** What the score of a step is called: the main step is named by the kind of item. */
function stepLabel(step: AnswerStep, state: SessionState): string {
  if (step === "warmup") return "Warm-up";
  if (step === "check") return "Check";
  switch (state.manifest.kind) {
    case "quiz":
      return "Quiz";
    case "deck":
      return "Deck questions";
    case "html":
      return "Page questions";
    case "listen":
      return "Listen questions";
  }
}

function MissItem({ miss }: { miss: Miss }) {
  return (
    <li className="miss">
      {miss.step === "warmup" && (
        <p className="pp-tag miss__from">From: {miss.title}</p>
      )}
      <p className="miss__prompt">
        <span className="miss__mark" aria-hidden="true">
          ✕
        </span>{" "}
        {miss.prompt}
      </p>
      <p className="miss__answers">
        {miss.choice === null ? (
          <>You skipped it.</>
        ) : (
          <>You chose: {miss.options[miss.choice]}.</>
        )}{" "}
        Right answer: {miss.options[miss.answer]}.
      </p>
      <p className="miss__why">{miss.why}</p>
      {miss.look !== null && (
        <p className="miss__look">
          <a href={lookHash(miss.look.item, miss.look.slide)}>
            Look again: slide {miss.look.slide}
          </a>
        </p>
      )}
    </li>
  );
}

/**
 * The done screen: the score of each step, each miss with its why (a miss of a deck or an html
 * item links to its slide), and the rating. A rating takes one tap and can change; each change
 * is one event. The bottom bar has Today and, when the feed has a card after this session,
 * Start next with its title. The feed, the index and the history load here; while they load,
 * or when they fail, only Today shows, with no alert. Both buttons forget the session first
 * (its events stay in the outbox), then go to the feed or to the next item.
 */
export function DoneScreen({
  state,
  notSaved,
  dispatch,
  leave,
}: {
  state: SessionState;
  notSaved: boolean;
  dispatch: (action: SessionAction) => void;
  leave: () => Promise<void>;
}) {
  const summary = useMemo(() => summarize(state), [state]);
  const { data } = useTodayData();
  // This session may not be in the history yet, so it is counted here.
  const next =
    data.status === "ready"
      ? todayCards(data.feed, data.index, [
          state,
          ...data.finished.filter((s) => s.id !== state.id),
        ])[0]
      : undefined;
  const goTo = (hash: string) => {
    void leave().then(() => {
      window.location.hash = hash;
    });
  };
  const minutes =
    summary.minutes === null ? "" : ` · ${String(summary.minutes)} min`;
  return (
    <SessionFrame
      state={state}
      title={`Done${minutes}`}
      notSaved={notSaved}
      bottom={
        <BottomBar>
          <button
            type="button"
            className={next === undefined ? "btn" : "btn btn--ghost"}
            onClick={() => {
              goTo(homeHash());
            }}
          >
            Today
          </button>
          {next !== undefined && (
            <button
              type="button"
              className="btn btn--stack"
              onClick={() => {
                goTo(startHash(next.manifest.id));
              }}
            >
              Start next
              <span className="btn__sub">{next.manifest.title}</span>
            </button>
          )}
        </BottomBar>
      }
    >
      <div className="score">
        {summary.scores
          .filter((s) => s.asked > 0)
          .map((s) => (
            <div key={s.step} data-score={s.step}>
              <span>{stepLabel(s.step, state)}</span>
              <span>
                {s.right} of {s.asked}
                {s.step === "main" ? " first try" : ""}
              </span>
            </div>
          ))}
      </div>

      {summary.misses.length > 0 && (
        <ol className="misses">
          {summary.misses.map((miss) => (
            <MissItem key={`${miss.step}/${miss.item}/${miss.q}`} miss={miss} />
          ))}
        </ol>
      )}

      <p className="pp-tag">How was it?</p>
      <div className="rate" role="group" aria-label="How was it?">
        {RATINGS.map((rating) => (
          <button
            key={rating}
            type="button"
            className="rate__btn"
            aria-pressed={state.rating === rating}
            onClick={() => {
              dispatch({ type: "rate", rating });
            }}
          >
            {RATING_LABEL[rating]}
          </button>
        ))}
      </div>

      {!notSaved && (
        <p className="note-sync">
          ↻ Saved on this phone. Sends next time the app is open with signal.
        </p>
      )}
    </SessionFrame>
  );
}
