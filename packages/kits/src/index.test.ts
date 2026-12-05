import { describe, expect, it } from "vitest";
import {
  bridgeClientScript,
  packageName,
  type BuildProblem,
  type BuildResult,
  type CheckOptions,
  type CheckProblem,
  type CheckResult,
  type DeckSource,
  type ListenSource,
  type SlideSource,
  type Speaker,
} from "./index";

describe("@joes-learning-app/kits", () => {
  it("names itself", () => {
    expect(packageName).toBe("@joes-learning-app/kits");
  });

  it("exports the types of a check", () => {
    const problem: CheckProblem = { check: "done", message: "never done" };
    const result: CheckResult = { ok: false, problems: [problem] };
    const options: CheckOptions = { maxBytes: 10, timeoutMs: 1000 };
    expect(result.problems).toEqual([problem]);
    expect(options.maxClicks).toBeUndefined();
  });

  it("exports the bridge client", () => {
    expect(bridgeClientScript()).toContain("window.study");
  });

  it("exports the types of a source, a speaker and a build", () => {
    const slide: SlideSource = {
      kind: "content",
      heading: "The subject",
      html: "<p>It keeps a list.</p>",
      say: "The subject keeps a list.",
    };
    const deck: DeckSource = {
      id: "try-deck",
      version: 1,
      title: "Try",
      track: "My track",
      slides: [slide],
    };
    const listen: ListenSource = {
      id: "try-listen",
      version: 1,
      title: "Try",
      track: "My track",
      voice: "Joanna",
      chapters: [{ title: "One", text: "Hello." }],
    };
    const speaker: Speaker = { speak: () => Promise.resolve(new Uint8Array()) };
    const problem: BuildProblem = { where: "slide 1", message: "no narration" };
    const result: BuildResult = {
      path: "content/try-deck",
      bytes: 10,
      count: deck.slides.length,
      minutes: 1,
      spoken: 1,
      cached: 0,
    };
    expect([listen.chapters.length, problem.where, result.count]).toEqual([
      1,
      "slide 1",
      1,
    ]);
    expect(typeof speaker.speak).toBe("function");
  });
});
