import { CopyNote } from "../components/CopyNote";
import { LoadError } from "../components/LoadError";
import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";
import { useCatalog } from "../feed/useCatalog";
import { startHash, topicHash } from "../route";
import { countOf, foldLabel, libraryView, tagOf } from "../topics/library";
import type { CatalogItem, CatalogTopic } from "../topics/types";
import { useScreen } from "../topics/useScreen";

/** One topic: its title, summary, done of total and state, and Open to its page. */
function TopicCard({ topic }: { topic: CatalogTopic }) {
  const { id, title, summary } = topic.topic;
  const tag = tagOf(topic);
  return (
    <li className="shelf__item" data-topic={id}>
      <div className="shelf__text">
        <p className="shelf__title">{title}</p>
        <p className="shelf__meta">{summary}</p>
        <p className="shelf__meta">
          {countOf(topic)}
          {tag !== null && (
            <>
              {" · "}
              <span className="pp-tag">{tag}</span>
            </>
          )}
        </p>
      </div>
      <a
        className="btn btn--ghost"
        href={topicHash(id)}
        aria-label={`Open ${title}`}
      >
        Open
      </a>
    </li>
  );
}

/** One item in no topic: its title, kind, minutes and whether it is done, and Start. */
function OtherItem({ item }: { item: CatalogItem }) {
  const { manifest } = item;
  return (
    <li className="shelf__item" data-item={manifest.id}>
      <div className="shelf__text">
        <p className="shelf__title">{manifest.title}</p>
        <p className="shelf__meta">
          {manifest.kind} · {manifest.minutes} min ·{" "}
          <span className="pp-tag">{item.done ? "done" : "new"}</span>
        </p>
      </div>
      <a
        className="btn btn--ghost"
        href={startHash(manifest.id)}
        aria-label={`Start ${manifest.title}`}
      >
        Start
      </a>
    </li>
  );
}

/**
 * The Library, from the catalog hook (`libraryView`): the topics made for this screen with
 * their done of total, finished last; the other screen's topics folded under its name (they
 * can still be opened); and the items in no topic under "Other", each with Start. Each topic
 * opens its page. Loading, a failed route (with Retry and no part of the catalog), the copy on
 * the phone and an empty Library each say so.
 */
export function Library() {
  const { data, retry } = useCatalog();
  const view = libraryView(data, useScreen());
  return (
    <Screen title="Library" bottom={<TabBar current="library" />}>
      <h1 className="pp-h pp-h--1">Library</h1>
      {view.status === "loading" && <p className="notice">Loading…</p>}
      {view.status === "failed" && (
        <LoadError error={view.error} onRetry={retry} />
      )}
      {view.status === "ready" && (
        <>
          <CopyNote fromCopy={view.fromCopy} />
          {view.empty && <p className="notice">Nothing in the Library yet.</p>}
          {view.topics.length > 0 && (
            <ul className="shelf shelf--tiles" aria-label="Topics">
              {view.topics.map((t) => (
                <TopicCard key={t.topic.id} topic={t} />
              ))}
            </ul>
          )}
          {view.folded.topics.length > 0 && (
            <details className="later fold">
              <summary>{foldLabel(view.folded)}</summary>
              <ul className="shelf shelf--tiles">
                {view.folded.topics.map((t) => (
                  <TopicCard key={t.topic.id} topic={t} />
                ))}
              </ul>
            </details>
          )}
          {view.other.length > 0 && (
            <section className="track" aria-label="Other">
              <h2 className="track__name">Other</h2>
              <ul className="shelf shelf--tiles">
                {view.other.map((item) => (
                  <OtherItem key={item.manifest.id} item={item} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </Screen>
  );
}
