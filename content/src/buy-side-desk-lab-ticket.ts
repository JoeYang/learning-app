import { MANDATE, aud, betaNetAfterBuy } from "./buy-side-desk/book";
import { TRACK } from "./buy-side-desk/common";
import { TICKET, ticketLab } from "./buy-side-desk/lab-tables";
import type { Lab } from "./buy-side-desk/lab-types";

/**
 * The first lab of the course: the order ticket. Four steps, each asking a question before its
 * tool opens: size a position by its volatility, check an order against the mandate, take the
 * market out with futures, and see whether the position can be sold. The numbers are in
 * `buy-side-desk/lab-tables.ts`; the page is written by `buy-side-desk/lab-page.ts`. Keep the
 * ids and their order when changing it, and raise the version.
 */

const { size, check, hedge, exit } = ticketLab;
const { capital, longMax, shortMax, grossMax, sellDays, volumeShare } = MANDATE;
const whole = (share: number) => `${String(Number((share * 100).toFixed(2)))}%`;
const millions = (dollars: number) => `A$${String(dollars / 1e6)}m`;

/** The limit on one short, as the question of step 2 asks about it. */
const SHORT_LIMIT = aud(shortMax * capital);
/** The row of a short of A$400,000 that the ticket stops at. */
const gross = check.tickets[1]?.[3]?.rows[1];

/** The dollars that a buy adds to the beta-adjusted net. */
const added = (buy: number, beta: number) =>
  aud(betaNetAfterBuy(0, buy, beta, capital) * capital);

const [calm, , jumpy] = size.stocks;
const [low] = hedge.betas;
const days = exit.volumes.map((v) => v.days);

export const TICKET_LAB: Lab = {
  id: "buy-side-desk-lab-ticket",
  version: 1,
  title: "Lab: the order ticket",
  track: TRACK,
  minutes: 8,
  eyebrow: "Lab · The order ticket",
  steps: [
    {
      heading: "Size it",
      intro: `<p>Each stock gets the same risk budget: ${size.budget} a day. The position is the budget divided by the stock's daily volatility. Stock A moves ${calm?.volatility ?? ""} on a typical day and stock B ${jumpy?.volatility ?? ""}.</p>`,
      prompt: "How do the two positions compare?",
      question: {
        id: "bsd-lab-ticket-size",
        stem: "Two stocks get the same risk budget: A$5,000 a day each. Sizing by volatility, the position is the budget divided by the stock's daily volatility. Stock A moves 1.25% on a typical day and stock B 5%. How do the two positions compare?",
        options: [
          "A is four times B: A$400,000 against A$100,000",
          "B is four times A: A$400,000 against A$100,000",
          "The same: A$5,000 each",
          "A is twice B: A$200,000 against A$100,000",
        ],
        answer: 0,
        why: `A: ${size.budget} ÷ ${calm?.volatility ?? ""} = ${calm?.position ?? ""}. B: ${size.budget} ÷ ${jumpy?.volatility ?? ""} = ${jumpy?.position ?? ""}.`,
      },
      tool: "size",
      after: `<p>Pick each stock and watch the size change. The typical daily move stays the same.</p>`,
    },
    {
      heading: "Check it against the book",
      intro: `<p>A made-up case. The book has ${millions(capital)} of capital. One long may be at most ${whole(longMax)} of it, one short at most ${whole(shortMax)}. Gross is ${String(TICKET.grossPercentNow)}%, limit ${whole(grossMax)}.</p>`,
      prompt:
        "You raise a proposed short from A$200,000 to A$400,000. What does the ticket say?",
      question: {
        id: "bsd-lab-ticket-short",
        stem: "A made-up case. The practice book has A$10m of capital. Its mandate allows one long of at most 5% of capital and one short of at most 3%. Gross is 140%, against a limit of 200%. The ticket proposes a short of A$200,000 and you raise it to A$400,000. What does the ticket say?",
        options: [
          "Pass: it is under A$500,000",
          "Block: one short may be at most A$300,000",
          "Block: gross would pass 200%",
          "Pass, with a smaller size next time",
        ],
        answer: 1,
        why: `${whole(shortMax)} of ${millions(capital)} is ${SHORT_LIMIT}, and ${check.sizes[3] ?? ""} is over it. Gross would be ${gross?.after ?? ""}, inside ${gross?.limit ?? ""}.`,
      },
      tool: "check",
      after: `<p>Try other sizes, and a buy. A value at its limit still passes.</p>`,
    },
    {
      heading: "Free of the market?",
      intro: `<p>An order adds its dollars times its beta to the book's beta-adjusted net. Beta says how strongly a stock moves with the market. The book's net is ${hedge.netBefore} before the buy.</p>`,
      prompt: "Which buy adds the most?",
      question: {
        id: "bsd-lab-ticket-beta",
        stem: "An order adds its dollars times its beta to the book's beta-adjusted net. Which buy adds the most?",
        options: [
          "A$400,000 at a beta of 0.6",
          "A$300,000 at a beta of 1.0",
          "A$250,000 at a beta of 1.5",
          "They add the same",
        ],
        answer: 2,
        why: `${aud(250_000)} × 1.5 = ${added(250_000, 1.5)}. That is more than ${aud(300_000)} × 1.0, and more than ${hedge.buy} × ${low?.beta ?? ""} = ${added(TICKET.buy, TICKET.betas[0])}.`,
      },
      tool: "hedge",
      after: `<p>Pick a beta for a ${hedge.buy} buy, then hedge the book's net. Futures come whole, so a little net can be left.</p>`,
    },
    {
      heading: "Can you get out?",
      intro: `<p>A position must be sellable in ${String(sellDays)} days, selling at most ${whole(volumeShare)} of the stock's daily volume. You want ${exit.order} of one stock.</p>`,
      prompt: `Stock A trades ${exit.volumes[0]?.volume ?? ""} a day, B ${exit.volumes[1]?.volume ?? ""} and C ${exit.volumes[2]?.volume ?? ""}. Which orders pass?`,
      question: {
        id: "bsd-lab-ticket-exit",
        stem: "The mandate says a position must be sellable in 2 days, selling at most 10% of the stock's daily volume. You want A$400,000 of one stock. Stock A trades A$20m a day, B A$4m and C A$1m. Which orders pass?",
        options: ["All three", "A and B", "Only A", "None"],
        answer: 1,
        why: `C: ${exit.order} ÷ (${whole(volumeShare)} × ${exit.volumes[2]?.volume ?? ""}) = ${days[2] ?? ""} days, over the limit of ${exit.volumes[2]?.limit ?? ""}. A takes ${days[0] ?? ""} days and B ${days[1] ?? ""}.`,
      },
      tool: "exit",
      after: `<p>Pick each stock's volume, and send the order where the ticket lets you.</p>`,
    },
  ],
};
