import type { Manifest } from "@joes-learning-app/schema";
import { badgeView } from "../offline/badge";
import { useOnline, useSyncSnapshot } from "../offline/useSync";
import { useServices } from "../services";

/**
 * The offline mark of an item (design 5.3), on the items of the topic page and of the Library:
 * whether it can be played with no network, with the button for it (the words are `badgeView`'s).
 *
 * - `Saved for offline` with Remove, or `Kept while its session is open` with none;
 * - `Saving…` while it is downloaded;
 * - `Not saved: phone storage is full`, or `Not saved: the download failed`, and `needs signal`
 *   when the phone has no network, with Download when it has one;
 * - `Could not remove: try again` with Remove.
 *
 * Download keeps the item among the downloads and saves it now (`sync.download`); Remove takes it
 * off the phone, and never touches the answers that wait (`sync.remove`).
 *
 * Nothing without an offline layer, or before the first sync round has looked at the item.
 */
export function OfflineBadge({ manifest }: { manifest: Manifest }) {
  const { offline } = useServices();
  const snapshot = useSyncSnapshot();
  const online = useOnline();
  if (offline === undefined || snapshot === null) return null;
  const view = badgeView({
    status: snapshot.items[manifest.id],
    downloaded: snapshot.downloaded.includes(manifest.id),
    inSession: snapshot.session === manifest.id,
    online,
  });
  if (view === null) return null;

  return (
    <div className="offline-badge">
      {view.text !== "" && (
        <p
          className={`offline-badge__text${view.saved ? " offline-badge__text--saved" : ""}`}
        >
          {view.text}
        </p>
      )}
      {view.download && (
        <button
          type="button"
          className="btn btn--ghost offline-badge__button"
          aria-label={`Download ${manifest.title} for offline`}
          onClick={() => {
            void offline.sync.download(manifest);
          }}
        >
          Download
        </button>
      )}
      {view.remove && (
        <button
          type="button"
          className="btn btn--ghost offline-badge__button"
          aria-label={`Remove ${manifest.title} from this phone`}
          onClick={() => {
            void offline.sync.remove(manifest);
          }}
        >
          Remove
        </button>
      )}
    </div>
  );
}
