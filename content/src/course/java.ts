import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { snippet } from "@joes-learning-app/kits";

/** Where the Java that the slides show lives: `content/src/java`. */
export const JAVA_ROOT = fileURLToPath(new URL("../java", import.meta.url));

/**
 * The lines of a `// snippet:<name>` region of a Java file under `content/src/java`, such as
 * `javaSnippet("lowlatency/pool/ObjectPool.java", "acquire")`. A slide never writes Java inline:
 * the file that a test compiles is the file that the slide shows.
 */
export function javaSnippet(file: string, name: string): string {
  return snippet(join(JAVA_ROOT, file), name);
}
