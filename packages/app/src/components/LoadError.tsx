import type { ContentError } from "../content/source";

/**
 * What a failed fetch shows: its words, and what the person can do. A signed-out answer links
 * to the login page. A file that is too big will not be smaller the next time, so it has no Retry.
 */
export function LoadError({
  error,
  onRetry,
}: {
  error: ContentError;
  onRetry: () => void;
}) {
  return (
    <div className="notice notice--error" role="alert">
      <p>{error.message}</p>
      <div className="notice__actions">
        {error.kind === "signed-out" && (
          <a className="btn" href="/login.html">
            Sign in
          </a>
        )}
        {error.kind !== "too-big" && (
          <button type="button" className="btn btn--ghost" onClick={onRetry}>
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
