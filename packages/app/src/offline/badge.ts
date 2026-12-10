import type { SaveStatus } from "./types";

/** What the offline mark of one item shows. Pure, so that its words are tested without a page. */
export interface BadgeInput {
  /** The item's save status from the sync, or undefined before a round has looked at it. */
  readonly status: SaveStatus | undefined;
  /** The item was downloaded (it is among the downloads). */
  readonly downloaded: boolean;
  /** The item is the one that the session in progress began with: its file is kept for it. */
  readonly inSession: boolean;
  /** Whether the browser thinks it has a network. */
  readonly online: boolean;
}

export interface BadgeView {
  /** The words, or an empty string. */
  readonly text: string;
  /** The item is on the phone, so the words are drawn as good news. */
  readonly saved: boolean;
  /** Show Download: the item is not saved, and there is a network to download it from. */
  readonly download: boolean;
  /** Show Remove: the item is among the downloads. */
  readonly remove: boolean;
}

/**
 * The offline mark of an item (design 5.3): whether it can be played with no network, and the
 * button for it. Null before the first round has looked at the item.
 *
 * - Saved: `Saved for offline` with Remove when it was downloaded, or when nothing else keeps it;
 *   `Kept while its session is open` with no button when it is not a download and it is the item
 *   of the session in progress (Remove already dropped it from the downloads).
 * - `Saving…` with no button.
 * - Not saved: why (`Not saved: phone storage is full`, `Not saved: the download failed`), and
 *   `needs signal` when there is no network. Download when there is a network; Remove too when it
 *   is a download that did not come through, to cancel it.
 * - `Could not remove: try again` with Remove, whether there is a network or not.
 */
export function badgeView({
  status,
  downloaded,
  inSession,
  online,
}: BadgeInput): BadgeView | null {
  if (status === undefined) return null;
  switch (status.state) {
    case "saved": {
      const kept = !downloaded && inSession;
      return {
        text: kept ? "Kept while its session is open" : "Saved for offline",
        saved: true,
        download: false,
        remove: !kept,
      };
    }
    case "saving":
      return { text: "Saving…", saved: false, download: false, remove: false };
    case "remove-failed":
      return {
        text: "Could not remove: try again",
        saved: false,
        download: false,
        remove: true,
      };
    case "not-saved": {
      const why =
        status.reason === "storage-full"
          ? "Not saved: phone storage is full"
          : status.reason === "error"
            ? "Not saved: the download failed"
            : null;
      const text = [why, online ? null : "needs signal"]
        .filter((part) => part !== null)
        .join(" · ");
      return { text, saved: false, download: online, remove: downloaded };
    }
  }
}
