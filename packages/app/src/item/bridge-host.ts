import {
  bridgeMessageSchema,
  type BridgeMessage,
  type Manifest,
} from "@joes-learning-app/schema";

/** The parts of a `MessageEvent` that the host reads. */
export interface FrameMessage {
  readonly source: unknown;
  readonly origin: string;
  readonly data: unknown;
}

/**
 * Decides whether a message that reached the app is one of the item. It answers the parsed
 * message, or null. All of these must hold:
 *
 * 1. The message comes from the frame of the item (`event.source` is `frameWindow`). A foreign
 *    frame, a frame inside the item and the app's own window all fail here.
 * 2. Its origin is `"null"`, the origin of a sandboxed frame with no `allow-same-origin`. A
 *    frame that has a real origin is not the item.
 * 3. The app has sent `start` already. Before that, an item's first progress would overwrite the
 *    place a resumed session is to open at.
 * 4. The data is a message of the bridge schema: a known version, no extra key, the right fields.
 * 5. An answer names a question of the manifest. A listen has no frame and no messages.
 *
 * It never throws, whatever the data is.
 */
export function acceptMessage(
  event: FrameMessage,
  frameWindow: unknown,
  started: boolean,
  manifest: Manifest,
): BridgeMessage | null {
  if (!started) return null;
  if (frameWindow === null || frameWindow === undefined) return null;
  if (event.source !== frameWindow) return null;
  if (event.origin !== "null") return null;
  if (manifest.kind !== "deck" && manifest.kind !== "html") return null;
  let parsed;
  try {
    parsed = bridgeMessageSchema.safeParse(event.data);
  } catch {
    return null;
  }
  if (!parsed.success) return null;
  const message = parsed.data;
  if (
    message.type === "answer" &&
    !(manifest.questions ?? []).some((q) => q.id === message.q)
  ) {
    return null;
  }
  return message;
}
