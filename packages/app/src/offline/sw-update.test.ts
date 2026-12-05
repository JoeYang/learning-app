import { describe, expect, it } from "vitest";
import type { Route } from "../route";
import { mayApplyUpdate } from "./sw-update";

describe("mayApplyUpdate", () => {
  it("allows the update on Home", () => {
    expect(mayApplyUpdate({ kind: "home" })).toBe(true);
  });

  it.each<Route>([
    { kind: "session" },
    { kind: "start", item: "observer-deck" },
    { kind: "look", item: "observer-deck", slide: 2 },
    { kind: "library" },
    { kind: "progress" },
  ])("holds the update on the route %j", (route) => {
    expect(mayApplyUpdate(route)).toBe(false);
  });
});
