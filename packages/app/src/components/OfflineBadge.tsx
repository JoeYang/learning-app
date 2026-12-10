import type { Manifest } from "@joes-learning-app/schema";
import { useOnline, useSyncSnapshot } from "../offline/useSync";
import { useServices } from "../services";

/**
 * The offline mark of an item (design 5.3): whether it can be played with no network. It was on
 * the feed's cards until #35. No screen shows it now: #39 puts it on the items of the Library and
 * the topic page, with Download and Remove. Until then it is kept unused, with its styles, as the
 * only view of an item's save status and the only caller of `sync.download`.
 *
 * - `Saved for offline`, or `Saving…` while it is downloaded;
 * - `Not saved: phone storage is full`, or `Not saved: the download failed`;
 * - `needs signal` when the item is not saved and the phone has no network;
 * - a `Save` button when the item is not saved and there is a network.
 *
 * Nothing without an offline layer, or before the first sync round has looked at the item.
 */
export function OfflineBadge({ manifest }: { manifest: Manifest }) {
  const { offline } = useServices();
  const snapshot = useSyncSnapshot();
  const online = useOnline();
  if (offline === undefined || snapshot === null) return null;
  const status = snapshot.items[manifest.id];
  if (status === undefined) return null;

  const saved = status.state === "saved";
  const saving = status.state === "saving";
  let words: string | null = null;
  if (saved) words = "Saved for offline";
  else if (saving) words = "Saving…";
  else if (status.state === "remove-failed") {
    words = "Could not remove: try again";
  } else if (status.reason === "storage-full") {
    words = "Not saved: phone storage is full";
  } else if (status.reason === "error") {
    words = "Not saved: the download failed";
  }
  const needsSignal = !saved && !saving && !online;
  const text = [words, needsSignal ? "needs signal" : null]
    .filter((part) => part !== null)
    .join(" · ");
  const canSave = !saved && !saving && online;

  return (
    <div className="offline-badge">
      {text !== "" && (
        <p
          className={`offline-badge__text${saved ? " offline-badge__text--saved" : ""}`}
        >
          {text}
        </p>
      )}
      {canSave && (
        <button
          type="button"
          className="btn btn--ghost offline-badge__save"
          aria-label={`Save ${manifest.title} for offline`}
          onClick={() => {
            void offline.sync.download(manifest);
          }}
        >
          Save
        </button>
      )}
    </div>
  );
}
