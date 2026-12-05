import { useEffect, useRef, useState } from "react";
import {
  SEEK_SECONDS,
  attachMediaSession,
  setPlaybackState,
} from "./media-session";

/** How often the position is saved while the audio plays. */
export const SAVE_EVERY_MS = 5000;

const clock = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60))}:${String(whole % 60).padStart(2, "0")}`;
};

/**
 * Plays a listen. The app plays it, not the item: the audio is the entry Blob, played from a
 * `blob:` address after a tap on Play (a phone does not let a page start sound by itself). The
 * lock screen shows the title, with play, pause and 10 second buttons where the browser has the
 * Media Session. The position is saved on pause, on a seek, every 5 seconds and when the page
 * goes away, and playing starts from a saved position. `onEnded` is called when the audio ends.
 */
export function ListenPlayer({
  entry,
  title,
  track,
  startAt,
  onPosition,
  onEnded,
}: {
  entry: Blob;
  title: string;
  track: string;
  startAt: number;
  onPosition: (seconds: number) => void;
  onEnded: () => void;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const latest = useRef({ onPosition, onEnded, startAt });
  useEffect(() => {
    latest.current = { onPosition, onEnded, startAt };
  });
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [position, setPosition] = useState(startAt);
  const [duration, setDuration] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const element = new Audio();
    element.preload = "metadata";
    const url = URL.createObjectURL(entry);
    element.src = url;
    audio.current = element;
    const save = () => {
      latest.current.onPosition(element.currentTime);
    };
    const nav = navigator;
    const onPlay = () => {
      setPlaying(true);
      setEnded(false);
      setPlaybackState(nav, "playing");
    };
    const onPause = () => {
      setPlaying(false);
      setPlaybackState(nav, "paused");
      if (!element.ended) save();
    };
    const onLoadedMetadata = () => {
      setDuration(Number.isFinite(element.duration) ? element.duration : null);
      const from = latest.current.startAt;
      if (from > 0 && from < element.duration) element.currentTime = from;
    };
    const onTimeUpdate = () => {
      setPosition(element.currentTime);
    };
    const onSeeked = () => {
      setPosition(element.currentTime);
      save();
    };
    const onEnd = () => {
      setPlaying(false);
      setEnded(true);
      setPlaybackState(nav, "paused");
      latest.current.onEnded();
    };
    const onError = () => {
      setPlaying(false);
      setProblem("The audio could not be played.");
    };
    element.addEventListener("play", onPlay);
    element.addEventListener("pause", onPause);
    element.addEventListener("loadedmetadata", onLoadedMetadata);
    element.addEventListener("timeupdate", onTimeUpdate);
    element.addEventListener("seeked", onSeeked);
    element.addEventListener("ended", onEnd);
    element.addEventListener("error", onError);
    window.addEventListener("pagehide", save);
    const timer = window.setInterval(() => {
      if (!element.paused) save();
    }, SAVE_EVERY_MS);

    const seekBy = (seconds: number) => {
      const end = Number.isFinite(element.duration)
        ? element.duration
        : Infinity;
      element.currentTime = Math.min(
        Math.max(0, element.currentTime + seconds),
        end,
      );
    };
    const play = () => {
      element.play().catch(() => {
        setProblem("The audio could not be played.");
      });
    };
    const detach = attachMediaSession(
      nav,
      typeof MediaMetadata === "undefined"
        ? null
        : (init) => new MediaMetadata(init),
      { title, track },
      {
        play,
        pause: () => {
          element.pause();
        },
        seekBy,
        stop: () => {
          element.pause();
        },
      },
    );

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", save);
      detach();
      setPlaybackState(nav, "none");
      element.pause();
      element.removeAttribute("src");
      element.load();
      URL.revokeObjectURL(url);
      audio.current = null;
    };
  }, [entry, title, track]);

  const toggle = () => {
    const element = audio.current;
    if (element === null) return;
    if (element.paused) {
      setProblem(null);
      if (ended) element.currentTime = 0;
      element.play().catch(() => {
        setProblem("The audio could not be played.");
      });
    } else {
      element.pause();
    }
  };
  const seek = (seconds: number) => {
    const element = audio.current;
    if (element === null) return;
    element.currentTime = Math.max(0, element.currentTime + seconds);
  };

  return (
    <section className="listen" aria-label="Listen">
      <p className="listen__clock" aria-live="off">
        {clock(position)}
        {duration === null ? "" : ` / ${clock(duration)}`}
      </p>
      <div className="listen__buttons">
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => {
            seek(-SEEK_SECONDS);
          }}
        >
          Back 10 s
        </button>
        <button type="button" className="btn" onClick={toggle}>
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => {
            seek(SEEK_SECONDS);
          }}
        >
          Forward 10 s
        </button>
      </div>
      {ended && <p className="listen__note">The audio has ended.</p>}
      {problem !== null && (
        <p className="notice notice--error" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}
