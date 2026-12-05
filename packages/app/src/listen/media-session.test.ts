import { describe, expect, it } from "vitest";
import {
  SEEK_SECONDS,
  attachMediaSession,
  setPlaybackState,
  type ListenActions,
  type NavigatorLike,
} from "./media-session";

type Handler = ((details?: { seekOffset?: number }) => void) | null;

/** A navigator with a Media Session that records what is set on it. */
function fakeNavigator(refuse: string[] = []) {
  const handlers = new Map<string, Handler>();
  const session = {
    metadata: undefined as unknown,
    playbackState: "none",
    setActionHandler(action: string, handler: Handler) {
      if (refuse.includes(action)) {
        throw new TypeError(`${action} is not supported`);
      }
      handlers.set(action, handler);
    },
  };
  const nav: NavigatorLike = { mediaSession: session };
  return { nav, session, handlers };
}

/** Actions that record what they are asked. */
function recorder() {
  const calls: string[] = [];
  const actions: ListenActions = {
    play: () => calls.push("play"),
    pause: () => calls.push("pause"),
    seekBy: (seconds) => calls.push(`seek ${String(seconds)}`),
    stop: () => calls.push("stop"),
  };
  return { actions, calls };
}

const info = { title: "The median voter", track: "Political science" };
const makeMetadata = (init: { title: string; artist: string }) => ({ ...init });

describe("attachMediaSession", () => {
  it("sets the title, and the track as the artist", () => {
    const { nav, session } = fakeNavigator();
    attachMediaSession(nav, makeMetadata, info, recorder().actions);
    expect(session.metadata).toEqual({
      title: "The median voter",
      artist: "Political science",
    });
  });

  it("sets the play, pause, seek back, seek forward and stop handlers", () => {
    const { nav, handlers } = fakeNavigator();
    attachMediaSession(nav, makeMetadata, info, recorder().actions);
    expect([...handlers.keys()].sort()).toEqual([
      "pause",
      "play",
      "seekbackward",
      "seekforward",
      "stop",
    ]);
    expect([...handlers.values()].every((h) => typeof h === "function")).toBe(
      true,
    );
  });

  it("makes each handler call its action", () => {
    const { nav, handlers } = fakeNavigator();
    const { actions, calls } = recorder();
    attachMediaSession(nav, makeMetadata, info, actions);
    for (const name of ["play", "pause", "stop"]) handlers.get(name)?.();
    handlers.get("seekbackward")?.();
    handlers.get("seekforward")?.();
    expect(calls).toEqual([
      "play",
      "pause",
      "stop",
      `seek -${String(SEEK_SECONDS)}`,
      `seek ${String(SEEK_SECONDS)}`,
    ]);
  });

  it("seeks by the offset that the phone asks for, and by 10 seconds when it asks for none", () => {
    const { nav, handlers } = fakeNavigator();
    const { actions, calls } = recorder();
    attachMediaSession(nav, makeMetadata, info, actions);
    handlers.get("seekforward")?.({ seekOffset: 30 });
    handlers.get("seekbackward")?.({ seekOffset: 5 });
    handlers.get("seekforward")?.({});
    handlers.get("seekbackward")?.({ seekOffset: Number.NaN });
    handlers.get("seekforward")?.({ seekOffset: -4 });
    expect(SEEK_SECONDS).toBe(10);
    expect(calls).toEqual([
      "seek 30",
      "seek -5",
      "seek 10",
      "seek -10",
      "seek 10",
    ]);
  });

  it("clears the handlers and the metadata when it is cleaned up", () => {
    const { nav, session, handlers } = fakeNavigator();
    const cleanup = attachMediaSession(
      nav,
      makeMetadata,
      info,
      recorder().actions,
    );
    cleanup();
    expect([...handlers.values()].every((h) => h === null)).toBe(true);
    expect(handlers.size).toBe(5);
    expect(session.metadata).toBeNull();
    expect(session.playbackState).toBe("none");
  });

  it("can be cleaned up twice", () => {
    const { nav } = fakeNavigator();
    const cleanup = attachMediaSession(
      nav,
      makeMetadata,
      info,
      recorder().actions,
    );
    cleanup();
    expect(() => {
      cleanup();
    }).not.toThrow();
  });

  it("does nothing, and breaks nothing, when the browser has no Media Session", () => {
    const cleanup = attachMediaSession(
      {},
      makeMetadata,
      info,
      recorder().actions,
    );
    expect(() => {
      cleanup();
    }).not.toThrow();
  });

  it("sets the other handlers when the browser refuses one of them", () => {
    const { nav, handlers } = fakeNavigator(["stop", "seekforward"]);
    attachMediaSession(nav, makeMetadata, info, recorder().actions);
    expect([...handlers.keys()].sort()).toEqual([
      "pause",
      "play",
      "seekbackward",
    ]);
  });

  it("still sets the handlers when the metadata cannot be made", () => {
    const { nav, handlers, session } = fakeNavigator();
    const noMetadata = () => {
      throw new TypeError("MediaMetadata is not defined");
    };
    attachMediaSession(nav, noMetadata, info, recorder().actions);
    expect(handlers.size).toBe(5);
    expect(session.metadata).toBeUndefined();
  });

  it("still sets the handlers when there is no way to make metadata", () => {
    const { nav, handlers } = fakeNavigator();
    attachMediaSession(nav, null, info, recorder().actions);
    expect(handlers.size).toBe(5);
  });

  it("does not let a throwing action break the browser's call", () => {
    const { nav, handlers } = fakeNavigator();
    const actions: ListenActions = {
      ...recorder().actions,
      play: () => {
        throw new Error("audio is gone");
      },
    };
    attachMediaSession(nav, makeMetadata, info, actions);
    expect(() => handlers.get("play")?.()).not.toThrow();
  });
});

describe("setPlaybackState", () => {
  it("tells the phone whether the audio plays", () => {
    const { nav, session } = fakeNavigator();
    setPlaybackState(nav, "playing");
    expect(session.playbackState).toBe("playing");
    setPlaybackState(nav, "paused");
    expect(session.playbackState).toBe("paused");
  });

  it("does nothing without a Media Session", () => {
    expect(() => {
      setPlaybackState({}, "playing");
    }).not.toThrow();
  });
});
