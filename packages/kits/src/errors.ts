import type { BuildProblem } from "./types";

/**
 * A build was refused, and the problems say why. A problem names the slide, the chapter or
 * the part of the item that it is about, so an author can go to it. Nothing was written, and
 * an item that was built before is as it was.
 */
export class BuildError extends Error {
  override name = "BuildError";
  readonly problems: readonly BuildProblem[];

  constructor(problems: readonly BuildProblem[]) {
    super(problems.map((p) => `${p.where}: ${p.message}`).join("\n"));
    this.problems = problems;
  }
}
