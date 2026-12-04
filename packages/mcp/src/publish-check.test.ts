import { checkItem } from "@joes-learning-app/kits";
import { describe, expect, it, vi } from "vitest";
import { publishItem } from "./publish";
import { failureOf } from "./testing/harness";
import { deckManifest, quizManifest } from "./testing/items";
import { passingCheck, useWorld } from "./testing/world";

const world = useWorld();

describe("publishItem: the check comes first", () => {
  it("runs check-item on the real folder before any request is made", async () => {
    const { fake, repo } = world;
    await repo.addItem(quizManifest());
    const seen: number[] = [];
    const spy = vi.fn((folder: string) => {
      seen.push(fake.requests.length);
      expect(folder).toBe(`${repo.paths.contentDir}/java-observer-1`);
      return passingCheck();
    });
    await publishItem(
      world.deps({ checkItem: spy }),
      "content/java-observer-1",
    );
    expect(seen).toEqual([0]);
  });

  it("answers one FAIL line for each problem, and makes no request at all, when the check fails", async () => {
    const { fake, repo } = world;
    await repo.addItem(deckManifest(), { "deck.html": "<p>x</p>" });
    const error = await failureOf(
      publishItem(
        world.deps({
          checkItem: () =>
            Promise.resolve({
              ok: false,
              problems: [
                {
                  check: "questions",
                  message: "question obs-3 has\nno answer",
                },
                { check: "bridge", message: "the item never says done" },
              ],
            }),
        }),
        "content/java-observer-deck",
      ),
    );
    expect(error.kind).toBe("check-failed");
    const lines = error.message.split("\n");
    expect(lines.filter((line) => line.startsWith("FAIL "))).toEqual([
      "FAIL questions: question obs-3 has no answer",
      "FAIL bridge: the item never says done",
    ]);
    expect(lines.at(-1)).toContain("nothing was sent or uploaded");
    expect(fake.requests).toEqual([]);
    expect(fake.uploads.received).toEqual([]);
    expect(fake.store.items.size).toBe(0);
  });

  it("says that the check could not run, and sends nothing, when it throws", async () => {
    await world.repo.addItem(quizManifest());
    const error = await failureOf(
      publishItem(
        world.deps({
          checkItem: () =>
            Promise.reject(new Error("Chromium is not installed")),
        }),
        "content/java-observer-1",
      ),
    );
    expect(error.kind).toBe("check-failed");
    expect(error.message).toContain("could not run");
    expect(error.message).toContain("Chromium is not installed");
    expect(world.fake.requests).toEqual([]);
  });

  it("does not run the check on a folder outside content/", async () => {
    const spy = vi.fn(passingCheck);
    for (const folder of ["..", "/etc", "content/../.."]) {
      const error = await failureOf(
        publishItem(world.deps({ checkItem: spy }), folder),
      );
      expect(error.kind).toBe("rejected");
    }
    expect(spy).not.toHaveBeenCalled();
    expect(world.fake.requests).toEqual([]);
  });

  it("passes a real quiz through the real check-item, and refuses a broken one with no request", async () => {
    const { fake, repo } = world;
    await repo.addItem(quizManifest());
    const real = world.deps({ checkItem: (folder) => checkItem(folder) });
    expect(await publishItem(real, "content/java-observer-1")).toContain(
      "Published java-observer-1",
    );
    fake.requests.length = 0;
    await repo.addItem({
      ...quizManifest({ id: "broken-1" }),
      questions: [
        { id: "q-1", prompt: "p", options: ["a", "b"], answer: 5, why: "w" },
      ],
    });
    const error = await failureOf(publishItem(real, "content/broken-1"));
    expect(error.kind).toBe("check-failed");
    expect(error.message).toMatch(/^FAIL \w+: /);
    expect(fake.requests).toEqual([]);
  });
});
