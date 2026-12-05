import { useEffect, useState } from "react";
import { Screen } from "../components/Screen";
import { TabBar } from "../components/TabBar";
import type { StorageInfo } from "../offline/create-offline";
import { readSettings } from "../offline/settings";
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

/**
 * The settings screen: the one switch of the offline layer. With auto-save on, each open with
 * signal saves the top 3 sessions; with it off, each card has a Save button instead. It also
 * says whether the phone promised to keep the saved data.
 */
export function Settings() {
  const { offline } = useServices();
  const snapshot = useSyncSnapshot();
  const [on, setOn] = useState(() => readSettings().autoSave);
  const [info, setInfo] = useState<StorageInfo | null>(null);

  useEffect(() => {
    let live = true;
    void offline?.storage().then((next) => {
      if (live) setInfo(next);
    });
    return () => {
      live = false;
    };
  }, [offline, snapshot?.lastSyncedAt]);

  return (
    <Screen title="Settings" bottom={<TabBar current="today" />}>
      <h1 className="pp-h pp-h--1">Settings</h1>
      <section className="setting">
        <label className="setting__row">
          <input
            type="checkbox"
            role="switch"
            checked={on}
            disabled={offline === undefined}
            onChange={(event) => {
              const next = event.target.checked;
              setOn(next);
              void offline?.setAutoSave(next);
            }}
          />
          <span>Save the top 3 sessions each time the app opens</span>
        </label>
        <p className="setting__help">
          {on
            ? "When the app opens with signal, it saves the next 3 sessions and their warm-up questions, so they play with no signal."
            : "Nothing is saved by itself. Each card has a Save button."}
        </p>
      </section>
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
      </section>
    </Screen>
  );
}
