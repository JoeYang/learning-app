import type { RemoveAllResult } from "./sync";

/** What Settings says after Remove all saved items: whether it worked, and the words. */
export interface RemoveAllNote {
  readonly ok: boolean;
  readonly text: string;
}

const KEPT = " The answers that wait to be sent are kept.";

/**
 * The words after Remove all saved items. Pure. A file that stays because its session is in
 * progress is said, so that "every saved item" is never a claim that the open session's file is
 * gone; and that the answers that wait are kept, in every case.
 */
export function removeAllNote({
  worked,
  keptForSession,
}: RemoveAllResult): RemoveAllNote {
  if (!worked) {
    return {
      ok: false,
      text: `Could not remove every saved item. Try again.${KEPT}`,
    };
  }
  return {
    ok: true,
    text: keptForSession
      ? `Every saved item was removed from this phone, except one that is kept while its session is open.${KEPT}`
      : `Every saved item was removed from this phone.${KEPT}`,
  };
}
