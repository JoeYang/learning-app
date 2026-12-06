import type { Card } from "../feed/card";
import { startHash } from "../route";
import { OfflineBadge } from "./OfflineBadge";
import { Strip } from "./StepStrip";

/**
 * One card of the feed: the title, the minutes, the track and kind, the strip of the steps it
 * will have, and why it is there (Claude's reason, or "picked by the app"), and whether it can be
 * played with no network (`OfflineBadge`). Start opens the
 * session. When `disabled` (a session is in progress), Start is a disabled button, not a link.
 * Every text is shown as text.
 */
export function FeedCard({
  card,
  disabled,
}: {
  card: Card;
  disabled: boolean;
}) {
  const { manifest } = card;
  return (
    <li className="card" data-item={manifest.id}>
      <p className="pp-tag card__meta">
        {manifest.track} · {manifest.kind} · {card.minutes} min
      </p>
      <h3 className="card__title">{manifest.title}</h3>
      <Strip
        kind={manifest.kind}
        warmups={card.warmupCount}
        checks={card.checkCount}
        step={null}
        label={`Steps of ${manifest.title}`}
        minutes={manifest.minutes}
      />
      <p className="card__why">{card.why ?? "picked by the app"}</p>
      <div className="card__foot">
        <OfflineBadge manifest={manifest} />
        {disabled ? (
          <button
            type="button"
            className="btn card__start"
            disabled
            aria-label={`Start ${manifest.title}`}
          >
            Start
          </button>
        ) : (
          <a
            className="btn card__start"
            href={startHash(manifest.id)}
            aria-label={`Start ${manifest.title}`}
          >
            Start
          </a>
        )}
      </div>
    </li>
  );
}
