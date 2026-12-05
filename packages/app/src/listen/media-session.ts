/** The part of the Media Session API that the player uses, so that a test can give it fakes. */
export interface MediaSessionLike {
  metadata: unknown;
  playbackState: string;
  setActionHandler(
    action: string,
    handler: ((details?: { seekOffset?: number }) => void) | null,
  ): void;
}

/** The part of `navigator` that holds it. Some browsers have none. */
export interface NavigatorLike {
  readonly mediaSession?: MediaSessionLike;
}

/** What the lock screen and the earbuds can ask of the player. */
export interface ListenActions {
  play(): void;
  pause(): void;
  /** Move by this many seconds: below 0 goes back. */
  seekBy(seconds: number): void;
  stop(): void;
}

/** How far the seek buttons go when the phone does not say. */
export const SEEK_SECONDS = 10;

/** The actions that get a handler, and what each asks of the player. */
const ACTIONS = [
  "play",
  "pause",
  "seekbackward",
  "seekforward",
  "stop",
] as const;

/**
 * Puts the title (and the track as the artist) on the lock screen, and sets the handlers of
 * its play, pause, seek back, seek forward and stop buttons. It answers a function that takes
 * them off again. In a browser with no Media Session it does nothing, and the player still
 * plays. A browser that refuses one action does not stop the others.
 */
export function attachMediaSession(
  nav: NavigatorLike,
  makeMetadata: ((init: { title: string; artist: string }) => unknown) | null,
  info: { title: string; track: string },
  actions: ListenActions,
): () => void {
  const session = nav.mediaSession;
  if (session === undefined) return () => undefined;

  if (makeMetadata !== null) {
    try {
      session.metadata = makeMetadata({
        title: info.title,
        artist: info.track,
      });
    } catch {
      // No MediaMetadata here: the controls work, with no title.
    }
  }

  const offset = (details: { seekOffset?: number } | undefined) => {
    const asked = details?.seekOffset;
    return typeof asked === "number" && Number.isFinite(asked) && asked > 0
      ? asked
      : SEEK_SECONDS;
  };
  const handlers: Record<
    (typeof ACTIONS)[number],
    (details?: { seekOffset?: number }) => void
  > = {
    play: () => {
      actions.play();
    },
    pause: () => {
      actions.pause();
    },
    seekbackward: (details) => {
      actions.seekBy(-offset(details));
    },
    seekforward: (details) => {
      actions.seekBy(offset(details));
    },
    stop: () => {
      actions.stop();
    },
  };
  for (const name of ACTIONS) {
    try {
      session.setActionHandler(name, (details) => {
        try {
          handlers[name](details);
        } catch {
          // An action that fails (the audio is gone) must not break the browser's call.
        }
      });
    } catch {
      // This browser does not know the action.
    }
  }

  return () => {
    for (const name of ACTIONS) {
      try {
        session.setActionHandler(name, null);
      } catch {
        // It was never set.
      }
    }
    try {
      session.metadata = null;
    } catch {
      // Nothing to clear.
    }
  };
}

/** Tells the phone whether the audio plays, so that the lock screen shows the right button. */
export function setPlaybackState(
  nav: NavigatorLike,
  state: "playing" | "paused" | "none",
): void {
  if (nav.mediaSession === undefined) return;
  try {
    nav.mediaSession.playbackState = state;
  } catch {
    // The browser does not take it.
  }
}
