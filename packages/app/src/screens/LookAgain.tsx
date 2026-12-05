import { useEffect, useState } from "react";
import type { Manifest } from "@joes-learning-app/schema";
import { BottomBar } from "../components/BottomBar";
import { LoadError } from "../components/LoadError";
import { Screen } from "../components/Screen";
import { ContentError, type EntryManifest } from "../content/source";
import { ItemFrame } from "../item/ItemFrame";
import { useEntry } from "../item/useEntry";
import { sessionHash } from "../route";
import { useServices } from "../services";
import { appliedTheme } from "../theme";
import { themeEnv } from "../themeEnv";

type Found =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly manifest: Manifest }
  | { readonly status: "error"; readonly error: ContentError };

/** Back to the done screen: one step back in the history, or to the session when there is none. */
function goBack() {
  if (window.history.length > 1) window.history.back();
  else window.location.hash = sessionHash();
}

/** The frame of an item that is opened at a slide. What it posts is not heard. */
function LookFrame({
  manifest,
  slide,
}: {
  manifest: EntryManifest;
  slide: number;
}) {
  const { source } = useServices();
  const { state: entry, retry } = useEntry(source, manifest);
  const [theme] = useState(() => appliedTheme(themeEnv));
  if (entry.status === "loading") return <p className="notice">Loading…</p>;
  if (entry.status === "error") {
    return <LoadError error={entry.error} onRetry={retry} />;
  }
  return (
    <ItemFrame
      entry={entry.blob}
      manifest={manifest}
      at={slide}
      theme={theme}
      onMessage={() => undefined}
    />
  );
}

/**
 * `#/look/<item>/<slide>`: opens an item at one slide, to look at it again after a miss. The
 * item runs in the same sandboxed frame, and the app ignores everything it posts: no answer, no
 * progress and no done comes out of it, so the session and the outbox do not change. The manifest
 * is the one of the current session when it is that item, else the one of the items index.
 */
export function LookAgain({ item, slide }: { item: string; slide: number }) {
  const services = useServices();
  const [found, setFound] = useState<Found>({ status: "loading" });

  useEffect(() => {
    const gone = new AbortController();
    void (async () => {
      let result: Found;
      try {
        const { state } = await (await services.store).loadCurrent();
        if (state?.manifest.id === item) {
          result = { status: "ready", manifest: state.manifest };
        } else {
          const index = await services.source.items();
          const manifest = index.items.find(
            (i) => i.manifest.id === item,
          )?.manifest;
          result =
            manifest === undefined
              ? {
                  status: "error",
                  error: new ContentError(
                    "not-found",
                    `There is no item "${item}" to look at.`,
                  ),
                }
              : { status: "ready", manifest };
        }
      } catch (error) {
        result = {
          status: "error",
          error:
            error instanceof ContentError
              ? error
              : new ContentError("status", "The item could not be found.", {
                  cause: error,
                }),
        };
      }
      if (!gone.signal.aborted) setFound(result);
    })();
    return () => {
      gone.abort();
    };
  }, [services, item]);

  const manifest = found.status === "ready" ? found.manifest : null;
  const title = manifest === null ? "Look again" : manifest.title;
  return (
    <Screen
      title={title}
      right={<span>slide {slide}</span>}
      flush={found.status === "ready"}
      bottom={
        <BottomBar>
          <button type="button" className="btn" onClick={goBack}>
            Back
          </button>
        </BottomBar>
      }
    >
      {found.status === "loading" && <p className="notice">Loading…</p>}
      {found.status === "error" && (
        <LoadError error={found.error} onRetry={() => undefined} />
      )}
      {manifest !== null &&
        (manifest.kind === "deck" || manifest.kind === "html" ? (
          <LookFrame manifest={manifest} slide={slide} />
        ) : (
          <p className="notice">This item has no slides to look at.</p>
        ))}
    </Screen>
  );
}
