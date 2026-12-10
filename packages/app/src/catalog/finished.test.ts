import { describe, expect, it } from "vitest";
import { quizManifest, sessionState } from "../testing/fixtures";
import { loadFinished } from "./finished";

const done = (id: string) =>
  sessionState({
    id: `6f1c2b3a-4d5e-4f60-8a7b-${id.padStart(12, "0")}`,
    manifest: quizManifest(),
    step: "done",
    finishedAt: "2026-12-06T11:00:00.000Z",
  });

describe("loadFinished", () => {
  it("gives the finished sessions as the store lists them", async () => {
    const sessions = [done("2"), done("1")];
    const store = Promise.resolve({
      listFinished: () => Promise.resolve(sessions),
    });
    expect(await loadFinished(store)).toEqual(sessions);
  });

  it("gives an empty history, not an error, when the store cannot list them", async () => {
    const store = Promise.resolve({
      listFinished: () => Promise.reject(new Error("the read failed")),
    });
    expect(await loadFinished(store)).toEqual([]);
  });

  it("gives an empty history when the store itself did not open", async () => {
    const store = Promise.reject(new Error("no IndexedDB"));
    expect(await loadFinished(store)).toEqual([]);
  });

  it("gives an empty history when listing throws at once", async () => {
    const store = Promise.resolve({
      listFinished: (): Promise<never> => {
        throw new Error("the store is closed");
      },
    });
    expect(await loadFinished(store)).toEqual([]);
  });
});
