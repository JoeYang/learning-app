import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  JavaError,
  checkClasses,
  compileTree,
  findJdk,
  javaFiles,
  majorOf,
  runMain,
} from "./javac";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "javac-test-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Writes a Java file under the temp folder. */
async function java(path: string, text: string): Promise<void> {
  const full = join(dir, "src", path);
  await mkdir(join(full, ".."), { recursive: true });
  await writeFile(full, text);
}

const SOUND = `package demo;
public final class Sound {
    static int twice(int x) { return 2 * x; }
    public static void main(String[] args) {
        System.out.println("twice=" + twice(21));
    }
}
`;

/** Classes dirs that a test made, removed after it. */
const made: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const dispose of made.splice(0)) await dispose();
});

describe("findJdk", () => {
  it("finds a JDK of 25 or newer on this machine (a machine with none fails here)", async () => {
    const jdk = await findJdk();
    expect(jdk.major).toBeGreaterThanOrEqual(25);
    expect(jdk.javac).toMatch(/javac$/);
  });

  it("reads the major version of old and new version lines", () => {
    expect(majorOf("javac 25.0.1")).toBe(25);
    expect(majorOf("javac 25")).toBe(25);
    expect(majorOf("javac 1.8.0_292")).toBe(8);
    expect(majorOf("nonsense")).toBeUndefined();
  });

  it("fails with a message that names JDK 25 when javac is missing", async () => {
    const empty = join(dir, "empty");
    await mkdir(empty);
    const run = findJdk({ PATH: empty, JAVA_HOME: join(dir, "nowhere") });
    await expect(run).rejects.toBeInstanceOf(JavaError);
    await expect(run).rejects.toThrow(/javac was not found.*JDK 25 or newer/);
  });

  async function fakeJdk(version: string): Promise<string> {
    const home = join(dir, `jdk-${version}`);
    await mkdir(join(home, "bin"), { recursive: true });
    const script = join(home, "bin", "javac");
    await writeFile(script, `#!/bin/sh\necho "javac ${version}" 1>&2\n`);
    await chmod(script, 0o755);
    return home;
  }

  it("fails with a message that names JDK 25 when javac is too old", async () => {
    const home = await fakeJdk("17.0.2");
    const run = findJdk({ JAVA_HOME: home, PATH: "" });
    await expect(run).rejects.toThrow(/is JDK 17.*needs JDK 25 or newer/);
  });

  it("fails when javac is the release before: JDK 21 is too old now", async () => {
    const home = await fakeJdk("21.0.3");
    const run = findJdk({ JAVA_HOME: home, PATH: "" });
    await expect(run).rejects.toThrow(/is JDK 21.*needs JDK 25 or newer/);
  });

  it("fails when javac prints something that is not a version", async () => {
    const home = join(dir, "odd");
    await mkdir(join(home, "bin"), { recursive: true });
    const script = join(home, "bin", "javac");
    await writeFile(script, "#!/bin/sh\necho hello\n");
    await chmod(script, 0o755);
    await expect(findJdk({ JAVA_HOME: home, PATH: "" })).rejects.toThrow(
      /not a javac version.*JDK 25/,
    );
  });

  it("takes JAVA_HOME before the PATH", async () => {
    const home = await fakeJdk("25.0.1");
    const jdk = await findJdk({ JAVA_HOME: home, PATH: "/usr/bin" });
    expect(jdk.javac).toBe(join(home, "bin", "javac"));
    expect(jdk.major).toBe(25);
  });
});

describe("compileTree", () => {
  it("compiles a sound file, at any depth, and runs its main", async () => {
    await java("demo/Sound.java", SOUND);
    await java(
      "demo/deeper/Other.java",
      "package demo.deeper;\nfinal class Other {}\n",
    );
    const compiled = await compileTree(join(dir, "src"));
    made.push(() => compiled.dispose());
    expect(compiled.files).toHaveLength(2);
    const ran = await runMain(compiled.classes, "demo.Sound");
    expect(ran.stdout.trim()).toBe("twice=42");
  });

  it("fails with the compiler's message, naming the file, for a broken file", async () => {
    await java(
      "demo/Broken.java",
      'package demo;\nclass Broken { int x = "s"; }\n',
    );
    const before = (await readdir(tmpdir())).filter((n) =>
      n.startsWith("content-classes-"),
    );
    const run = compileTree(join(dir, "src"));
    await expect(run).rejects.toBeInstanceOf(JavaError);
    await expect(run).rejects.toThrow(
      /Broken\.java:2: error: incompatible types/,
    );
    const after = (await readdir(tmpdir())).filter((n) =>
      n.startsWith("content-classes-"),
    );
    expect(after).toEqual(before);
  });

  it("fails on a deprecated call, because a warning is an error", async () => {
    await java(
      "demo/Old.java",
      "package demo;\nclass Old { Integer i = new Integer(1); }\n",
    );
    await expect(compileTree(join(dir, "src"))).rejects.toThrow(
      /Old\.java:2: (error|warning): .*Integer.*(deprecated|removal)/s,
    );
  });

  it("fails on a lint warning such as a raw type", async () => {
    await java(
      "demo/Raw.java",
      "package demo;\nimport java.util.List;\nclass Raw { List xs = null; }\n",
    );
    await expect(compileTree(join(dir, "src"))).rejects.toThrow(/Raw\.java/);
  });

  it("fails when there is no Java file at all", async () => {
    await mkdir(join(dir, "src"), { recursive: true });
    await expect(compileTree(join(dir, "src"))).rejects.toThrow(
      /no \.java file under/,
    );
  });

  it("lists the Java files of a tree, sorted, and leaves out other files", async () => {
    await java("b/B.java", "class B {}\n");
    await java("a/A.java", "class A {}\n");
    await java("a/notes.txt", "x");
    const files = await javaFiles(join(dir, "src"));
    expect(files.map((f) => f.slice(join(dir, "src").length + 1))).toEqual([
      "a/A.java",
      "b/B.java",
    ]);
  });
});

describe("checkClasses", () => {
  it("names the class of every Check.java by its path, in order", () => {
    const root = join(dir, "java");
    const files = [
      join(root, "lowlatency", "pool", "Check.java"),
      join(root, "lowlatency", "pool", "ObjectPool.java"),
      join(root, "lowlatency", "ring", "Check.java"),
    ];
    expect(checkClasses(root, files)).toEqual([
      "lowlatency.pool.Check",
      "lowlatency.ring.Check",
    ]);
  });

  it("finds none in a tree that has no Check, and none in no files", () => {
    const root = join(dir, "java");
    expect(checkClasses(root, [join(root, "a", "Other.java")])).toEqual([]);
    expect(checkClasses(root, [])).toEqual([]);
  });

  it("does not take a file whose name only ends in Check", () => {
    const root = join(dir, "java");
    expect(checkClasses(root, [join(root, "a", "SpotCheck.java")])).toEqual([]);
  });

  it("refuses a Check.java that is not under the root", () => {
    const root = join(dir, "java");
    expect(() =>
      checkClasses(root, [join(dir, "other", "Check.java")]),
    ).toThrow(/is not under/);
  });

  it("refuses a Check.java in no package, which no class name can reach", () => {
    const root = join(dir, "java");
    expect(() => checkClasses(root, [join(root, "Check.java")])).toThrow(
      /has no package/,
    );
  });
});

describe("runMain", () => {
  async function compile(name: string, body: string) {
    await java(
      `demo/${name}.java`,
      `package demo;\npublic final class ${name} {\n    public static void main(String[] args) throws Exception {\n${body}\n    }\n}\n`,
    );
    const compiled = await compileTree(join(dir, "src"));
    made.push(() => compiled.dispose());
    return compiled;
  }

  it("reports a main that exits 1, with its code and its output", async () => {
    const c = await compile(
      "Fails",
      '        System.out.println("check: pool leaked");\n        System.exit(1);',
    );
    const run = runMain(c.classes, "demo.Fails");
    await expect(run).rejects.toBeInstanceOf(JavaError);
    await expect(run).rejects.toThrow(
      /demo\.Fails exited with code 1\. It printed:\ncheck: pool leaked/,
    );
  });

  it("kills a main that never ends, at the timeout, and says so", async () => {
    const c = await compile(
      "Hangs",
      '        System.out.println("started");\n        while (true) { Thread.sleep(50); }',
    );
    const began = Date.now();
    await expect(
      runMain(c.classes, "demo.Hangs", { timeoutMs: 1500 }),
    ).rejects.toThrow(
      /demo\.Hangs did not finish within 1500 ms and was killed/,
    );
    expect(Date.now() - began).toBeLessThan(10_000);
  });

  it("reports an uncaught exception as a failure", async () => {
    const c = await compile(
      "Throws",
      '        throw new IllegalStateException("boom");',
    );
    await expect(runMain(c.classes, "demo.Throws")).rejects.toThrow(
      /exited with code 1.*IllegalStateException: boom/s,
    );
  });
});
