import { describe, expect, it } from "vitest";
import { ContentError } from "../content/source";
import type { CatalogData } from "../catalog/catalog";
import {
  doneOnServer,
  halfFinished,
  itemsOf,
  readyCatalog,
  topicOf,
} from "../testing/topics";
import { countOf, foldLabel, foldName, libraryView, tagOf } from "./library";
import type { LibraryShelves, LibraryView } from "./views";

/** The view of a catalog that loaded; it fails the test when it is not `ready`. */
function shelves(view: LibraryView): LibraryShelves {
  if (view.status !== "ready") throw new Error(`the view is ${view.status}`);
  return view;
}

const ids = (topics: readonly { topic: { id: string } }[]) =>
  topics.map((t) => t.topic.id);

describe("Library: loading and failure", () => {
  it("is loading while the catalog loads", () => {
    expect(libraryView({ status: "loading" }, "phone")).toEqual({
      status: "loading",
    });
  });

  it("shows a clear failed state when the topics fail to load: the route, its words and no topic or Other", () => {
    const error = new ContentError(
      "status",
      "The list of topics: the server answered 503.",
      { status: 503 },
    );
    const data: CatalogData = { status: "failed", route: "topics", error };
    const view = libraryView(data, "phone");
    expect(view).toEqual({ status: "failed", route: "topics", error });
    // Nothing partial: with no topics every item would sit under "Other".
    expect(view).not.toHaveProperty("other");
    expect(view).not.toHaveProperty("topics");
  });

  it("passes a failure of the progress or the items through the same way", () => {
    for (const route of ["items", "progress"] as const) {
      const error = new ContentError("offline", "no connection");
      expect(
        libraryView({ status: "failed", route, error }, "desktop"),
      ).toEqual({ status: "failed", route, error });
    }
  });
});

describe("Library: the topics", () => {
  const items = itemsOf("a", "b", "c", "d", "e", "f");

  it("lists the topics with their done and total, in the server's order, finished last", () => {
    const view = shelves(
      libraryView(
        readyCatalog(
          items,
          [
            topicOf("done-first", [["One", ["a"]]]),
            topicOf("half", [["One", ["b", "c"]]]),
            topicOf("fresh", [["One", ["d"]]]),
          ],
          { progress: { progress: [doneOnServer("a"), doneOnServer("b")] } },
        ),
        "phone",
      ),
    );
    expect(ids(view.topics)).toEqual(["half", "fresh", "done-first"]);
    expect(view.topics.map((t) => [t.done, t.total, t.state])).toEqual([
      [1, 2, "in-progress"],
      [0, 1, "new"],
      [1, 1, "finished"],
    ]);
  });

  it("puts a topic with no live item after the finished ones", () => {
    const view = shelves(
      libraryView(
        readyCatalog(
          items,
          [
            topicOf("empty", [["Gone", ["retired"]]]),
            topicOf("finished", [["One", ["a"]]]),
            topicOf("open", [["One", ["b"]]]),
          ],
          { progress: { progress: [doneOnServer("a")] } },
        ),
        "phone",
      ),
    );
    expect(ids(view.topics)).toEqual(["open", "finished", "empty"]);
  });

  it("counts an item whose done waits in the outbox, and keeps a half-finished topic with the open ones", () => {
    const view = shelves(
      libraryView(
        readyCatalog(
          items,
          [
            topicOf("waiting", [["One", ["a"]]]),
            topicOf("half", [["One", ["b"]]]),
          ],
          { waitingDone: ["a"], current: halfFinished("b") },
        ),
        "phone",
      ),
    );
    expect(ids(view.topics)).toEqual(["half", "waiting"]);
    expect(view.topics[1]?.state).toBe("finished");
  });

  it("folds the desktop topics on a phone, in the same order, finished last", () => {
    const view = shelves(
      libraryView(
        readyCatalog(
          items,
          [
            topicOf("desk-done", [["One", ["a"]]], "desktop"),
            topicOf("phone-1", [["One", ["b"]]], "phone"),
            topicOf("desk-open", [["One", ["c"]]], "desktop"),
          ],
          { progress: { progress: [doneOnServer("a")] } },
        ),
        "phone",
      ),
    );
    expect(ids(view.topics)).toEqual(["phone-1"]);
    expect(view.folded.screen).toBe("desktop");
    expect(ids(view.folded.topics)).toEqual(["desk-open", "desk-done"]);
  });

  it("folds the phone topics on a desktop", () => {
    const view = shelves(
      libraryView(
        readyCatalog(items, [
          topicOf("phone-1", [["One", ["a"]]], "phone"),
          topicOf("desk-1", [["One", ["b"]]], "desktop"),
          topicOf("phone-2", [["One", ["c"]]], "phone"),
        ]),
        "desktop",
      ),
    );
    expect(ids(view.topics)).toEqual(["desk-1"]);
    expect(view.folded.screen).toBe("phone");
    expect(ids(view.folded.topics)).toEqual(["phone-1", "phone-2"]);
  });

  it("puts the items in no topic under Other, in the order of the index", () => {
    const view = shelves(
      libraryView(
        readyCatalog(itemsOf("x", "a", "y", "b"), [
          topicOf("t", [["One", ["b", "a"]]]),
        ]),
        "phone",
      ),
    );
    expect(view.other.map((l) => l.item.manifest.id)).toEqual(["x", "y"]);
    expect(view.empty).toBe(false);
  });

  it("opens an item of Other as a topic page does: Start, or Resume for the half-finished one", () => {
    const view = shelves(
      libraryView(
        readyCatalog(itemsOf("x", "y", "z"), [], {
          progress: { progress: [doneOnServer("z")] },
          current: halfFinished("y"),
        }),
        "phone",
      ),
    );
    expect(
      view.other.map((l) => [l.item.manifest.id, l.action, l.href]),
    ).toEqual([
      ["x", "Start", "#/start/x"],
      ["y", "Resume", "#/session"],
      ["z", "Start", "#/start/z"],
    ]);
  });

  it("says when the catalog is the copy on the phone", () => {
    const copy = shelves(
      libraryView(readyCatalog(items, [], { fromCopy: true }), "phone"),
    );
    expect(copy.fromCopy).toBe(true);
    const fresh = shelves(libraryView(readyCatalog(items, []), "phone"));
    expect(fresh.fromCopy).toBe(false);
  });

  it("is empty with no topic and no item", () => {
    const view = shelves(libraryView(readyCatalog(itemsOf(), []), "phone"));
    expect(view).toMatchObject({
      topics: [],
      folded: { screen: "desktop", topics: [] },
      other: [],
      empty: true,
    });
  });

  it("is not empty with only a topic of the other screen, or only a topic with no live item", () => {
    for (const topic of [
      topicOf("desk", [["One", ["a"]]], "desktop"),
      topicOf("gone", [["One", ["retired"]]]),
    ]) {
      const view = shelves(
        libraryView(readyCatalog(itemsOf("a"), [topic]), "phone"),
      );
      expect(view.empty).toBe(false);
    }
  });
});

describe("Library: the words", () => {
  const one = (progress: string[], topicItems: string[]) => {
    const view = shelves(
      libraryView(
        readyCatalog(
          itemsOf("a", "b", "c"),
          [topicOf("t", [["One", topicItems]])],
          {
            progress: { progress: progress.map(doneOnServer) },
          },
        ),
        "phone",
      ),
    );
    const topic = view.topics[0];
    if (topic === undefined) throw new Error("no topic");
    return topic;
  };

  it("counts done of total", () => {
    expect(countOf(one(["a"], ["a", "b", "c"]))).toBe("1 of 3 done");
    expect(countOf(one([], ["a"]))).toBe("0 of 1 done");
  });

  it("says that a topic with no live item has nothing to study, and gives it no tag", () => {
    const empty = one([], ["retired"]);
    expect(countOf(empty)).toBe("No items to study");
    expect(tagOf(empty)).toBeNull();
  });

  it("tags a topic new, in progress or finished", () => {
    expect(tagOf(one([], ["a", "b"]))).toBe("new");
    expect(tagOf(one(["a"], ["a", "b"]))).toBe("in progress");
    expect(tagOf(one(["a", "b"], ["a", "b"]))).toBe("finished");
  });

  it("names the fold by its screen and counts its topics", () => {
    expect(foldLabel({ screen: "desktop", topics: [one([], ["a"])] })).toBe(
      "Desktop topics (1)",
    );
    expect(foldLabel({ screen: "phone", topics: [] })).toBe("Phone topics (0)");
  });

  it("names the list inside the fold by its screen", () => {
    expect(foldName("desktop")).toBe("Desktop topics");
    expect(foldName("phone")).toBe("Phone topics");
  });
});
