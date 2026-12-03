import { manifestSchema, type Manifest } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";

describe("@joes-learning-app/schema, imported by name from kits", () => {
  it("parses a valid manifest and types it", () => {
    const manifest: Manifest = manifestSchema.parse({
      id: "java-observer-1",
      version: 1,
      title: "The Observer pattern, part 1",
      track: "Java design patterns",
      kind: "quiz",
      minutes: 5,
      questions: [
        {
          id: "obs-3",
          prompt: "Who is told when the subject changes?",
          options: ["The observers", "The subject"],
          answer: 0,
          why: "The subject notifies every observer it holds.",
        },
      ],
    });
    expect(manifest.kind).toBe("quiz");
  });

  it("refuses an invalid manifest", () => {
    expect(manifestSchema.safeParse({}).success).toBe(false);
  });
});
