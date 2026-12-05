import { statusLine } from "../offline/status";
import { useSyncSnapshot } from "../offline/useSync";
import { useServices } from "../services";

/**
 * The line under the title of the feed: when the app last synced, and how many answers wait
 * (`Synced 08:12 · 3 waiting`). Nothing without an offline layer.
 */
export function SyncStatus() {
  const { now } = useServices();
  const snapshot = useSyncSnapshot();
  if (snapshot === null) return null;
  return <p className="sync-status">{statusLine(snapshot, now())}</p>;
}
