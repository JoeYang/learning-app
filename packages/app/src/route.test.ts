import { describe, expect, it } from "vitest";
import {
  homeHash,
  libraryHash,
  lookHash,
  parseHash,
  progressHash,
  sessionHash,
  startHash,
  settingsHash,
  TABS,
  topicHash,
} from "./route";

describe("parseHash", () => {
  it.each(["", "#", "#/", "/"])("%j is the home screen", (hash) => {
    expect(parseHash(hash)).toEqual({ kind: "home" });
  });

  it("reads #/library and #/progress", () => {
    expect(parseHash("#/library")).toEqual({ kind: "library" });
    expect(parseHash("#/progress")).toEqual({ kind: "progress" });
    expect(libraryHash()).toBe("#/library");
    expect(progressHash()).toBe("#/progress");
  });

  it.each(["#/library/x", "#/progress/x", "#/library/", "#/Library"])(
    "%j goes home",
    (hash) => {
      expect(parseHash(hash)).toEqual({ kind: "home" });
    },
  );

  it("reads #/session", () => {
    expect(parseHash("#/session")).toEqual({ kind: "session" });
  });

  it("reads #/start/<item>", () => {
    expect(parseHash("#/start/java-observer-1")).toEqual({
      kind: "start",
      item: "java-observer-1",
    });
  });

  it("reads #/look/<item>/<slide>", () => {
    expect(parseHash("#/look/java-observer-1/4")).toEqual({
      kind: "look",
      item: "java-observer-1",
      slide: 4,
    });
  });

  it("reads #/topic/<topic>", () => {
    expect(parseHash("#/topic/java-patterns")).toEqual({
      kind: "topic",
      topic: "java-patterns",
    });
    expect(parseHash(topicHash("java-patterns"))).toEqual({
      kind: "topic",
      topic: "java-patterns",
    });
    expect(topicHash("java-patterns")).toBe("#/topic/java-patterns");
  });

  it.each([
    "#/topic",
    "#/topic/",
    "#/topic/a/b",
    "#/topic/Bad_Id",
    "#/topic/a%2Fb",
    "#/topic/%zz",
    `#/topic/${"a".repeat(65)}`,
  ])("a topic address that is not one slug (%j) goes home", (hash) => {
    expect(parseHash(hash)).toEqual({ kind: "home" });
  });

  it("decodes an id that is written with percent codes", () => {
    expect(parseHash("#/start/java%2Dobserver%2D1")).toEqual({
      kind: "start",
      item: "java-observer-1",
    });
    expect(parseHash("#/look/obs%2D1/12")).toEqual({
      kind: "look",
      item: "obs-1",
      slide: 12,
    });
  });

  it.each([
    "#/nowhere",
    "#/Session",
    "#/session/",
    "#/session/extra",
    "#/start",
    "#/start/",
    "#/start/a/b",
    "#/look",
    "#/look/a",
    "#/look/a/",
    "#/look/a/1/2",
    "#session",
    "#//session",
    "#/%",
    "#/__proto__",
    "#/constructor",
  ])("%j goes home", (hash) => {
    expect(parseHash(hash)).toEqual({ kind: "home" });
  });

  it.each([
    "#/start/Bad_Id",
    "#/start/UPPER",
    "#/start/-a",
    "#/start/a--b",
    "#/start/a b",
    "#/start/%E0%A4%A",
    "#/start/%zz",
    "#/start/..%2F..%2Fetc",
    "#/start/a%2Fb",
    `#/start/${"a".repeat(65)}`,
  ])("an item id that is not a slug (%j) goes home", (hash) => {
    expect(parseHash(hash)).toEqual({ kind: "home" });
  });

  it("takes an item id of exactly 64 characters", () => {
    const item = "a".repeat(64);
    expect(parseHash(`#/start/${item}`)).toEqual({ kind: "start", item });
  });

  it.each(["0", "-1", "1.5", "abc", "", "01", "1e3", "+2", "0x10", " 3", "3 "])(
    "a bad slide (%j) goes home",
    (slide) => {
      expect(parseHash(`#/look/obs-1/${encodeURIComponent(slide)}`)).toEqual({
        kind: "home",
      });
    },
  );

  it("refuses a slide that is too big to be exact", () => {
    expect(parseHash("#/look/obs-1/9007199254740993")).toEqual({
      kind: "home",
    });
  });

  it("takes slide 1", () => {
    expect(parseHash("#/look/obs-1/1")).toEqual({
      kind: "look",
      item: "obs-1",
      slide: 1,
    });
  });
});

describe("the hash builders", () => {
  it("make hashes that parseHash reads back", () => {
    expect(parseHash(homeHash())).toEqual({ kind: "home" });
    expect(parseHash(sessionHash())).toEqual({ kind: "session" });
    expect(parseHash(startHash("obs-1"))).toEqual({
      kind: "start",
      item: "obs-1",
    });
    expect(parseHash(lookHash("obs-1", 7))).toEqual({
      kind: "look",
      item: "obs-1",
      slide: 7,
    });
  });

  it("reads the settings screen, and only the exact address", () => {
    expect(parseHash("#/settings")).toEqual({ kind: "settings" });
    expect(parseHash("#/settings/x")).toEqual({ kind: "home" });
    expect(settingsHash()).toBe("#/settings");
  });

  it("write the routes of the design", () => {
    expect(homeHash()).toBe("#/");
    expect(sessionHash()).toBe("#/session");
    expect(startHash("obs-1")).toBe("#/start/obs-1");
    expect(lookHash("obs-1", 7)).toBe("#/look/obs-1/7");
  });
});

describe("the tabs", () => {
  it("are Home, Library and Progress, each with its id and its address", () => {
    expect(
      TABS.map(({ tab, label, href }) => ({ tab, label, href: href() })),
    ).toEqual([
      { tab: "home", label: "Home", href: "#/" },
      { tab: "library", label: "Library", href: "#/library" },
      { tab: "progress", label: "Progress", href: "#/progress" },
    ]);
  });

  it("leave no tab named Today, by its id or its label", () => {
    for (const { tab, label } of TABS) {
      expect(tab).not.toMatch(/today/i);
      expect(label).not.toMatch(/today/i);
    }
  });
});
