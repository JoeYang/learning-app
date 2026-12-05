import {
  BRIDGE_VERSION,
  type BridgeMessage,
  type Manifest,
  type StartMessage,
  type Theme,
} from "@joes-learning-app/schema";
import { useEffect, useRef } from "react";
import { acceptMessage } from "./bridge-host";

/**
 * Shows an item in a sandboxed frame, as the spike proved on the phone (R2, R4):
 *
 * - the frame is `sandbox="allow-scripts"` and nothing else, so it has no origin: no cookie, no
 *   storage, no reach into this page. The attribute is set before `src`, so that the first load
 *   is already sandboxed;
 * - its `src` is a `blob:` address of the entry file, made here and revoked when the frame goes;
 * - when it has loaded, the app posts it `start` (the slide to open at, and the theme). The
 *   target origin is `"*"`, because the frame has no origin to name. Until then the app takes
 *   nothing from it;
 * - a message is passed on only when `acceptMessage` takes it.
 *
 * The frame is made with the DOM, not with JSX, so that the order of the attributes is not up to
 * React. It is made again only when the entry or the manifest changes: `at`, `theme` and
 * `onMessage` are read when they are needed.
 */
export function ItemFrame({
  entry,
  manifest,
  at,
  theme,
  onMessage,
}: {
  entry: Blob;
  manifest: Manifest;
  at: number;
  theme: Theme;
  onMessage: (message: BridgeMessage) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const latest = useRef({ at, theme, onMessage });
  useEffect(() => {
    latest.current = { at, theme, onMessage };
  });

  useEffect(() => {
    const parent = holder.current;
    if (parent === null) return;
    const url = URL.createObjectURL(entry.slice(0, entry.size, "text/html"));
    const frame = document.createElement("iframe");
    frame.className = "item-frame";
    frame.title = manifest.title;
    frame.setAttribute("sandbox", "allow-scripts");
    let started = false;

    const onLoad = () => {
      if (frame.contentWindow === null) return;
      const start: StartMessage = {
        bridge: BRIDGE_VERSION,
        type: "start",
        at: latest.current.at,
        theme: latest.current.theme,
      };
      started = true;
      frame.contentWindow.postMessage(start, "*");
    };
    const onWindowMessage = (event: MessageEvent) => {
      const message = acceptMessage(
        event,
        frame.contentWindow,
        started,
        manifest,
      );
      if (message !== null) latest.current.onMessage(message);
    };

    frame.addEventListener("load", onLoad);
    window.addEventListener("message", onWindowMessage);
    frame.src = url;
    parent.append(frame);
    return () => {
      window.removeEventListener("message", onWindowMessage);
      frame.removeEventListener("load", onLoad);
      frame.remove();
      URL.revokeObjectURL(url);
    };
  }, [entry, manifest]);

  return <div ref={holder} className="item-holder" />;
}
