import { describe, expect, it } from "vitest";
import { ContentError } from "../content/source";
import {
  doneOnServer,
  halfFinished,
  itemsOf,
  readyCatalog,
  topicOf,
} from "../testing/topics";
import { pageTitle, topicPageView } from "./topic-page";
import type { TopicPage, TopicPageView } from "./views";

/** The page of a topic that loaded; it fails the test when it is not `ready`. */
function page(view: TopicPageView): TopicPage {
  if (view.status !== "ready") throw new Error(`the view is ${view.status}`);
  return view;
}

const items = itemsOf("a", "b", "c", "d", "e");
/** Topic `t`: phase One has b and a, phase Two has c, then d and e are in no topic. */
const topics = [
  topicOf("t", [
    ["One", ["b", "a"]],
    ["Two", ["c"]],
  ]),
];
const view = (over: Parameters<typeof readyCatalog>[2] = {}, id = "t") =>
  topicPageView(readyCatalog(items, topics, over), id);

describe("topic page: loading, failure and an unknown topic", () => {
  it("is loading while the catalog loads", () => {
    expect(topicPageView({ status: "loading" }, "t")).toEqual({
      status: "loading",
    });
  });

  it("passes a failed route through, with no part of the topic", () => {
    const error = new ContentError(
      "status",
      "The list of topics: the server answered 503.",
      { status: 503 },
    );
    expect(
      topicPageView({ status: "failed", route: "topics", error }, "t"),
    ).toEqual({ status: "failed", route: "topics", error });
  });

  it("says that a topic is unknown when the catalog has no live topic of that id", () => {
    expect(view({}, "nope")).toEqual({ status: "unknown", id: "nope" });
  });
});

describe("topic page: its title", () => {
  it("is the topic's title once it loaded", () => {
    expect(pageTitle(view())).toBe("Topic t");
  });

  it("is Topic while it loads, when a route failed and for an unknown topic", () => {
    const error = new ContentError("offline", "no connection");
    for (const shown of [
      topicPageView({ status: "loading" }, "t"),
      topicPageView({ status: "failed", route: "topics", error }, "t"),
      view({}, "nope"),
    ]) {
      expect(pageTitle(shown)).toBe("Topic");
    }
  });
});

describe("topic page: the topic", () => {
  it("has the topic, with its summary, done and total", () => {
    const shown = page(
      view({ progress: { progress: [doneOnServer("a")] }, fromCopy: true }),
    );
    expect(shown.topic.topic.summary).toBe("What t is about.");
    expect([shown.topic.done, shown.topic.total]).toEqual([1, 3]);
    expect(shown.count).toBe("1 of 3 done");
    expect(shown.fromCopy).toBe(true);
  });

  it("lists the phases in order with their titles and done counts, and each phase's items in the topic's order", () => {
    const shown = page(
      view({ progress: { progress: [doneOnServer("a"), doneOnServer("b")] } }),
    );
    expect(
      shown.phases.map((p) => [
        p.title,
        p.done,
        p.total,
        p.items.map((l) => [l.item.manifest.id, l.item.done]),
      ]),
    ).toEqual([
      [
        "One",
        2,
        2,
        [
          ["b", true],
          ["a", true],
        ],
      ],
      ["Two", 0, 1, [["c", false]]],
    ]);
  });

  it("lets any item be started, a done one too", () => {
    const shown = page(view({ progress: { progress: [doneOnServer("b")] } }));
    expect(
      shown.phases.flatMap((p) => p.items.map((l) => [l.action, l.href])),
    ).toEqual([
      ["Start", "#/start/b"],
      ["Start", "#/start/a"],
      ["Start", "#/start/c"],
    ]);
  });

  it("resumes the half-finished item where its session is", () => {
    const shown = page(view({ current: halfFinished("a") }));
    const a = shown.phases[0]?.items[1];
    expect([a?.item.manifest.id, a?.action, a?.href]).toEqual([
      "a",
      "Resume",
      "#/session",
    ]);
  });

  it("says nothing of missing items when every item the topic lists is live", () => {
    expect(page(view()).missing).toBeNull();
  });

  it("says how many of the items the topic lists are not in the Library now", () => {
    const one = topicPageView(
      readyCatalog(items, [topicOf("t", [["One", ["a", "gone"]]])]),
      "t",
    );
    expect(page(one).missing).toBe("1 of its items is not in the Library now.");
    const two = topicPageView(
      readyCatalog(items, [
        topicOf("t", [
          ["One", ["gone-1", "a"]],
          ["Two", ["gone-2"]],
        ]),
      ]),
      "t",
    );
    expect(page(two).missing).toBe(
      "2 of its items are not in the Library now.",
    );
    // The phase with no live item is left out.
    expect(page(two).phases.map((p) => p.title)).toEqual(["One"]);
  });
});

describe("topic page: Continue", () => {
  it("goes to the first item that is not done, in phase order", () => {
    const shown = page(view({ progress: { progress: [doneOnServer("b")] } }));
    expect(shown.next?.item.manifest.id).toBe("a");
    expect(shown.next?.href).toBe("#/start/a");
    expect(shown.instead).toBeNull();
  });

  it("goes back to the half-finished item's session, even when an earlier item is not done", () => {
    const shown = page(view({ current: halfFinished("c") }));
    expect(shown.next).toMatchObject({ action: "Resume", href: "#/session" });
    expect(shown.next?.item.manifest.id).toBe("c");
  });

  it("counts a done that waits in the outbox", () => {
    const shown = page(view({ waitingDone: ["b", "a"] }));
    expect(shown.next?.item.manifest.id).toBe("c");
  });

  it("is none for a finished topic, which says every item is done instead", () => {
    const shown = page(
      view({
        progress: {
          progress: [doneOnServer("a"), doneOnServer("b"), doneOnServer("c")],
        },
      }),
    );
    expect(shown.next).toBeNull();
    expect(shown.instead).toBe("Every item is done.");
  });

  it("is none for a topic with no live item, which says once, in its place, that it has nothing to study", () => {
    const shown = page(
      topicPageView(
        readyCatalog(items, [topicOf("gone", [["One", ["x", "y"]]])]),
        "gone",
      ),
    );
    expect(shown.next).toBeNull();
    expect(shown.phases).toEqual([]);
    expect(shown.instead).toBe("This topic has no items to study now.");
    // Not "No items to study" and "2 of its items are not in the Library now." as well.
    expect(shown.count).toBeNull();
    expect(shown.missing).toBeNull();
  });
});
