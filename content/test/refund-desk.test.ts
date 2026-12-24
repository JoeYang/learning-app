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
