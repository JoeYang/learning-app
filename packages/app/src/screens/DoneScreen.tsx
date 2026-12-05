import { BottomBar } from "../components/BottomBar";
import { homeHash } from "../route";
import type { SessionAction, SessionState } from "../session/types";
import { SessionFrame } from "./SessionFrame";

/** The done screen. Its score, its misses and its rating come next. */
export function DoneScreen({
  state,
  notSaved,
  leave,
}: {
  state: SessionState;
  notSaved: boolean;
  dispatch: (action: SessionAction) => void;
  leave: () => Promise<void>;
}) {
  return (
    <SessionFrame
      state={state}
      title="Done"
      notSaved={notSaved}
      bottom={
        <BottomBar>
          <a
            className="btn"
            href={homeHash()}
            onClick={() => {
              void leave();
            }}
          >
            Home
          </a>
        </BottomBar>
      }
    >
      <h1 className="pp-h pp-h--2">Done</h1>
    </SessionFrame>
  );
}
