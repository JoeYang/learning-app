import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import {
  basename,
  delimiter,
  isAbsolute,
  join,
  relative,
  sep,
} from "node:path";

/** The oldest JDK that the content is written for, and the `--release` it is compiled with. */
export const JDK_MAJOR = 25;

/** The JDK that was found: the two programs, and its major version. */
export interface Jdk {
  javac: string;
  java: string;
  major: number;
}

/** Something that the JDK would not do, or the JDK itself is not fit. The message says what to do. */
export class JavaError extends Error {
  override name = "JavaError";
}

interface Ran {
  code: number | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
}

/** Runs a program with no shell, and kills it (SIGKILL) at the timeout. It never rejects for an exit code. */
function run(
  file: string,
  args: readonly string[],
  timeoutMs: number,
): Promise<Ran> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      [...args],
      { timeout: timeoutMs, killSignal: "SIGKILL", maxBuffer: 10_000_000 },
      (error, stdout, stderr) => {
        if (error === null) {
          resolve({ code: 0, timedOut: false, stdout, stderr });
          return;
        }
        const code: unknown = (error as { code?: unknown }).code;
        if (code === "ENOENT") {
          reject(
            Object.assign(
              new Error(`${file} was not found`, { cause: error }),
              { code },
            ),
          );
          return;
        }
        resolve({
          code: typeof code === "number" ? code : null,
          timedOut: (error as { killed?: unknown }).killed === true,
          stdout,
          stderr,
        });
      },
    );
  });
}

/** `javac 25.0.1` is 25, and `javac 1.8.0_292` is 8. */
export function majorOf(versionLine: string): number | undefined {
  const match = /javac\s+(\d+)(?:\.(\d+))?/.exec(versionLine);
  if (match === null) return undefined;
  const first = Number(match[1]);
  return first === 1 ? Number(match[2] ?? 0) : first;
}

/** The ways to start a program of the JDK: in `JAVA_HOME/bin` first, then on the `PATH`. */
function candidates(
  name: string,
  env: Readonly<Record<string, string | undefined>>,
): string[] {
  const list: string[] = [];
  const home = env.JAVA_HOME;
  if (home !== undefined && home !== "") list.push(join(home, "bin", name));
  for (const dir of (env.PATH ?? "").split(delimiter)) {
    if (dir !== "") list.push(join(dir, name));
  }
  return list;
}

/**
 * Finds `javac` (`JAVA_HOME/bin` first, then the `PATH`) and the `java` beside it, and needs a
 * major version of `JDK_MAJOR` (25) or newer. It throws a `JavaError` that names JDK 25 when there
 * is none or it is too old. There is no skip: a machine with no JDK fails the tests.
 */
export async function findJdk(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<Jdk> {
  const javac = candidates("javac", env).find((path) => existsSync(path));
  if (javac === undefined) {
    throw new JavaError(
      `javac was not found (looked in JAVA_HOME/bin and on the PATH). Install JDK ${String(JDK_MAJOR)} or newer, and set JAVA_HOME or put its bin folder on the PATH.`,
    );
  }
  const answer = await run(javac, ["-version"], 30_000);
  const major = majorOf(`${answer.stdout}\n${answer.stderr}`);
  if (major === undefined) {
    throw new JavaError(
      `${javac} -version printed ${JSON.stringify((answer.stdout + answer.stderr).trim())}, which is not a javac version. Install JDK ${String(JDK_MAJOR)} or newer.`,
    );
  }
  if (major < JDK_MAJOR) {
    throw new JavaError(
      `${javac} is JDK ${String(major)}, and the content needs JDK ${String(JDK_MAJOR)} or newer (javac --release ${String(JDK_MAJOR)}). Install a newer JDK, and set JAVA_HOME or the PATH to it.`,
    );
  }
  const beside = javac.replace(/javac$/, "java");
  const java = existsSync(beside) ? beside : "java";
  return { javac, java, major };
}

/** A tree of classes that compiled: where they are, and how to remove them. */
export interface Compiled {
  classes: string;
  /** The `.java` files that were compiled, sorted. */
  files: string[];
  dispose(): Promise<void>;
}

/** Every `.java` file under a folder, at any depth, sorted. */
export async function javaFiles(root: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile() && entry.name.endsWith(".java")) out.push(path);
    }
  };
  await walk(root);
  return out.sort();
}

/**
 * The classes that check a tree: one for every file named `Check.java` among `files`, named by
 * its path under `root`, so `lowlatency/reuse/Check.java` is `lowlatency.reuse.Check`. The order is
 * the order of `files`. A `Check.java` that is not under `root`, or that is in no package, throws
 * a `JavaError`: no class name could run it.
 */
export function checkClasses(root: string, files: readonly string[]): string[] {
  const out: string[] = [];
  for (const file of files) {
    if (basename(file) !== "Check.java") continue;
    const path = relative(root, file);
    if (path.startsWith("..") || isAbsolute(path)) {
      throw new JavaError(`${file} is not under ${root}`);
    }
    const parts = path.slice(0, -".java".length).split(sep);
    if (parts.length < 2) {
      throw new JavaError(`${file} has no package, so no class name runs it`);
    }
    out.push(parts.join("."));
  }
  return out;
}

/**
 * Compiles every `.java` file under `root` with `javac --release 25 -Xlint:all -Werror` into a
 * new temp folder. A warning is an error, so a deprecated call fails. A failure throws a
 * `JavaError` with the compiler's own message, which names the file and the line. The temp folder
 * is removed on a failure; on success the caller calls `dispose()`.
 */
export async function compileTree(
  root: string,
  options: { jdk?: Jdk; timeoutMs?: number } = {},
): Promise<Compiled> {
  const jdk = options.jdk ?? (await findJdk());
  const files = await javaFiles(root);
  if (files.length === 0) {
    throw new JavaError(`no .java file under ${root}.`);
  }
  const classes = await mkdtemp(join(tmpdir(), "content-classes-"));
  const dispose = () => rm(classes, { recursive: true, force: true });
  try {
    const answer = await run(
      jdk.javac,
      [
        "--release",
        String(JDK_MAJOR),
        "-Xlint:all",
        "-Werror",
        "-d",
        classes,
        ...files,
      ],
      options.timeoutMs ?? 120_000,
    );
    if (answer.timedOut) {
      throw new JavaError(
        `javac did not finish within ${String(options.timeoutMs ?? 120_000)} ms and was stopped.`,
      );
    }
    if (answer.code !== 0) {
      throw new JavaError(
        `javac refused the Java under ${root} (exit ${String(answer.code)}):\n${(answer.stderr + answer.stdout).trim()}`,
      );
    }
  } catch (error) {
    await dispose();
    throw error;
  }
  return { classes, files, dispose };
}

/**
 * Runs `java -cp <classes> <className>` and answers what it printed. A class that exits with a
 * code other than 0 throws a `JavaError` with the code and its output. One that does not end
 * within `timeoutMs` (default 30 s) is killed and reported.
 */
export async function runMain(
  classes: string,
  className: string,
  options: { jdk?: Jdk; timeoutMs?: number; args?: readonly string[] } = {},
): Promise<{ stdout: string; stderr: string }> {
  const jdk = options.jdk ?? (await findJdk());
  const timeoutMs = options.timeoutMs ?? 30_000;
  const answer = await run(
    jdk.java,
    ["-cp", classes, className, ...(options.args ?? [])],
    timeoutMs,
  );
  if (answer.timedOut) {
    throw new JavaError(
      `${className} did not finish within ${String(timeoutMs)} ms and was killed. It printed:\n${(answer.stdout + answer.stderr).trim()}`,
    );
  }
  if (answer.code !== 0) {
    throw new JavaError(
      `${className} exited with code ${String(answer.code)}. It printed:\n${(answer.stdout + answer.stderr).trim()}`,
    );
  }
  return { stdout: answer.stdout, stderr: answer.stderr };
}
