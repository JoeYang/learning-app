import { useEffect, useState } from "react";
import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";
import type { StorageInfo } from "../offline/create-offline";
import { removeAllNote, type RemoveAllNote } from "../offline/remove-note";
import { useSyncSnapshot } from "../offline/useSync";
import { useServices } from "../services";
import { appVersion } from "../version";

const MB = 1024 * 1024;

/** Bytes as megabytes, one decimal. */
const megabytes = (bytes: number): string => `${(bytes / MB).toFixed(1)} MB`;

/** What the phone says about keeping the storage, in words. */
function storageWords(info: StorageInfo): string {
  if (!info.supported)
    return "This browser cannot say whether it keeps the app's data.";
  const kept =
    info.persisted === null
      ? "The phone has not said whether it keeps the app's data."
      : info.persisted
        ? "The phone promised to keep the app's data."
        : "The phone may clear the app's data when it needs room.";
  return info.usage !== null && info.quota !== null
    ? `${kept} ${megabytes(info.usage)} used of ${megabytes(info.quota)}.`
    : kept;
}

/** What Remove all saved items answered: nothing yet, it is working, or its words. */
type Removal = "idle" | "working" | RemoveAllNote;

/**
 * The settings screen: the app version, and whether the phone promised to keep the saved data,
 * with how much room it has used. Next to the storage figure, Remove all saved items takes every
 * saved item off the phone (`sync.removeAll`); the answers that wait to be sent stay. Nothing is
 * saved by itself: an item is saved when Download is tapped on it.
 */
export function Settings() {
  const { offline } = useServices();
  const snapshot = useSyncSnapshot();
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [removal, setRemoval] = useState<Removal>("idle");
  // Counts the removals, so that the figure is read again after each one.
  const [removed, setRemoved] = useState(0);

  useEffect(() => {
    let live = true;
    void offline?.storage().then((next) => {
      if (live) setInfo(next);
    });
    return () => {
      live = false;
    };
  }, [offline, snapshot?.lastSyncedAt, removed]);

  return (
    <Screen title="Settings" bottom={<TabBar current="home" />}>
      <h1 className="pp-h pp-h--1">Settings</h1>
      <section className="setting">
        <h2 className="track__name">App version</h2>
        <p className="setting__help" data-testid="app-version">
          {appVersion}
        </p>
      </section>
      <section className="setting">
        <h2 className="track__name">Storage</h2>
        <p className="setting__help">
          {info === null ? "Checking…" : storageWords(info)}
        </p>
        <button
          type="button"
          className="btn btn--ghost"
          disabled={offline === undefined || removal === "working"}
          onClick={() => {
            setRemoval("working");
            void offline?.sync.removeAll().then((result) => {
              setRemoval(removeAllNote(result));
              setRemoved((count) => count + 1);
            });
          }}
        >
          Remove all saved items
        </button>
        {typeof removal === "object" && (
          <p
            className={removal.ok ? "setting__help" : "notice notice--warn"}
            role={removal.ok ? "status" : "alert"}
          >
            {removal.text}
          </p>
        )}
      </section>
    </Screen>
  );
}
