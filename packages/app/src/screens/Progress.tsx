import { LoadError } from "../components/LoadError";
import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";
import { progressOf } from "../feed/progress";
import { useTodayData } from "../feed/useTodayData";

const RATING_LABEL = {
  "too-easy": "too easy",
  "about-right": "about right",
  "too-hard": "too hard",
} as const;

const STEP_LABEL = { warmup: "warm-up", main: "main", check: "check" } as const;

/**
 * The progress screen: what this phone has finished. The sessions and minutes, the items done
 * of the live items for each track, and the scores of the last ten sessions. The history is
 * kept on this phone only, and the screen says so. A failure of the feed or the index shows
 * Retry; a failure of the history counts as an empty history.
 */
export function Progress() {
  const { data, retry } = useTodayData();
  const progress =
    data.status === "ready" ? progressOf(data.finished, data.index) : null;
  return (
    <Screen title="Progress" bottom={<TabBar current="progress" />}>
      <h1 className="pp-h pp-h--1">Progress</h1>
      {data.status === "loading" && <p className="notice">Loading…</p>}
      {data.status === "failed" && (
        <LoadError error={data.error} onRetry={retry} />
      )}
      {progress !== null && progress.sessions === 0 && (
        <p className="notice">
          Nothing yet. Finish a session and it shows here.
        </p>
      )}
      {progress !== null && progress.sessions > 0 && (
        <>
          <p className="progress__total">
            {progress.sessions}{" "}
            {progress.sessions === 1 ? "session" : "sessions"} ·{" "}
            {progress.minutes} min
          </p>
          <ul className="shelf" aria-label="Tracks">
            {progress.tracks.map((t) => (
              <li key={t.track} className="shelf__item">
                <p className="shelf__title">{t.track}</p>
                <p className="shelf__meta">
                  {t.done} of {t.total} done
                </p>
              </li>
            ))}
          </ul>
          <h2 className="track__name">Recent</h2>
          <ol className="shelf" aria-label="Recent sessions">
            {progress.recent.map((r) => (
              <li key={r.id} className="shelf__item">
                <div className="shelf__text">
                  <p className="shelf__title">{r.title}</p>
                  <p className="shelf__meta">
                    {r.scores
                      .map(
                        (s) =>
                          `${STEP_LABEL[s.step]} ${String(s.right)} of ${String(s.asked)}`,
                      )
                      .join(" · ")}
                    {r.rating === null ? "" : ` · ${RATING_LABEL[r.rating]}`}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="note-sync">on this phone</p>
    </Screen>
  );
}
