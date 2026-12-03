import { describe, expect, it } from "vitest";
import { Findings, MAX_MESSAGES, MAX_PROBLEMS } from "./findings";

describe("Findings.add", () => {
  it("keeps a problem, in order", () => {
    const findings = new Findings();
    findings.add("runtime", "first");
    findings.add("bridge", "second");
    expect(findings.list()).toEqual([
      { check: "runtime", message: "first" },
      { check: "bridge", message: "second" },
    ]);
  });

  it("keeps the same fault once", () => {
    const findings = new Findings();
    for (let i = 0; i < 5; i++) findings.add("runtime", "same");
    expect(findings.list()).toHaveLength(1);
  });

  it("keeps the same text under two checks twice", () => {
    const findings = new Findings();
    findings.add("runtime", "same");
    findings.add("bridge", "same");
    expect(findings.list()).toHaveLength(2);
  });

  it("lists at most 30 problems, then counts the rest", () => {
    const findings = new Findings();
    for (let i = 0; i < MAX_PROBLEMS + 5; i++) {
      findings.add("runtime", `problem ${String(i)}`);
    }
    const list = findings.list();
    expect(list).toHaveLength(MAX_PROBLEMS + 1);
    expect(list.at(-1)).toEqual({
      check: "runtime",
      message: "5 more problems were left out.",
    });
  });

  it("does not add a count line when nothing was left out", () => {
    const findings = new Findings();
    for (let i = 0; i < MAX_PROBLEMS; i++) {
      findings.add("runtime", `problem ${String(i)}`);
    }
    expect(findings.list()).toHaveLength(MAX_PROBLEMS);
  });
});

describe("Findings.receive", () => {
  it("keeps messages in order, and null for one that was not plain data", () => {
    const findings = new Findings();
    findings.receive('{"bridge":1,"type":"progress","at":1,"of":2}');
    findings.receive(null);
    expect(findings.messages).toEqual([
      '{"bridge":1,"type":"progress","at":1,"of":2}',
      null,
    ]);
    expect(findings.doneSeen).toBe(false);
  });

  it("notes a message of type done, even with an unknown version", () => {
    const findings = new Findings();
    findings.receive('{"bridge":7,"type":"done"}');
    expect(findings.doneSeen).toBe(true);
  });

  it("does not take a null message for done", () => {
    const findings = new Findings();
    findings.receive(null);
    expect(findings.doneSeen).toBe(false);
  });

  it("keeps the first 1000 messages, and says so once for the rest", () => {
    const findings = new Findings();
    for (let i = 0; i < MAX_MESSAGES + 50; i++) findings.receive('{"n":1}');
    expect(findings.messages).toHaveLength(MAX_MESSAGES);
    expect(findings.list()).toEqual([
      {
        check: "runtime",
        message:
          "the item sent more than 1000 messages. Send progress at each step, not in a loop.",
      },
    ]);
  });

  it("still sees done after the cap, though it does not keep the message", () => {
    const findings = new Findings();
    for (let i = 0; i < MAX_MESSAGES; i++) findings.receive('{"n":1}');
    findings.receive('{"bridge":1,"type":"done"}');
    expect(findings.doneSeen).toBe(true);
    expect(findings.messages).toHaveLength(MAX_MESSAGES);
  });
});
