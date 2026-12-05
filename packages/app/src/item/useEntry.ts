import { useCallback, useEffect, useState } from "react";
import {
  ContentError,
  type ContentSource,
  type EntryManifest,
} from "../content/source";

export type EntryState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly blob: Blob }
  | { readonly status: "error"; readonly error: ContentError };

/** Whatever a source threw, as a ContentError that a screen can show. */
function asContentError(error: unknown): ContentError {
  return error instanceof ContentError
    ? error
    : new ContentError("status", "The file could not be loaded.", {
        cause: error,
      });
}

/**
 * Fetches the entry file of an item. `retry` fetches it again after a failure. A fetch that is
 * not wanted any more (the screen went, or the person tapped Retry) is not heard.
 */
export function useEntry(
  source: ContentSource,
  manifest: EntryManifest,
): { state: EntryState; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const key = `${manifest.id}/${String(manifest.version)}/${String(attempt)}`;
  const [result, setResult] = useState<{
    key: string;
    state: EntryState;
  } | null>(null);

  useEffect(() => {
    let wanted = true;
    source.entry(manifest).then(
      (blob) => {
        if (wanted) setResult({ key, state: { status: "ready", blob } });
      },
      (error: unknown) => {
        if (wanted) {
          setResult({
            key,
            state: { status: "error", error: asContentError(error) },
          });
        }
      },
    );
    return () => {
      wanted = false;
    };
  }, [source, manifest, key]);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);
  const state: EntryState =
    result?.key === key ? result.state : { status: "loading" };
  return { state, retry };
}
