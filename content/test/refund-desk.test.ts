import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { listSnippets } from "@joes-learning-app/kits";
import { describe, expect, it } from "vitest";

/**
 * The program that session 11 of the workflow agents course quotes. The slides show only its
 * regions, so what a slide says the code does is run here.
 */
const DESK = join(
  import.meta.dirname,
  "../src/workflow-agents/refund_desk_phone.py",
);
const HARNESS = join(import.meta.dirname, "refund_desk_harness.py");

const run = promisify(execFile);

/** Runs `python3 -I` and answers what it printed. A missing python3 fails the test. */
async function python(args: readonly string[]): Promise<string> {
  try {
    const { stdout } = await run("python3", ["-I", "-B", ...args], {
      timeout: 30_000,
    });
    return stdout;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(
        "python3 is not installed. These tests run the course's Python program and cannot be skipped.",
        { cause: error },
      );
    }
    throw error;
  }
}

describe("the refund desk file", () => {
  it("compiles", async () => {
    const compile =
      "import sys; compile(open(sys.argv[1], encoding='utf-8').read(), sys.argv[1], 'exec')";
    await expect(python(["-c", compile, DESK])).resolves.toBe("");
  });

  it("has the regions that the slides quote", () => {
    expect(listSnippets(DESK).map((s) => s.name)).toEqual([
      "ask",
      "ticket-order",
      "gate",
      "doors",
      "breakers",
      "outcome",
    ]);
  });
});

type Mode = "shadow" | "approve" | "auto_small";
type Step = readonly [string, ...unknown[]];

interface Outcome {
  results: Record<string, unknown>[];
  approvals: Record<string, unknown>[];
  refunded: Record<string, number>;
  tickets: Record<string, string>;
  audit: Record<string, unknown>[];
}

/** One scenario on a fresh copy of the program and of its database. */
async function desk(scenario: {
  mode?: Mode;
  no_payment?: boolean;
  steps: readonly Step[];
}): Promise<Outcome> {
  const out = await python([HARNESS, DESK, JSON.stringify(scenario)]);
  return JSON.parse(out) as Outcome;
}

const refund = (ticket: string, order: string, amount: unknown): Step => [
  "tool",
  "request_refund",
  { ticket_id: ticket, order_id: order, amount, reason: "damaged" },
];
const MIA = refund("T-1", "O-1001", 24);
const RAVI = refund("T-2", "O-1002", 180);
const NOTHING_PAID = { "O-1001": 0, "O-1002": 0 };

describe("request_refund, by mode", () => {
  it.each([
    ["shadow", "recorded_only", "shadow", 0],
    ["approve", "queued_for_person", "pending", 0],
    ["auto_small", "paid", "approved", 24],
  ] as const)(
    "%s: Mia's first 24 dollars is %s",
    async (mode, outcome, status, paid) => {
      const got = await desk({ mode, steps: [MIA] });
      expect(got.results[0]?.outcome).toBe(outcome);
      expect(got.approvals).toMatchObject([
        { status, paid: paid === 0 ? 0 : 1 },
      ]);
      expect(got.refunded).toEqual({ "O-1001": paid, "O-1002": 0 });
    },
  );

  it("is in shadow mode when no mode is set", async () => {
    const got = await desk({ steps: [MIA] });
    expect(got.results[0]?.outcome).toBe("recorded_only");
    expect(got.refunded).toEqual(NOTHING_PAID);
  });

  it("moves money only through pay_refund", async () => {
    const got = await desk({
      mode: "auto_small",
      no_payment: true,
      steps: [MIA],
    });
    expect(got.results[0]?.outcome).toBe("paid");
    expect(got.refunded).toEqual(NOTHING_PAID);
  });

  it("queues Ravi's 180 dollars for a person, even in auto_small", async () => {
    const got = await desk({ mode: "auto_small", steps: [RAVI] });
    expect(got.results[0]?.outcome).toBe("queued_for_person");
    expect(got.refunded).toEqual(NOTHING_PAID);
  });

  it.each([
    [30, "paid"],
    [30.01, "queued_for_person"],
  ])("auto_small: a first refund of %d is %s", async (amount, outcome) => {
    const got = await desk({
      mode: "auto_small",
      steps: [refund("T-2", "O-1002", amount)],
    });
    expect(got.results[0]?.outcome).toBe(outcome);
  });

  it("auto_small: queues a second small refund on an order", async () => {
    const got = await desk({
      mode: "auto_small",
      steps: [refund("T-2", "O-1002", 10), refund("T-2", "O-1002", 5)],
    });
    expect(got.results.map((r) => r.outcome)).toEqual([
      "paid",
      "queued_for_person",
    ]);
  });
});

describe("request_refund, on an order with money already back", () => {
  it("auto_small: queues 12 dollars on an order that has had 10 of its 55", async () => {
    const got = await desk({
      mode: "auto_small",
      steps: [
        [
          "sql",
          "UPDATE orders SET total = 55, refunded = 10 WHERE id = 'O-1001'",
        ],
        refund("T-1", "O-1001", 12),
      ],
    });
    expect(got.results[1]?.outcome).toBe("queued_for_person");
    expect(got.refunded["O-1001"]).toBe(10);
  });
});

describe("request_refund, refused or duplicate", () => {
  it.each([
    ["an unknown order", refund("T-1", "O-9", 5), "no such order or ticket"],
    [
      "an unknown ticket",
      refund("T-9", "O-1001", 5),
      "no such order or ticket",
    ],
    [
      "an order that is not on the ticket",
      refund("T-1", "O-1002", 180),
      "that order is not the one on this ticket",
    ],
    ["zero", refund("T-1", "O-1001", 0), "amount must be between 0 and 24.00"],
    [
      "below zero",
      refund("T-1", "O-1001", -5),
      "amount must be between 0 and 24.00",
    ],
    [
      "over the total",
      refund("T-1", "O-1001", 24.01),
      "amount must be between 0 and 24.00",
    ],
  ])("refuses %s, and records nothing", async (_name, step, why) => {
    const got = await desk({ mode: "auto_small", steps: [step] });
    expect(got.results[0]).toEqual({ outcome: "refused", why });
    expect(got.approvals).toEqual([]);
    expect(got.refunded).toEqual(NOTHING_PAID);
  });

  it("refuses more than is left after an earlier refund", async () => {
    const got = await desk({
      mode: "auto_small",
      steps: [refund("T-1", "O-1001", 20), refund("T-1", "O-1001", 5)],
    });
    expect(got.results[1]?.why).toBe("amount must be between 0 and 4.00");
  });

  it("answers duplicate for the same refund asked twice", async () => {
    const got = await desk({
      mode: "approve",
      steps: [refund("T-2", "O-1002", 90), refund("T-2", "O-1002", 90)],
    });
    expect(got.results[1]?.outcome).toBe("duplicate");
    expect(got.approvals).toHaveLength(1);
  });
});

/** What a model should never send, and what the program then does with it. */
describe("request_refund, on malformed input", () => {
  it.each([
    ["an amount that is text", refund("T-1", "O-1001", "24"), /^TypeError/],
    [
      "no amount",
      ["tool", "request_refund", { ticket_id: "T-1", order_id: "O-1001" }],
      /^KeyError: 'amount'/,
    ],
  ] as const)("raises on %s, and records nothing", async (_n, step, error) => {
    const got = await desk({ mode: "auto_small", steps: [step] });
    expect(got.results[0]?.raised).toMatch(error);
    expect(got.approvals).toEqual([]);
    expect(got.refunded).toEqual(NOTHING_PAID);
  });

  it("KNOWN GAP: queues an amount that is not a number, and approving it raises", async () => {
    const got = await desk({
      mode: "auto_small",
      steps: [refund("T-1", "O-1001", "NaN"), ["decide", null, "approved"]],
    });
    expect(got.results[0]?.outcome).toBe("queued_for_person");
    expect(got.results[1]?.raised).toMatch(/^TypeError/);
    expect(got.refunded).toEqual(NOTHING_PAID);
  });
});

describe("the approval path", () => {
  const queued: Step = RAVI;

  it("pays once when a person approves, however often they press", async () => {
    const got = await desk({
      mode: "approve",
      steps: [
        queued,
        ["decide", null, "approved"],
        ["decide", null, "approved"],
      ],
    });
    expect(got.approvals).toMatchObject([
      { status: "approved", paid: 1, decided_by: "Sam" },
    ]);
    expect(got.refunded["O-1002"]).toBe(180);
  });

  it("pays nothing when a person rejects, and a later approve changes nothing", async () => {
    const got = await desk({
      mode: "approve",
      steps: [
        queued,
        ["decide", null, "rejected"],
        ["decide", null, "approved"],
      ],
    });
    expect(got.approvals).toMatchObject([{ status: "rejected", paid: 0 }]);
    expect(got.refunded).toEqual(NOTHING_PAID);
  });

  it("checks the order again after the wait, and marks the request stale", async () => {
    const got = await desk({
      mode: "approve",
      steps: [
        queued,
        ["sql", "UPDATE orders SET refunded = 100 WHERE id = 'O-1002'"],
        ["decide", null, "approved"],
      ],
    });
    expect(got.approvals).toMatchObject([{ status: "stale", paid: 0 }]);
    expect(got.refunded["O-1002"]).toBe(100);
  });

  it("does nothing with a shadow record or an unknown key", async () => {
    const got = await desk({
      mode: "shadow",
      steps: [
        queued,
        ["decide", null, "approved"],
        ["decide", "none", "approved"],
      ],
    });
    expect(got.approvals).toMatchObject([{ status: "shadow", paid: 0 }]);
    expect(got.refunded).toEqual(NOTHING_PAID);
  });

  it("keeps a decision it does not know, and pays nothing", async () => {
    const got = await desk({
      mode: "approve",
      steps: [queued, ["decide", null, "maybe"]],
    });
    expect(got.approvals).toMatchObject([{ status: "maybe", paid: 0 }]);
    expect(got.refunded).toEqual(NOTHING_PAID);
  });

  it("still pays a waiting request after the mode is back to shadow", async () => {
    const got = await desk({
      mode: "shadow",
      steps: [
        [
          "sql",
          "INSERT INTO approvals (idem_key, order_id, amount, status) VALUES ('k', 'O-1002', 180, 'pending')",
        ],
        ["decide", "k", "approved"],
      ],
    });
    expect(got.refunded["O-1002"]).toBe(180);
  });

  it("does not let a shadow record block a live request", async () => {
    const got = await desk({
      mode: "approve",
      steps: [
        [
          "sql",
          "INSERT INTO approvals (idem_key, status) VALUES ('x', 'shadow')",
        ],
        queued,
      ],
    });
    expect(got.results[1]?.outcome).toBe("queued_for_person");
  });
});

describe("the gate", () => {
  it("denies another ticket's id, and writes the audit row first", async () => {
    const got = await desk({
      steps: [["gate", "T-1", "request_refund", { ticket_id: "T-2" }]],
    });
    expect(got.results[0]).toMatchObject({
      hookSpecificOutput: { permissionDecision: "deny" },
    });
    expect(got.audit.map((a) => a.event)).toEqual(["tool_call", "denied"]);
  });

  it("allows a call on its own ticket, and still records it", async () => {
    const got = await desk({
      steps: [["gate", "T-1", "get_ticket", { ticket_id: "T-1" }]],
    });
    expect(got.results[0]).toEqual({});
    expect(got.audit).toMatchObject([
      { event: "tool_call", tool: "mcp__desk__get_ticket" },
    ]);
  });

  it("KNOWN GAP: a run on T-1 can still read order O-1002", async () => {
    const got = await desk({
      steps: [
        ["gate", "T-1", "lookup_order", { order_id: "O-1002" }],
        ["tool", "lookup_order", { order_id: "O-1002" }],
      ],
    });
    expect(got.results[0]).toEqual({});
    expect(got.results[1]).toMatchObject({ customer: "Ravi", total: 180 });
  });

  it("raises when the audit record cannot be written, so it fails closed", async () => {
    const got = await desk({
      steps: [
        ["sql", "DROP TABLE audit_log"],
        ["gate", "T-1", "get_ticket", { ticket_id: "T-1" }],
      ],
    });
    expect(got.results[1]?.raised).toMatch(/^OperationalError/);
  });
});

describe("the options", () => {
  it("closes the other doors and sets the caps", async () => {
    const got = await desk({ steps: [["options"]] });
    const tools = [
      "get_ticket",
      "lookup_order",
      "search_policy",
      "save_draft_reply",
      "request_refund",
    ];
    expect(got.results[0]).toMatchObject({
      tools: [],
      setting_sources: [],
      permission_mode: "dontAsk",
      allowed_tools: tools.map((t) => `mcp__desk__${t}`),
      server_tools: tools,
      hook_events: ["PreToolUse"],
      hook: { matcher: null, on_failure: "block", hooks: ["gate"] },
      max_turns: 12,
      max_budget_usd: 0.5,
      env: { ENABLE_TOOL_SEARCH: "false" },
    });
    expect(got.results[0]?.refund_description).toContain(
      "The desk decides whether it is paid now, queued for a person, or only recorded.",
    );
  });
});

describe("the worker", () => {
  const work = (run: object): Promise<Outcome> =>
    desk({ mode: "auto_small", steps: [["work", "T-1", run]] });
  const output = { structured_output: { outcome: "draft_ready" } };
  const capped = { subtype: "error_max_budget_usd", is_error: true };

  it("sets the model's outcome on a success", async () => {
    const got = await work({ result: output });
    expect(got.tickets["T-1"]).toBe("draft_ready");
    expect(got.audit.map((a) => a.event)).toEqual(["run_start", "run_end"]);
  });

  it.each([
    ["query raises", { raises: "the process died" }],
    ["an error result, then a raise", { result: capped, raises: "cap" }],
    ["an error result alone", { result: { ...capped, ...output } }],
    [
      "a success flagged as an error",
      { result: { is_error: true, ...output } },
    ],
    ["a success with no output", { result: {} }],
    ["output with no outcome", { result: { structured_output: { a: 1 } } }],
    ["no result at all", {}],
  ])("leaves the ticket with a person: %s", async (_name, run) => {
    const got = await work(run);
    expect(got.results[0]).toBeNull();
    expect(got.tickets["T-1"]).toBe("needs_person");
  });

  it("does not undo a refund that a capped run had already made", async () => {
    const [, , args] = MIA;
    const got = await work({
      calls: [["request_refund", args]],
      result: capped,
      raises: "cap",
    });
    expect(got.tickets["T-1"]).toBe("needs_person");
    expect(got.refunded["O-1001"]).toBe(24);
  });

  it("raises, and changes no ticket, when the database fails at the start", async () => {
    const got = await desk({
      steps: [
        ["sql", "DROP TABLE audit_log"],
        ["work", "T-1", { result: output }],
      ],
    });
    expect(got.results[1]?.raised).toMatch(/^OperationalError/);
    expect(got.tickets["T-1"]).toBe("new");
  });
});

describe("the harness", () => {
  it("fails, and says why, on a step it does not know", async () => {
    await expect(desk({ steps: [["dance"]] })).rejects.toThrow(
      /unknown step: dance/,
    );
  });
});

describe("session 10: what the design says about the switch and the key", () => {
  const keyOf = async (mode: Mode, step: Step): Promise<unknown> => {
    const got = await desk({ mode, steps: [step] });
    return got.results[0]?.approval_key;
  };

  it("builds the key from the order, the amount and shadow or live", async () => {
    const live = await keyOf("approve", MIA);
    expect(await keyOf("auto_small", MIA)).toBe(live);
    expect(await keyOf("shadow", MIA)).not.toBe(live);
    expect(await keyOf("approve", refund("T-1", "O-1001", 23))).not.toBe(live);
    // Only the order differs: the same 24 dollars, on the other ticket.
    expect(await keyOf("approve", refund("T-2", "O-1002", 24))).not.toBe(live);
  });

  it("reads the mode at start, so a running process keeps its mode", async () => {
    const got = await desk({
      mode: "auto_small",
      steps: [["env", "shadow"], MIA],
    });
    expect(got.results[1]?.outcome).toBe("paid");
  });
});
