import { useEffect, useState } from "react";
import { todayCards } from "../feed/today";
import { useTodayData } from "../feed/useTodayData";
import { useServices } from "../services";

/**
 * Today's list, beside the session and look screens on a wide screen (Figure 2). It is for
 * looking: it holds no button, no link, no step strip and no alert, so it never takes a tap
 * from the session, and it renders nothing when anything fails to load. The feed, the index
 * and the history load once, when it appears. The item that is playing is marked: `item` when
 * the screen names one, else the item of the current session.
 */
export function TodayAside({ item }: { item?: string }) {
  const services = useServices();
  const { data } = useTodayData();
  const [playing, setPlaying] = useState<string | null>(item ?? null);

  useEffect(() => {
    if (item !== undefined) return;
    const gone = new AbortController();
    void (async () => {
      try {
        const loaded = await (await services.store).loadCurrent();
        if (!gone.signal.aborted) {
          setPlaying(loaded.state?.manifest.id ?? null);
        }
      } catch {
        // The mark is a nicety: without it the list still shows.
      }
    })();
    return () => {
      gone.abort();
    };
  }, [services, item]);

  if (data.status !== "ready") return null;
  const cards = todayCards(data.feed, data.index, data.finished);
  const current = item ?? playing;
  return (
    <aside className="aside" aria-label="Today">
      <p className="pp-tag">Today</p>
      <ol className="aside__list">
        {cards.map((card) => (
          <li
            key={card.manifest.id}
            className="aside__item"
            aria-current={card.manifest.id === current ? "true" : undefined}
          >
            <span className="aside__title">{card.manifest.title}</span>
            <span className="aside__meta">
              {card.minutes} min
              {card.manifest.id === current ? " · playing" : ""}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
