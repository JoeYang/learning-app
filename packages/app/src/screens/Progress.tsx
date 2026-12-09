import { LoadError } from "../components/LoadError";
import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";
import { progressView, topicKey, type ProgressSummary } from "../feed/progress";
import { useCatalog } from "../feed/useCatalog";
import { useFinished } from "../feed/useFinished";

const RATING_LABEL = {
  "too-easy": "too easy",
  "about-right": "about right",
  "too-hard": "too hard",
} as const;

const STEP_LABEL = { main: "main", check: "check" } as const;

/**
 * The progress screen, on the topic model. Each topic says how many of its items are done, as
 * the server counts them (and the done events waiting in this phone's outbox), so every device
 * agrees; the items in no topic are "Other". The sessions, minutes, scores and ratings are this
 * phone's own finished sessions, without those from before the latest reset of their topic.
 * A failed route shows the hook's error with Retry, and a catalog that is the last fetched copy
 * says so.
 */
export function Progress() {
  const { data, retry } = useCatalog();
  const finished = useFinished();
  const view = progressView(data, finished);
  return (
    <Screen title="Progress" bottom={<TabBar current="progress" />}>
      <h1 className="pp-h pp-h--1">Progress</h1>
      {view.status === "loading" && <p className="notice">Loading…</p>}
      {view.status === "failed" && (
        <LoadError error={view.error} onRetry={retry} />
      )}
      {view.status === "ready" && (
        <>
          {view.fromCopy && (
            <p className="notice notice--warn" role="status">
              Showing the last copy saved on this phone. The done counts may be
              out of date.
            </p>
          )}
          <Summary progress={view.progress} />
          <p className="note-sync">
            Done counts are from the server. Scores and ratings are from this
            phone.
          </p>
        </>
      )}
    </Screen>
  );
}

function Summary({ progress }: { progress: ProgressSummary }) {
  return (
    <>
      {progress.topics.length === 0 ? (
        <p className="notice">No topics yet.</p>
      ) : (
        <ul className="shelf" aria-label="Topics">
          {progress.topics.map((t) => (
            <li key={topicKey(t)} className="shelf__item">
              <p className="shelf__title">{t.title}</p>
              <p className="shelf__meta">
                {t.done} of {t.total} done
              </p>
            </li>
          ))}
        </ul>
      )}
      {progress.sessions === 0 ? (
        <p className="notice">
          Nothing yet. Finish a session and it shows here.
        </p>
      ) : (
        <>
          <p className="progress__total">
            {progress.sessions}{" "}
            {progress.sessions === 1 ? "session" : "sessions"} ·{" "}
            {progress.minutes} min
          </p>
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
    </>
  );
}
