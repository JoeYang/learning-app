import { LoadError } from "../components/LoadError";
import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";
import { useTodayData } from "../feed/useTodayData";
import { startHash } from "../route";

/**
 * The library: every live item, grouped by track, oldest published first. Each says whether it
 * was finished on this phone (done) or not (new), and has a Start. A failure of the feed or
 * the index shows Retry; a failure of the history counts as an empty history.
 */
export function Library() {
  const { data, retry } = useTodayData();
  const tracks: { track: string; items: Item[] }[] = [];
  if (data.status === "ready") {
    const done = new Set(data.finished.map((s) => s.manifest.id));
    const items = [...data.index.items].sort(
      (a, b) =>
        Date.parse(a.publishedAt) - Date.parse(b.publishedAt) ||
        a.manifest.id.localeCompare(b.manifest.id),
    );
    for (const { manifest } of items) {
      let group = tracks.find((t) => t.track === manifest.track);
      if (group === undefined) {
        group = { track: manifest.track, items: [] };
        tracks.push(group);
      }
      group.items.push({
        id: manifest.id,
        title: manifest.title,
        kind: manifest.kind,
        minutes: manifest.minutes,
        done: done.has(manifest.id),
      });
    }
  }
  return (
    <Screen title="Library" bottom={<TabBar current="library" />}>
      <h1 className="pp-h pp-h--1">Library</h1>
      {data.status === "loading" && <p className="notice">Loading…</p>}
      {data.status === "failed" && (
        <LoadError error={data.error} onRetry={retry} />
      )}
      {tracks.map(({ track, items }) => (
        <section key={track} className="track" aria-label={track}>
          <h2 className="track__name">{track}</h2>
          <ul className="shelf shelf--tiles">
            {items.map((item) => (
              <li key={item.id} className="shelf__item" data-item={item.id}>
                <div className="shelf__text">
                  <p className="shelf__title">{item.title}</p>
                  <p className="shelf__meta">
                    {item.kind} · {item.minutes} min ·{" "}
                    <span className="pp-tag">{item.done ? "done" : "new"}</span>
                  </p>
                </div>
                <a
                  className="btn btn--ghost"
                  href={startHash(item.id)}
                  aria-label={`Start ${item.title}`}
                >
                  Start
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Screen>
  );
}

interface Item {
  readonly id: string;
  readonly title: string;
  readonly kind: string;
  readonly minutes: number;
  readonly done: boolean;
}
