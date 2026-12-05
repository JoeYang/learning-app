import { BottomBar } from "../components/BottomBar";
import { currentQuestion, recordOf } from "../session/machine";
import type { SessionAction, SessionState } from "../session/types";
import { SessionFrame } from "./SessionFrame";

const LETTERS = "abcdef";

/** The title of the top bar for a question step: where in the warm-up, the quiz or the check. */
function titleOf(state: SessionState): { title: string; place: string } {
  const { step, index } = state;
  if (step === "warmup") {
    return {
      title: "Warm-up",
      place: `${String(index + 1)} of ${String(state.warmup.length)}`,
    };
  }
  if (step === "check") {
    return {
      title: "Check",
      place: `${String(index + 1)} of ${String(state.check.length)}`,
    };
  }
  const total = state.manifest.questions?.length ?? 0;
  return {
    title: state.manifest.title,
    place: `${String(index + 1)} of ${String(total)}`,
  };
}

/**
 * One question of the warm-up, of a quiz or of the check. It is marked on the first tap: the
 * right answer and the why show at once, and there is no second try. The text of the question
 * is React text, never HTML. Skip counts as a miss; Next comes after the answer.
 */
export function QuestionStep({
  state,
  notSaved,
  dispatch,
}: {
  state: SessionState;
  notSaved: boolean;
  dispatch: (action: SessionAction) => void;
}) {
  const current = currentQuestion(state);
  if (current === null) return null;
  const { question } = current;
  const record = recordOf(state, current);
  const answered = record !== undefined;
  const { title, place } = titleOf(state);
  const last =
    state.step === "main"
      ? state.index + 1 === (state.manifest.questions?.length ?? 0)
      : state.step === "warmup"
        ? state.index + 1 === state.warmup.length
        : state.index + 1 === state.check.length;

  return (
    <SessionFrame
      state={state}
      title={title}
      place={place}
      notSaved={notSaved}
      bottom={
        <BottomBar>
          <button
            type="button"
            className="btn btn--ghost"
            disabled={answered}
            onClick={() => {
              dispatch({ type: "skip" });
            }}
          >
            Skip
          </button>
          <button
            type="button"
            className="btn"
            disabled={!answered}
            onClick={() => {
              dispatch({ type: "next" });
            }}
          >
            {last
              ? state.step === "warmup"
                ? "Start ›"
                : "Finish ›"
              : "Next ›"}
          </button>
        </BottomBar>
      }
    >
      <section className="question" data-question={question.id}>
        {state.step === "warmup" && (
          <p className="pp-tag question__from">From: {current.title}</p>
        )}
        <p className="question__prompt">{question.prompt}</p>
        <ol className="pp-choices pp-choices--stacked">
          {question.options.map((option, i) => {
            const chosen = record?.choice === i;
            const right = answered && i === question.answer;
            const classes = ["pp-choice"];
            if (right) classes.push("pp-choice--correct");
            if (answered && chosen && !right) classes.push("pp-choice--wrong");
            if (chosen) classes.push("pp-choice--selected");
            return (
              <li key={option + String(i)} className={classes.join(" ")}>
                <button
                  type="button"
                  className="choice"
                  disabled={answered}
                  data-choice={i}
                  onClick={() => {
                    dispatch({ type: "answer", q: question.id, choice: i });
                  }}
                >
                  <span className="pp-choice__letter">{LETTERS[i]}</span>
                  <span>
                    {option}
                    {right && <span className="pp-choice__mark"> ✓</span>}
                    {answered && chosen && !right && (
                      <span className="pp-choice__mark"> ✗</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {answered && (
          <div className="question__why" role="status">
            <p>
              <b>{record.correct ? "Right." : "Not quite."}</b> {question.why}
            </p>
          </div>
        )}
      </section>
    </SessionFrame>
  );
}
