import { describe, expect, it } from "vitest";
import { ContentError } from "../content/source";
import {
  doneOnServer,
  halfFinished,
  itemsOf,
  readyCatalog,
  topicOf,
} from "../testing/topics";
import { homeAsideOf } from "./home-aside";
import { homeView } from "./home";

const items = itemsOf("a", "b", "c", "d", "o");
/** `phone` (a done, b) and `desk` (c done, d) are in progress; `fresh` (o) is new. */
const topics = [
  topicOf("phone", [["One", ["a", "b"]]]),
  topicOf("desk", [["One", ["c", "d"]]], "desktop"),
  topicOf("fresh", [["One", ["o"]]]),
];
const progress = { progress: [doneOnServer("a"), doneOnServer("c")] };

/** The list with `current` as the half-finished session, and `item` named by the screen. */
const aside = ({ item, current }: { item?: string; current?: string }) =>
  homeAsideOf(
    homeView(
      readyCatalog(items, topics, {
        progress,
        current: current === undefined ? null : halfFinished(current),
      }),
      "phone",
      null,
    ),
    item,
  );

describe("homeAsideOf: Home's list beside a session", () => {
  it("is nothing while the catalog loads, and when a route failed", () => {
    expect(homeAsideOf({ status: "loading" })).toBeNull();
    const error = new ContentError("offline", "no connection");
    expect(
      homeAsideOf(
        homeView({ status: "failed", route: "topics", error }, "phone", null),
        "a",
      ),
    ).toBeNull();
  });

  it("lists every topic in progress, this screen's and then the folded ones, with done of total", () => {
    expect(aside({})).toEqual([
      {
        id: "phone",
        title: "Topic phone",
        count: "1 of 2 done",
        playing: false,
      },
      { id: "desk", title: "Topic desk", count: "1 of 2 done", playing: false },
    ]);
  });

  it("marks the topic of the half-finished session", () => {
    expect(aside({ current: "d" })?.map((t) => [t.id, t.playing])).toEqual([
      ["phone", false],
      ["desk", true],
    ]);
  });

  it("lists a new topic once its item is playing: it is in progress then", () => {
    // A phone topic: with this screen's, before the folded desktop one.
    expect(aside({ current: "o" })?.map((t) => [t.id, t.playing])).toEqual([
      ["phone", false],
      ["fresh", true],
      ["desk", false],
    ]);
  });

  it("marks the topic of an item looked at again, with no session of it", () => {
    expect(aside({ item: "b" })?.map((t) => [t.id, t.playing])).toEqual([
      ["phone", true],
      ["desk", false],
    ]);
  });

  it("marks nothing for an item in no listed topic", () => {
    expect(aside({ item: "gone" })?.some((t) => t.playing)).toBe(false);
  });
});
