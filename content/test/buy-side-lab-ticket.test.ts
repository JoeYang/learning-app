import { describe, expect, it } from "vitest";
import {
  MANDATE,
  betaNetAfterBuy,
  positionByVolatility,
} from "../src/buy-side-desk/book";
import { TRACK } from "../src/buy-side-desk/common";
import {
  TICKET,
  orderAfter,
  overLimits,
  ticketLab,
  ticketNumbers,
  verdict,
} from "../src/buy-side-desk/lab-tables";
import { TICKET_LAB } from "../src/buy-side-desk-lab-ticket";

/** A value that the test relies on, so that a missing one fails by name. */
function there<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("a value of the lab is missing");
  return value;
}
const at = (i: number) => there(TICKET_LAB.steps[i]);
const [size, short, beta, exit] = [at(0), at(1), at(2), at(3)];
/** The text of the right choice of a step. */
const key = (step: (typeof TICKET_LAB.steps)[number]) =>
  step.question.options[step.question.answer] ?? "";
/** "A$400,000" as 400000. */
const dollars = (text: string) => Number(text.replace(/[^0-9]/g, ""));

describe("the order-ticket lab", () => {
  it("is the item of the design", () => {
    expect(TICKET_LAB).toMatchObject({
      id: "buy-side-desk-lab-ticket",
      version: 1,
      title: "Lab: the order ticket",
      track: TRACK,
      minutes: 8,
    });
    expect(TICKET_LAB.eyebrow).not.toBe("");
  });

  it("has four steps, each with its tool and its question in order", () => {
    expect(TICKET_LAB.steps.map((s) => [s.tool, s.question.id])).toEqual([
      ["size", "bsd-lab-ticket-size"],
      ["check", "bsd-lab-ticket-short"],
      ["hedge", "bsd-lab-ticket-beta"],
      ["exit", "bsd-lab-ticket-exit"],
    ]);
    for (const s of TICKET_LAB.steps) {
      for (const text of [s.heading, s.intro, s.prompt, s.after]) {
        expect(text).not.toBe("");
      }
    }
  });

  it("has four different choices each, a key among them, not all at one place", () => {
    for (const { question } of TICKET_LAB.steps) {
      expect(new Set(question.options).size).toBe(4);
      expect(question.options[question.answer]).toBeDefined();
    }
    expect(
      new Set(TICKET_LAB.steps.map((s) => s.question.answer)).size,
    ).toBeGreaterThan(1);
  });

  it("has stems that stand alone and are not too long", () => {
    for (const { question } of TICKET_LAB.steps) {
      expect(question.stem.length).toBeLessThanOrEqual(400);
      expect(question.stem.endsWith("?")).toBe(true);
    }
  });

  it("keys the size question as the sizes compare", () => {
    const calm = positionByVolatility(TICKET.riskBudget, 0.0125);
    const jumpy = positionByVolatility(TICKET.riskBudget, 0.05);
    expect(calm / jumpy).toBe(4);
    expect(key(size)).toBe(
      `A is four times B: ${ticketLab.size.stocks[0]?.position ?? ""} against ${ticketLab.size.stocks[2]?.position ?? ""}`,
    );
    expect(ticketNumbers.sizePositions).toEqual([calm, 200_000, jumpy]);
  });

  it("keys the short question to the first row over its limit", () => {
    const after = orderAfter("Short", 400_000);
    expect(overLimits(after)[0]).toBe("position");
    expect(verdict(after)).toBe("Block: position");
    const most = MANDATE.shortMax * MANDATE.capital;
    expect(key(short)).toMatch(/^Block: one short/);
    expect(dollars(key(short))).toBe(most);
  });

  it("keys the beta question to the buy that adds most", () => {
    const added = beta.question.options.map((option) => {
      const found = /^A\$([\d,]+) at a beta of ([\d.]+)$/.exec(option);
      if (!found) return 0;
      return betaNetAfterBuy(
        0,
        dollars(there(found[1])),
        Number(found[2]),
        MANDATE.capital,
      );
    });
    expect(added.filter((a) => a > 0)).toHaveLength(3);
    expect(beta.question.answer).toBe(added.indexOf(Math.max(...added)));
  });

  it("keys the exit question to the volumes that pass", () => {
    const passes = ticketLab.exit.volumes.map((v) => !v.blocked);
    expect(passes).toEqual([true, true, false]);
    expect(key(exit)).toBe("A and B");
    for (const v of ticketLab.exit.volumes) {
      expect(exit.question.stem).toContain(v.volume);
    }
  });

  it("works the sum of the order that is blocked", () => {
    const [first, second, third] = ticketLab.exit.volumes;
    expect(exit.question.why).toBe(
      `C: ${ticketLab.exit.order} ÷ (10% × ${there(third).volume}) = ${there(third).days} days, over the limit of ${there(third).limit}. A takes ${there(first).days} days and B ${there(second).days}.`,
    );
  });

  it("gives in each reason a number that the tables give", () => {
    const { check, hedge } = ticketLab;
    const wanted = [
      [ticketLab.size.budget, there(ticketLab.size.stocks[2]).position],
      [there(check.tickets[1]?.[3]?.rows[0]).limit.replace("−", "")],
      [hedge.buy, there(hedge.betas[0]).beta],
      ticketLab.exit.volumes.map((v) => v.days),
    ];
    TICKET_LAB.steps.forEach((s, i) => {
      for (const number of wanted[i] ?? []) {
        expect(s.question.why).toContain(number);
      }
    });
  });
});
