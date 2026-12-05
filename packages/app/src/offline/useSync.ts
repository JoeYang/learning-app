import { useSyncExternalStore } from "react";
import { useServices } from "../services";
import type { SyncSnapshot } from "./sync";

const never = (): (() => void) => () => undefined;

/** What the sync has published (the status line, each card's save status), or null with no offline layer. */
export function useSyncSnapshot(): SyncSnapshot | null {
  const { offline } = useServices();
  return useSyncExternalStore(
    (listener) => offline?.sync.subscribe(listener) ?? never(),
    () => offline?.sync.snapshot() ?? null,
  );
}

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Whether the browser thinks it has a network. It changes when the phone goes on or off. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine);
}
