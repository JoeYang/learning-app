import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JAVA_ROOT } from "../src/course/java";
import {
  checkClasses,
  compileTree,
  javaFiles,
  runMain,
  type Compiled,
} from "./javac";

/**
 * The Java that the decks show, tested by itself: the whole tree compiles, and every class named
 * `Check` runs. A package is tested from the moment it is added, with no list to keep.
 */
const CHECKS = checkClasses(JAVA_ROOT, await javaFiles(JAVA_ROOT));

describe("the Java under content/src/java", () => {
  let compiled: Compiled;
  beforeAll(async () => {
    compiled = await compileTree(JAVA_ROOT);
  });
  afterAll(async () => {
    await compiled.dispose();
  });

  it("compiles with javac --release 25 -Xlint:all -Werror", () => {
    expect(compiled.files.length).toBeGreaterThan(0);
  });

  it("has a Check class to run, so the tree is not left untested", () => {
    expect(CHECKS.length).toBeGreaterThan(0);
  });

  it.each(CHECKS.map((check) => [check] as const))(
    "%s runs and passes",
    async (check) => {
      const ran = await runMain(compiled.classes, check);
      expect(ran.stdout).toMatch(/: ok/);
    },
  );
});
