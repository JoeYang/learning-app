import { describe, expect, it } from "vitest";
import { ContentError } from "../content/source";
import type { SessionState } from "../session/types";
import { deckManifest, sessionState } from "../testing/fixtures";
import {
  doneOnServer,
  halfFinished,
  itemsOf,
  readyCatalog,
  topicOf,
} from "../testing/topics";
import { homeView, sessionCardOf } from "./home";
import type { HomeShelves, HomeView } from "./views";

/** The view of a catalog that loaded; it fails the test when it is not `ready`. */
function shelves(view: HomeView): HomeShelves {
  if (view.status !== "ready") throw new Error(`the view is ${view.status}`);
  return view;
}

const ids = (rows: readonly { topic: { topic: { id: string } } }[]) =>
  rows.map((r) => r.topic.topic.id);

const items = itemsOf("a", "b", "c", "d", "e", "f", "o");

/**
 * Topics `started` (a done, b, c), `half` (d half-finished when the session is of d), `fresh`
 * (e) and `finished` (f done), all for the phone; item o is in no topic.
 */
const topics = [
  topicOf("started", [
    ["One", ["a", "b"]],
    ["Two", ["c"]],
  ]),
  topicOf("half", [["One", ["d"]]]),
  topicOf("fresh", [["One", ["e"]]]),
  topicOf("finished", [["One", ["f"]]]),
];
const progress = {
  progress: [doneOnServer("a"), doneOnServer("f")],
};

/** Home over these topics, with `session` as this phone's current session in both. */
const home = (
  session: SessionState | null,
  screen: "phone" | "desktop" = "phone",
) =>
  shelves(
    homeView(
      readyCatalog(items, topics, { progress, current: session }),
      screen,
      session,
    ),
  );

describe("Home: loading and failure", () => {
  it("is loading while the catalog loads", () => {
    expect(homeView({ status: "loading" }, "phone", null)).toEqual({
      status: "loading",
    });
  });

  it("passes a failed route through, with no topic", () => {
    const error = new ContentError(
      "status",
      "The progress: the server answered 503.",
      {
        status: 503,
      },
    );
    const view = homeView(
      { status: "failed", route: "progress", error },
      "phone",
      null,
    );
    expect(view).toEqual({ status: "failed", route: "progress", error });
    expect(view).not.toHaveProperty("topics");
  });

  it("says when the catalog is the copy on the phone", () => {
    const view = shelves(
      homeView(
        readyCatalog(items, topics, { progress, fromCopy: true }),
        "phone",
        null,
      ),
    );
    expect(view.fromCopy).toBe(true);
  });
});

describe("Home: the topics in progress", () => {
  it("lists only the topics started and not finished, in the server's order, with done of total", () => {
    const view = home(halfFinished("d"));
    expect(ids(view.topics)).toEqual(["started", "half"]);
    expect(view.topics.map((r) => [r.topic.topic.title, r.count])).toEqual([
      ["Topic started", "1 of 3 done"],
      ["Topic half", "0 of 1 done"],
    ]);
  });

  it("leaves out new topics, finished topics and topics with no live item", () => {
    const view = shelves(
      homeView(
        readyCatalog(
          items,
          [...topics, topicOf("gone", [["One", ["retired"]]])],
          {
            progress,
          },
        ),
        "phone",
        null,
      ),
    );
    expect(ids(view.topics)).toEqual(["started"]);
  });

  it("resumes at the first item not done, in phase order, with Start", () => {
    const [row] = home(null).topics;
    expect(row?.resume).toMatchObject({ action: "Start", href: "#/start/b" });
    expect(row?.resume?.item.manifest.id).toBe("b");
  });

  it("resumes at the half-finished item, back in its session", () => {
    const view = home(halfFinished("c"));
    const started = view.topics.find((r) => r.topic.topic.id === "started");
    expect(started?.resume).toMatchObject({
      action: "Resume",
      href: "#/session",
    });
    expect(started?.resume?.item.manifest.id).toBe("c");
  });

  it("folds the desktop topics in progress on a phone, and the phone ones on a desktop", () => {
    // Each topic has a done item and one that is not: in progress.
    const twoEach = readyCatalog(
      items,
      [
        topicOf("desk", [["One", ["b", "d"]]], "desktop"),
        topicOf("phone", [["One", ["c", "f"]]], "phone"),
        topicOf("desk-new", [["One", ["e"]]], "desktop"),
      ],
      { progress: { progress: [doneOnServer("b"), doneOnServer("c")] } },
    );
    const phone = shelves(homeView(twoEach, "phone", null));
    expect(ids(phone.topics)).toEqual(["phone"]);
    expect(phone.folded.screen).toBe("desktop");
    expect(ids(phone.folded.topics)).toEqual(["desk"]);
    const desktop = shelves(homeView(twoEach, "desktop", null));
    expect(ids(desktop.topics)).toEqual(["desk"]);
    expect(desktop.folded.screen).toBe("phone");
    expect(ids(desktop.folded.topics)).toEqual(["phone"]);
  });

  it("is empty when no topic is in progress, here or folded", () => {
    const view = shelves(
      homeView(
        readyCatalog(items, [topicOf("fresh", [["One", ["e"]]])]),
        "phone",
        null,
      ),
    );
    expect(view.topics).toEqual([]);
    expect(view.folded.topics).toEqual([]);
    expect(view.elsewhere).toBeNull();
    expect(view.empty).toBe(true);
  });

  it("is not empty when only a folded topic is in progress", () => {
    const view = shelves(
      homeView(
        readyCatalog(
          items,
          [topicOf("desk", [["One", ["a", "b"]]], "desktop")],
          {
            progress,
          },
        ),
        "phone",
        null,
      ),
    );
    expect(view.topics).toEqual([]);
    expect(ids(view.folded.topics)).toEqual(["desk"]);
    expect(view.empty).toBe(false);
  });
});

describe("Home: one session at a time", () => {
  it("with no session in progress, every Resume can be tapped", () => {
    expect(home(null).topics.map((r) => r.resumeDisabled)).toEqual([false]);
  });

  it("while a session is in progress, Resume on another topic is disabled, and on its own topic is not", () => {
    const view = home(halfFinished("d"));
    expect(
      view.topics.map((r) => [r.topic.topic.id, r.resumeDisabled]),
    ).toEqual([
      ["started", true],
      ["half", false],
    ]);
    expect(view.elsewhere).toBeNull();
  });

  it("disables Resume in the fold too, and leaves the folded topic of the session open", () => {
    const desk = readyCatalog(
      items,
      [
        topicOf("started", [["One", ["a", "b"]]]),
        topicOf("desk", [["One", ["d"]]], "desktop"),
      ],
      { progress, current: halfFinished("d") },
    );
    const view = shelves(homeView(desk, "phone", halfFinished("d")));
    expect(view.topics.map((r) => r.resumeDisabled)).toEqual([true]);
    expect(view.folded.topics.map((r) => r.resumeDisabled)).toEqual([false]);
    expect(view.elsewhere).toBeNull();
  });

  it("a finished session left on its done screen holds nothing up, and stays in reach on its own", () => {
    const finished = sessionState({
      manifest: deckManifest({ id: "b" }),
      finishedAt: "2026-12-09T10:00:00.000Z",
    });
    const view = home(finished);
    expect(view.topics.map((r) => r.resumeDisabled)).toEqual([false]);
    // Its topic's Resume starts the next item: the done screen is reached on its own.
    expect(view.topics[0]?.resume?.action).toBe("Start");
    expect(view.elsewhere?.id).toBe(finished.id);
    expect(view.empty).toBe(false);
  });

  it("shows a session of an item in no topic on its own, and disables every topic's Resume", () => {
    const view = home(halfFinished("o"));
    expect(view.elsewhere?.manifest.id).toBe("o");
    expect(view.topics.map((r) => r.resumeDisabled)).toEqual([true]);
    expect(view.empty).toBe(false);
  });

  it("shows a session of an item that is not live on its own", () => {
    const view = home(halfFinished("retired"));
    expect(view.elsewhere?.manifest.id).toBe("retired");
    expect(view.topics.map((r) => r.resumeDisabled)).toEqual([true]);
  });

  it("shows a session of a finished topic's item, studied again, on its own: that topic is not listed", () => {
    const view = home(halfFinished("f"));
    expect(ids(view.topics)).toEqual(["started"]);
    expect(view.elsewhere?.manifest.id).toBe("f");
  });

  it("is not empty with only a session on its own", () => {
    const view = shelves(
      homeView(
        readyCatalog(items, [], { current: halfFinished("o") }),
        "phone",
        halfFinished("o"),
      ),
    );
    expect(view.topics).toEqual([]);
    expect(view.elsewhere?.manifest.id).toBe("o");
    expect(view.empty).toBe(false);
  });
});

describe("Home: the session on its own, whatever the catalog", () => {
  const error = new ContentError(
    "offline",
    "The list of items: there is no connection.",
  );

  it("shows the current session when a route failed, so that it is never out of reach", () => {
    const failed = homeView(
      { status: "failed", route: "items", error },
      "phone",
      null,
    );
    expect(sessionCardOf(failed, halfFinished("d"))?.manifest.id).toBe("d");
    expect(sessionCardOf(failed, null)).toBeNull();
  });

  it("shows nothing on its own while the catalog loads: a topic may hold the session", () => {
    expect(sessionCardOf({ status: "loading" }, halfFinished("d"))).toBeNull();
  });

  it("once the catalog is there, shows the session that no listed topic holds", () => {
    expect(
      sessionCardOf(home(halfFinished("o")), halfFinished("o"))?.manifest.id,
    ).toBe("o");
    expect(
      sessionCardOf(home(halfFinished("d")), halfFinished("d")),
    ).toBeNull();
  });
});
