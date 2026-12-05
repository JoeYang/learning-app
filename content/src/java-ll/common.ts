import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { snippet, type SpeechEngine } from "@joes-learning-app/kits";

/** The track of the five sessions. */
export const TRACK = "Java for low-latency trading";

/**
 * Who speaks them: the edge-tts engine, with a male British voice. The person picked
 * en-GB-RyanNeural for this trial, and asked to hear en-GB-ThomasNeural too (see docs/content.md).
 */
export const ENGINE: SpeechEngine = "edge-tts";
export const VOICE = "en-GB-RyanNeural";

/** Where the Java that the slides show lives. */
export const JAVA_ROOT = fileURLToPath(new URL("../java", import.meta.url));

/**
 * The lines of a `// snippet:<name>` region of a Java file under `content/src/java`, such as
 * `javaSnippet("lowlatency/pool/ObjectPool.java", "acquire")`. A slide never writes Java inline:
 * the file that a test compiles is the file that the slide shows.
 */
export function javaSnippet(file: string, name: string): string {
  return snippet(join(JAVA_ROOT, file), name);
}
