import { useEffect, useState } from "react";
import { useServices } from "../services";
import type { SessionState } from "../session/types";
import { loadFinished } from "./finished";

/**
 * This phone's finished sessions, newest first: null while they are read. The rules (an empty
 * history when the store cannot list them) are `loadFinished`, tested in Vitest.
 */
export function useFinished(): readonly SessionState[] | null {
  const { store } = useServices();
  const [finished, setFinished] = useState<readonly SessionState[] | null>(
    null,
  );
  useEffect(() => {
    let heard = true;
    void loadFinished(store).then((list) => {
      if (heard) setFinished(list);
    });
    return () => {
      heard = false;
    };
  }, [store]);
  return finished;
}
