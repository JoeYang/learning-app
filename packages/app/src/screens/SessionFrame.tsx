import type { ReactNode } from "react";
import { Screen } from "../components/Screen";
import { StepStrip } from "../components/StepStrip";
import type { SessionState } from "../session/types";
import { homeHash } from "../route";

/**
 * The frame of a screen of a session: the top bar with its title, how far through the person is
 * and a close button, then the step strip, a note when the session is not being kept, the body,
 * and the bottom bar. Closing goes Home and keeps the session: Home offers to resume it.
 */
export function SessionFrame({
  state,
  title,
  place,
  notSaved,
  bottom,
  flush,
  children,
}: {
  state: SessionState;
  title: string;
  /** What the top bar says on the right of the title, such as `4 of 12`. */
  place?: string | undefined;
  notSaved: boolean;
  bottom: ReactNode;
  flush?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <Screen
      title={title}
      right={
        <>
          {place !== undefined && <span>{place}</span>}
          <a className="icon-btn" href={homeHash()} aria-label="Close">
            <span aria-hidden="true">✕</span>
          </a>
        </>
      }
      strip={<StepStrip state={state} />}
      bottom={bottom}
      flush={flush ?? false}
    >
      {notSaved && (
        <p className="notice notice--warn" role="status">
          This session is not saved on this phone. If you close the page, it is
          lost.
        </p>
      )}
      {children}
    </Screen>
  );
}
