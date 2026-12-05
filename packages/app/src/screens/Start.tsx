import { useEffect, useRef, useState } from "react";
import { LoadError } from "../components/LoadError";
import { Screen } from "../components/Screen";
import type { ContentError } from "../content/source";
import { homeHash, sessionHash } from "../route";
import { useServices } from "../services";
import { startSession } from "../session/start";

/**
 * `#/start/<item>`: builds the session of an item from the feed and the index, saves it, and
 * replaces the address with `#/session`, so that a reload of the page does not start it again.
 * A failure shows its words with Retry; an unknown item says so, with a way home.
 */
export function Start({ item }: { item: string }) {
  const services = useServices();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<ContentError | null>(null);
  // Strict mode runs an effect twice: one start for each try, not two.
  const started = useRef("");

  useEffect(() => {
    const key = `${item}/${String(attempt)}`;
    if (started.current === key) return;
    started.current = key;
    void startSession(services, item).then((result) => {
      if (result.ok) {
        window.location.replace(sessionHash());
      } else {
        setError(result.error);
      }
    });
  }, [services, item, attempt]);

  return (
    <Screen title="Study">
      {error === null && <p className="notice">Starting…</p>}
      {error?.kind === "not-found" && (
        <div className="notice notice--error" role="alert">
          <p>{error.message}</p>
          <div className="notice__actions">
            <a className="btn" href={homeHash()}>
              Home
            </a>
          </div>
        </div>
      )}
      {error !== null && error.kind !== "not-found" && (
        <LoadError
          error={error}
          onRetry={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        />
      )}
    </Screen>
  );
}
