import { describe, expect, it } from "vitest";
import { FOUR_PEOPLE, ONE_AGENT_STEP } from "../src/workflow-agents/figures";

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

  it("carries the guide's own words for each role", () => {
    const all = text.join(" ");
    expect(all).toContain("Customer Writes in Gets an answer or a person");
    expect(all).toContain(
      "Agent Reads, checks policy, drafts, asks for refund",
    );
    expect(all).toContain("Approver Sees one card Approve, edit or reject");
    expect(all).toContain(
      "Supervisor Reads samples Fixes policy Turns the dial",
    );
    expect(all).toContain(
      "Builder: wrote the policy, the tools and the gate before any of this ran",
    );
  });

  it("adds no label of its own", () => {
    expect(text.join(" ")).not.toContain("some cases");
  });

  it("is as wide as a phone and describes itself", () => {
    expect(FOUR_PEOPLE).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" /);
    expect(FOUR_PEOPLE).toMatch(/role="img" aria-label="[^"]+"/);
  });

  it("joins each person to the next with an arrow, as the guide's drawing does", () => {
    expect(FOUR_PEOPLE.match(/<line /g)).toHaveLength(3);
    expect(FOUR_PEOPLE.match(/<polygon/g)).toHaveLength(3);
  });

  it("puts the builder in a box of its own, joined to nothing", () => {
    expect(FOUR_PEOPLE.match(/<rect /g)).toHaveLength(5);
    const last = FOUR_PEOPLE.lastIndexOf("<rect ");
    expect(FOUR_PEOPLE.slice(last)).toContain("Builder: wrote the policy,");
    expect(FOUR_PEOPLE.slice(last)).not.toContain("<line ");
  });
});

// Session 2
describe("session 2: one agent step inside a workflow", () => {
  const text = [...ONE_AGENT_STEP.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(
    (match) => match[1],
  );

  it("runs from the trigger to the commit, top to bottom", () => {
    const steps = ["Trigger", "Load case", "Agent step", "Gate", "Commit"];
    const at = steps.map((name) => text.indexOf(name));
    expect(at).not.toContain(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("carries the labels of the guide's drawing", () => {
    for (const label of [
      "new ticket",
      "fixed code",
      "model picks tools",
      "policy",
      "Read tools",
      "order, policy",
      "Person",
      "if needed",
    ])
      expect(text).toContain(label);
  });

  it("marks only the agent step as chosen by a model", () => {
    expect(ONE_AGENT_STEP.match(/class="part on"/g)).toHaveLength(1);
  });

  it("is as wide as a phone and describes itself", () => {
    expect(ONE_AGENT_STEP).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" /);
    expect(ONE_AGENT_STEP).toMatch(/role="img" aria-label="[^"]+"/);
  });
});
