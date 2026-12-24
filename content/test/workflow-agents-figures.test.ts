import { describe, expect, it } from "vitest";
import {
  DESIGNED_DECISIONS,
  EIGHT_BOXES,
  FOUR_PEOPLE,
  ONE_AGENT_STEP,
  STAIRCASE,
} from "../src/workflow-agents/figures";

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

// Session 9
describe("session 9: the eight boxes", () => {
  const text = [...EIGHT_BOXES.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(
    (match) => match[1],
  );
  const all = text.join(" ");

  it("keeps every label of the guide's drawing, word for word", () => {
    for (const label of [
      "1 Triggers",
      "event, schedule, chat",
      "2 Orchestration",
      "durable workflow, retries, waits",
      "7 Human inbox",
      "approve, answer, take over",
      "3 Agent runtime",
      "model, loop, context, limits",
      "4 Tool gateway",
      "schemas, policy checks, credentials",
      "5 Sandbox",
      "files, network limits",
      "Systems of record",
      "orders, payments, CRM",
      "6 Identity and policy: who the agent is, what it may do",
      "8 Observability and evals: traces, metrics, tests",
    ])
      expect(all).toContain(label);
  });

  it("marks only the box that holds the model", () => {
    expect(EIGHT_BOXES.match(/class="part on"/g)).toHaveLength(1);
    const marked = EIGHT_BOXES.slice(EIGHT_BOXES.indexOf('class="part on"'));
    expect(marked.indexOf("3 Agent runtime")).toBeGreaterThan(-1);
    expect(marked.indexOf("3 Agent runtime")).toBeLessThan(
      marked.indexOf("<rect"),
    );
  });

  it("links the boxes with the six arrows of the guide's drawing", () => {
    const boxes = [
      ...EIGHT_BOXES.matchAll(
        /<rect [^>]*x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"\/><text[^>]*>([^<]*)/g,
      ),
    ].map(([, x, y, w, h, name]) => ({
      name,
      left: Number(x),
      top: Number(y),
      right: Number(x) + Number(w),
      bottom: Number(y) + Number(h),
    }));
    const boxAt = (x: number, y: number) =>
      boxes.find(
        (b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom,
      )?.name;
    const arrows = [
      ...EIGHT_BOXES.matchAll(
        /<line [^>]*x1="(\d+)" y1="(\d+)"[^>]*\/><polygon points="[^"]* (\d+),(\d+)"\/>/g,
      ),
    ].map(
      ([, x1, y1, x2, y2]) =>
        `${String(boxAt(Number(x1), Number(y1)))} > ${String(boxAt(Number(x2), Number(y2)))}`,
    );
    expect(arrows.sort()).toEqual([
      "1 Triggers > 2 Orchestration",
      "2 Orchestration > 3 Agent runtime",
      "2 Orchestration > 7 Human inbox",
      "3 Agent runtime > 4 Tool gateway",
      "4 Tool gateway > 5 Sandbox",
      "4 Tool gateway > Systems of record",
    ]);
    expect(EIGHT_BOXES.match(/<line /g)).toHaveLength(6);
  });

  it("leaves the letters at their own width", () => {
    expect(EIGHT_BOXES).not.toContain("textLength");
  });

  it("is as wide as a phone and describes itself", () => {
    expect(EIGHT_BOXES).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" /);
    expect(EIGHT_BOXES).toMatch(/role="img" aria-label="[^"]+"/);
  });
});

// Session 10
describe("session 10: where each decision is made", () => {
  type Point = readonly [number, number];
  const numbers = (text: string): number[] => text.split(/[ ,]+/).map(Number);
  const boxes = [
    ...DESIGNED_DECISIONS.matchAll(
      /<rect [^>]*x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"\/><text[^>]*>([^<]*)</g,
    ),
  ].map(([, x, y, w, h, name]) => ({
    name,
    left: Number(x),
    top: Number(y),
    right: Number(x) + Number(w),
    bottom: Number(y) + Number(h),
  }));
  const boxAt = ([x, y]: Point): string | undefined =>
    boxes.find(
      (b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom,
    )?.name;
  const lines = [
    ...DESIGNED_DECISIONS.matchAll(
      /<line [^>]*x1="(\d+)" y1="(\d+)" x2="(\d+)" y2="(\d+)"/g,
    ),
  ].map(([, a, b, c, d]) => ({
    from: [Number(a), Number(b)] as Point,
    to: [Number(c), Number(d)] as Point,
  }));
  const endingAt = ([x, y]: Point) =>
    lines.find((l) => l.to[0] === x && l.to[1] === y);
  /** Each arrow head, walked back along its lines to the box it leaves. */
  const arrows = [
    ...DESIGNED_DECISIONS.matchAll(/<polygon points="([^"]+)"/g),
  ].map((match) => {
    const [ax = 0, ay = 0, bx = 0, by = 0, x = 0, y = 0] = numbers(
      match[1] ?? "",
    );
    let start: Point = [(ax + bx) / 2, (ay + by) / 2];
    for (let line = endingAt(start); line; line = endingAt(start))
      start = line.from;
    return `${boxAt(start) ?? "nothing"} > ${boxAt([x, y]) ?? "nothing"}`;
  });

  it("links the boxes as the guide's drawing does", () => {
    expect([...arrows].sort()).toEqual(
      [
        "tickets > Worker",
        "Worker > Agent",
        "Agent > Gate hook",
        "Gate hook > 5 tools",
        "5 tools > request_refund",
        "request_refund > Approval card",
        "Approval card > pay_refund: re-checks the order,",
        "request_refund > pay_refund: re-checks the order,",
      ].sort(),
    );
  });

  it("leaves the drafts and audit box standing alone", () => {
    const alone = boxes.find((b) => b.name === "drafts,");
    expect(alone).toBeDefined();
    const ends = lines.flatMap((l) => [l.from, l.to]);
    expect(ends.map(boxAt)).not.toContain("drafts,");
    expect(arrows.filter((arrow) => arrow.includes("drafts,"))).toEqual([]);
  });

  it("carries the labels of the guide's drawing", () => {
    const text = [
      ...DESIGNED_DECISIONS.matchAll(/<text[^>]*>([^<]*)<\/text>/g),
    ].map((match) => match[1]);
    expect(text.join(" ")).toBe(
      "tickets table Worker one run per ticket Agent SOP, 12 turns, $0.50 " +
        "Gate hook own ticket? 5 tools in process request_refund amount, duplicates, " +
        "mode, limit drafts, audit_log every call recorded Approval card " +
        "approve or reject pay_refund: re-checks the order, then pays once with " +
        "an idempotency key",
    );
  });
});

describe("session 12: the staircase", () => {
  const boxes = [
    ...STAIRCASE.matchAll(
      /<rect [^>]*x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"\/>((?:<text[^>]*>[^<]*<\/text>)+)/g,
    ),
  ].map(([, x, y, w, h, texts]) => ({
    words: [...(texts ?? "").matchAll(/>([^<]+)</g)].map((m) => m[1]).join(" "),
    left: Number(x),
    top: Number(y),
    right: Number(x) + Number(w),
    bottom: Number(y) + Number(h),
  }));
  const boxAt = (x: number, y: number) =>
    boxes.findIndex(
      (b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom,
    );

  it("keeps the labels of the guide's drawing, lowest step first", () => {
    expect(boxes.map((b) => b.words)).toEqual([
      "Shadow Drafts only refunds recorded nothing paid",
      "Approve all Every refund is a card for a person",
      "Auto small Clear, small refunds paid rest are cards",
      "Widen One more slice at a time, on evidence",
    ]);
    expect(STAIRCASE.match(/<text/g)).toHaveLength(16);
  });

  it("sets each step's name in bold, apart from its description", () => {
    const bold = [
      ...STAIRCASE.matchAll(/<text [^>]*font-weight="bold"[^>]*>([^<]*)</g),
    ].map((m) => m[1]);
    expect(bold).toEqual(["Shadow", "Approve all", "Auto small", "Widen"]);
  });

  it("rises: each step is higher than the one before, and further on", () => {
    expect(boxes).toHaveLength(4);
    boxes.slice(1).forEach((box, i) => {
      expect(box.bottom).toBeLessThan(boxes[i]?.top ?? 0);
      expect(box.left).toBeGreaterThan(boxes[i]?.left ?? Infinity);
    });
  });

  it("draws three arrows, each one step up, and none down", () => {
    const arrows = [
      ...STAIRCASE.matchAll(
        /<line [^>]*x1="(\d+)" y1="(\d+)"[^>]*\/><polygon points="[^"]* (\d+),(\d+)"\/>/g,
      ),
    ].map(
      ([, x1, y1, x2, y2]) =>
        `${String(boxAt(Number(x1), Number(y1)))} > ${String(boxAt(Number(x2), Number(y2)))}`,
    );
    expect(arrows).toEqual(["0 > 1", "1 > 2", "2 > 3"]);
    expect(STAIRCASE.match(/<line /g)).toHaveLength(3);
    expect(STAIRCASE.match(/<polygon /g)).toHaveLength(3);
    expect(STAIRCASE).not.toContain("<path");
  });

  it("is as wide as a phone and describes itself", () => {
    expect(STAIRCASE).toMatch(/^<svg viewBox="0 0 360 \d+" width="360" /);
    expect(STAIRCASE).toMatch(/role="img" aria-label="[^"]+"/);
    for (const box of boxes) expect(box.right).toBeLessThanOrEqual(358);
  });
});
