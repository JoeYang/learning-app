import { Script } from "node:vm";
import { describe, expect, it } from "vitest";
import { labScript } from "../src/buy-side-desk/lab-script";

describe("the script of a buy-side lab", () => {
  it("parses as JavaScript with the tools of the order ticket", () => {
    const script = labScript(["size", "check", "hedge", "exit"]);
    // A Script is parsed when it is made, and is never run here.
    expect(() => new Script(script)).not.toThrow();
  });

  it("refuses a tool that it has no script for", () => {
    expect(() => labScript(["size", "nope"])).toThrow(/no tool "nope"/);
  });
});
