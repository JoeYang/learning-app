import { describe, expect, it } from "vitest";
import { FOUR_PEOPLE } from "../src/workflow-agents/figures";

describe("session 1: one case, four people's views", () => {
  const text = [...FOUR_PEOPLE.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(
    (match) => match[1],
  );

  it("names the four people from top to bottom, then the builder", () => {
    const names = ["Customer", "Agent", "Approver", "Supervisor"];
    const at = names.map((name) => text.indexOf(name));
    expect(at).not.toContain(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    const builder = text.findIndex((line) => line?.startsWith("Builder: "));
    expect(builder).toBeGreaterThan(text.indexOf("Supervisor"));
  });

  it("carries the labels of each role", () => {
    const all = text.join(" ");
    expect(all).toContain("reads, checks policy, drafts, asks for refund");
    expect(all).toContain("reads samples, fixes policy, turns the dial");
    expect(all).toContain(
      "Builder: wrote the policy, tools and gate beforehand",
    );
  });

  it("is as wide as a phone and describes itself", () => {
    expect(FOUR_PEOPLE).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" /);
    expect(FOUR_PEOPLE).toMatch(/role="img" aria-label="[^"]+"/);
  });

  it("does not show the supervisor as fed only by the approver", () => {
    expect(FOUR_PEOPLE.match(/<polygon/g)).toHaveLength(2);
  });
});
