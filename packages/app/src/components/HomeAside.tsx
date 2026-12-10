import { useCatalog } from "../catalog/useCatalog";
import { homeView } from "../topics/home";
import { homeAsideOf } from "../topics/home-aside";
import { useScreen } from "../topics/useScreen";

/**
 * Home's list, beside the session and look screens on a wide screen (Figure 2): the topics in
 * progress, from the catalog hook (`homeAsideOf`). It is for looking: it holds no button, no
 * link, no step strip and no alert, so it never takes a tap from the session, and it renders
 * nothing while the catalog loads or when a route fails. The catalog loads once, when it
 * appears. The topic that holds the item playing is marked: `item` when the screen names one,
 * else the half-finished item of the current session, as the catalog has it.
 */
export function HomeAside({ item }: { item?: string }) {
  const { data } = useCatalog();
  const screen = useScreen();
  const topics = homeAsideOf(homeView(data, screen, null), item);
  if (topics === null) return null;
  return (
    <aside className="aside" aria-label="Home">
      <p className="pp-tag">Home</p>
      {topics.length === 0 && (
        <p className="aside__meta">Nothing in progress.</p>
      )}
      <ol className="aside__list">
        {topics.map((topic) => (
          <li
            key={topic.id}
            className="aside__item"
            aria-current={topic.playing ? "true" : undefined}
          >
            <span className="aside__title">{topic.title}</span>
            <span className="aside__meta">
              {topic.count}
              {topic.playing ? " · playing" : ""}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
