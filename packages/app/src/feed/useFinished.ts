import { useEffect, useState } from "react";
import { useServices } from "../services";
import type { SessionState } from "../session/types";

/**
 * This phone's finished sessions, newest first: null while they are read. A store that cannot
 * list them gives an empty history and no error, as `useTodayData` does.
 */
export function useFinished(): readonly SessionState[] | null {
  const services = useServices();
  const [finished, setFinished] = useState<readonly SessionState[] | null>(
    null,
  );
  useEffect(() => {
    let heard = true;
    void (async () => (await services.store).listFinished())()
      .catch((): readonly SessionState[] => [])
      .then((list) => {
        if (heard) setFinished(list);
      });
    return () => {
      heard = false;
    };
  }, [services]);
  return finished;
}
