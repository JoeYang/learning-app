import type { DeckSource } from "@joes-learning-app/kits";
import objectPool from "./java-ll-1-object-pool";
import flyweightCodec from "./java-ll-2-flyweight-codec";
import ringBuffer from "./java-ll-3-ring-buffer";
import jitDispatch from "./java-ll-4-jit-dispatch";
import eventSourcing from "./java-ll-5-event-sourcing";

/** A session: the source of its deck, and the Java class that checks what its slides claim. */
export interface Session {
  source: DeckSource;
  /** The class under `content/src/java` with a `main` that exits 1 when a claim is false. */
  check: string;
}

/** The sessions of the trial, in order. The feed (`java-ll.feed.json`) lists the same ones. */
/** The sessions of the trial, in order. The feed (`java-ll.feed.json`) lists the same ones. */
export const SESSIONS: readonly Session[] = [
  { source: objectPool, check: "lowlatency.pool.Check" },
  { source: flyweightCodec, check: "lowlatency.codec.Check" },
  { source: ringBuffer, check: "lowlatency.ring.Check" },
  { source: jitDispatch, check: "lowlatency.dispatch.Check" },
  { source: eventSourcing, check: "lowlatency.journal.Check" },
];
