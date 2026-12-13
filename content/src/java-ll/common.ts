import type { SpeechEngine } from "@joes-learning-app/kits";

/** The track of the five sessions. */
export const TRACK = "Java for low-latency trading";

/**
 * Who speaks them: the edge-tts engine, with a male British voice. The person picked
 * en-GB-RyanNeural for this trial, and asked to hear en-GB-ThomasNeural too (see docs/content.md).
 */
export const ENGINE: SpeechEngine = "edge-tts";
export const VOICE = "en-GB-RyanNeural";

/** Where the Java lives, and how a slide reads a region of it: shared with every course. */
export { JAVA_ROOT, javaSnippet } from "../course/java";
