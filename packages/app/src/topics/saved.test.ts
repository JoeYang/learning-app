import { describe, expect, it } from "vitest";
import { ContentError } from "../content/source";
import { itemsOf, readyCatalog, topicOf } from "../testing/topics";
import { savedOnDevice } from "./saved";

const ids = (items: readonly { manifest: { id: string } }[]) =>
  items.map((i) => i.manifest.id);

describe("savedOnDevice", () => {
  const data = readyCatalog(
    itemsOf("a", "b", "c", "d"),
    [topicOf("t", [["One", ["a", "b"]]])],
    {},
  );

  it("lists the downloaded items, those in a topic and those in no topic, in the order of the downloads", () => {
    expect(ids(savedOnDevice(data, ["a", "c", "d"]))).toEqual(["a", "c", "d"]);
    expect(ids(savedOnDevice(data, ["d", "b"]))).toEqual(["d", "b"]);
  });

  it("lists nothing when nothing was downloaded", () => {
    expect(savedOnDevice(data, [])).toEqual([]);
  });

  it("leaves out an id that is not a live item of the catalog", () => {
    expect(ids(savedOnDevice(data, ["gone", "b"]))).toEqual(["b"]);
  });

  it("lists nothing while the catalog loads, or when a route failed", () => {
    expect(savedOnDevice({ status: "loading" }, ["a"])).toEqual([]);
    expect(
      savedOnDevice(
        {
          status: "failed",
          route: "topics",
          error: new ContentError("status", "down", { status: 503 }),
        },
        ["a"],
      ),
    ).toEqual([]);
  });

  it("lists each item once", () => {
    expect(ids(savedOnDevice(data, ["a", "a"]))).toEqual(["a"]);
  });
});
