import { Screen } from "../components/Screen";
import { homeHash } from "../route";
import { useSession } from "../session/useSession";
import { DoneScreen } from "./DoneScreen";
import { MainStep } from "./MainStep";
import { QuestionStep } from "./QuestionStep";

/** The session on screen: it picks the screen of the step the session is at. */
export function Session() {
  const view = useSession();
  if (view.status === "loading") {
    return (
      <Screen title="Study">
        <p className="notice">Loading…</p>
      </Screen>
    );
  }
  if (view.status === "none") {
    return (
      <Screen title="Study">
        {view.note !== null && (
          <p className="notice notice--warn" role="status">
            {view.note}
          </p>
        )}
        <p>No session in progress</p>
        <a className="btn" href={homeHash()}>
          Home
        </a>
      </Screen>
    );
  }
  const { state, notSaved, dispatch, leave } = view;
  const { manifest } = state;
  if (state.step === "done") {
    return (
      <DoneScreen
        state={state}
        notSaved={notSaved}
        dispatch={dispatch}
        leave={leave}
      />
    );
  }
  if (
    state.step === "warmup" ||
    state.step === "check" ||
    manifest.kind === "quiz"
  ) {
    return (
      <QuestionStep state={state} notSaved={notSaved} dispatch={dispatch} />
    );
  }
  return (
    <MainStep
      state={state}
      manifest={manifest}
      notSaved={notSaved}
      dispatch={dispatch}
    />
  );
}
