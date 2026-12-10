import { CopyNote } from "../components/CopyNote";
import { LoadError } from "../components/LoadError";
import { OfflineBadge } from "../components/OfflineBadge";
import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";
import { useCatalog } from "../catalog/useCatalog";
import { libraryHash } from "../route";
import { itemTag } from "../topics/item-link";
import { pageTitle, topicPageView } from "../topics/topic-page";
import type { ItemLink, TopicPage as Page } from "../topics/views";

/** A tick for what is done. The words beside it say it for a screen reader. */
function Tick({ done }: { done: boolean }) {
  return (
    <span className="tick" aria-hidden="true">
      {done ? "✓" : ""}
    </span>
  );
}

/**
 * One item of a phase: its tick, title, kind, minutes and state, its offline mark (Download or
 * Remove), and how to open it.
 */
function ItemRow({ link }: { link: ItemLink }) {
  const { manifest, done } = link.item;
  return (
    <li className="shelf__item" data-item={manifest.id}>
      <Tick done={done} />
      <div className="shelf__text">
        <p className="shelf__title">{manifest.title}</p>
        <p className="shelf__meta">
          {manifest.kind} · {manifest.minutes} min ·{" "}
          <span className="pp-tag">{itemTag(link.item)}</span>
        </p>
        <OfflineBadge manifest={manifest} />
      </div>
      <a
        className="btn btn--ghost"
        href={link.href}
        aria-label={`${link.action} ${manifest.title}`}
      >
        {link.action}
      </a>
    </li>
  );
}

/** The topic: its summary, done of total, Continue (or why there is none), and its phases. */
function TopicBody({ page }: { page: Page }) {
  const { topic, next } = page;
  return (
    <>
      <CopyNote fromCopy={page.fromCopy} />
      <p className="topic__summary">{topic.topic.summary}</p>
      {page.count !== null && <p className="topic__count">{page.count}</p>}
      {next !== null ? (
        <a className="btn btn--stack topic__continue" href={next.href}>
          Continue
          <span className="btn__sub">{next.item.manifest.title}</span>
        </a>
      ) : (
        <p className="notice">{page.instead}</p>
      )}
      {page.missing !== null && (
        <p className="notice notice--warn">{page.missing}</p>
      )}
      {page.phases.map((phase, place) => (
        <section key={place} className="phase" aria-label={phase.title}>
          <h2 className="track__name phase__title">{phase.title}</h2>
          <p className="shelf__meta phase__count">
            {phase.done === phase.total && <span aria-hidden="true">✓ </span>}
            {phase.done} of {phase.total} done
          </p>
          <ol className="shelf">
            {phase.items.map((link) => (
              <ItemRow key={link.item.manifest.id} link={link} />
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}

/**
 * `#/topic/<id>`: one topic of the Library, from the catalog hook (`topicPageView`). Its
 * summary, Continue (the half-finished item, else the first not done, in phase order), and its
 * phases with their ticks and items in order, each of which can be opened. Loading, a failed
 * route (with Retry), the copy on the phone and a topic the catalog does not have each say so.
 * A link at the top goes back to the Library in every state.
 */
export function TopicPage({ id }: { id: string }) {
  const { data, retry } = useCatalog();
  const view = topicPageView(data, id);
  return (
    <Screen title={pageTitle(view)} bottom={<TabBar current="library" />}>
      {/* The Home Screen app on the iPhone has no back button of its own. */}
      <a
        className="back-link"
        href={libraryHash()}
        aria-label="Back to the Library"
      >
        <span aria-hidden="true">‹ </span>Library
      </a>
      <h1 className="pp-h pp-h--1">{pageTitle(view)}</h1>
      {view.status === "loading" && <p className="notice">Loading…</p>}
      {view.status === "failed" && (
        <LoadError error={view.error} onRetry={retry} />
      )}
      {view.status === "unknown" && (
        <div className="notice notice--error" role="alert">
          <p>The Library has no topic “{view.id}”.</p>
          <div className="notice__actions">
            <a className="btn" href={libraryHash()}>
              Library
            </a>
          </div>
        </div>
      )}
      {view.status === "ready" && <TopicBody page={view} />}
    </Screen>
  );
}
