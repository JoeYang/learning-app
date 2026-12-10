import { describe, expect, it } from "vitest";
import { ContentError } from "../content/source";
import { deckManifest, sessionState } from "../testing/fixtures";
import {
  doneOnServer,
  itemsOf,
  readyCatalog,
  topicOf,
} from "../testing/topics";
import { startNextOf } from "./start-next";

const items = itemsOf("a", "b", "c", "d", "o");

/** Topic `t` (a, b in "One", c in "Two") and topic `u` (d); item o is in no topic. */
const topics = [
  topicOf("t", [
    ["One", ["a", "b"]],
    ["Two", ["c"]],
  ]),
  topicOf("u", [["One", ["d"]]]),
];

/** The session of `item`, finished: the done screen shows it. */
const finished = (item: string) =>
  sessionState({
    manifest: deckManifest({ id: item }),
    step: "done",
    finishedAt: "2026-12-10T09:00:00.000Z",
  });

const idOf = (next: ReturnType<typeof startNextOf>) =>
  next === null ? null : next.manifest.id;

describe("Start next on the done screen", () => {
  it("is none while the catalog loads", () => {
    expect(startNextOf({ status: "loading" }, "a")).toBeNull();
  });

  it("is none when a route failed", () => {
    const failed = {
      status: "failed",
      route: "progress",
      error: new ContentError("offline", "No signal."),
    } as const;
    expect(startNextOf(failed, "a")).toBeNull();
  });

  it("is the Continue target of the item's topic, its done waiting in the outbox", () => {
    const data = readyCatalog(items, topics, {
      waitingDone: ["a"],
      current: finished("a"),
    });
    expect(idOf(startNextOf(data, "a"))).toBe("b");
  });

  it("goes on into the next phase, past the items done on the server", () => {
    const data = readyCatalog(items, topics, {
      progress: { progress: [doneOnServer("a")] },
      waitingDone: ["b"],
      current: finished("b"),
    });
    expect(idOf(startNextOf(data, "b"))).toBe("c");
  });

  it("goes back to an earlier item of the topic that is not done", () => {
    const data = readyCatalog(items, topics, {
      waitingDone: ["c"],
      current: finished("c"),
    });
    expect(idOf(startNextOf(data, "c"))).toBe("a");
  });

  it("is the next item when the one just finished was done before (studied again)", () => {
    const data = readyCatalog(items, topics, {
      progress: { progress: [doneOnServer("a")] },
      current: finished("a"),
    });
    expect(idOf(startNextOf(data, "a"))).toBe("b");
  });

  it("never offers the item just finished, when it has no done (Finish)", () => {
    const data = readyCatalog(items, topics, { current: finished("a") });
    expect(startNextOf(data, "a")).toBeNull();
  });

  it("is none when every item of the topic is done", () => {
    const data = readyCatalog(items, topics, {
      waitingDone: ["d"],
      current: finished("d"),
    });
    expect(startNextOf(data, "d")).toBeNull();
  });

  it("is none for an item in no topic", () => {
    const data = readyCatalog(items, topics, { waitingDone: ["o"] });
    expect(startNextOf(data, "o")).toBeNull();
  });

  it("is none for an item that is not live", () => {
    const data = readyCatalog(items, topics);
    expect(startNextOf(data, "gone")).toBeNull();
  });

  it("is offered from the copy on the phone too", () => {
    const data = readyCatalog(items, topics, {
      waitingDone: ["a"],
      fromCopy: true,
    });
    expect(idOf(startNextOf(data, "a"))).toBe("b");
  });
});
