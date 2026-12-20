import { cols, env, figure, hl, steps, table } from "@joes-learning-app/kits";
import { chain, levelBars } from "./charts";
import { rule } from "./common";
import { usd, usdSay } from "./harbour-roast";
import { JUNE, MOVES, ownersPart, totalAssets } from "./statements";
import { flow, lines, margin, owners, september } from "./the-accounts";

const less = (amount: number) => usd(-amount, { sign: true });
const signed = (amount: number) => usd(amount, { sign: true });

/** The ten rules of session 4, reading the accounts: the three statements, then how they join. */
export const RULES = [
  rule(
    "Read the profit statement from the top down",
    cols(
      table(
        4,
        "Harbour Roast, the quarter to September. Each line is rounded.",
        ["Line", "Amount"],
        [
          ["Sales", usd(lines.sales)],
          ["Ingredients", less(lines.ingredients)],
          ["Cafés: rent, staff, equipment", less(lines.cafes)],
          ["Head office", less(lines.headOffice)],
          ["<b>Operating profit</b>", `<b>${usd(lines.operatingProfit)}</b>`],
          ["Interest on the loan", less(lines.interest)],
          ["Tax", less(lines.tax)],
          ["<b>Net profit</b>", `<b>${usd(lines.netProfit)}</b>`],
        ],
      ),
      `<p>Each step down takes out one kind of cost.</p>` +
        `<p>The top line is everything delivered to customers, paid for or not. The ${hl("bottom line")} is what is left for the owners.</p>`,
    ),
    `Rule one: read the profit statement from the top down. It starts with sales, everything that was delivered to customers, paid for or not, and each step takes out one kind of cost. Here, ingredients take nine million of the thirty-one. The cafés themselves, with their rent, staff and equipment, take nearly eighteen. Head office takes three. What is left is operating profit, ${usdSay(lines.operatingProfit)}. Then come two costs that have nothing to do with coffee: interest on the loan, and tax. At the bottom is net profit, ${usdSay(lines.netProfit)}. That is where the phrase, the bottom line, comes from. Look at how small it is beside the top. Out of every dollar of sales, three cents reach the owners. So a small change near the top can be a very large one at the bottom.`,
  ),
  rule(
    "Judge the business at operating profit",
    cols(
      figure(
        levelBars({
          rows: [
            { label: "The same quarter last year", value: margin.lastYear },
            { label: "The plan", value: margin.plan },
            { label: "This quarter", value: margin.actual },
          ],
          show: (v) => `${v.toFixed(1)}%`,
        }),
        1,
        "Operating profit, out of each dollar of sales.",
      ),
      `<p>${hl("Operating margin")} = operating profit ÷ sales.</p>` +
        `<p>Stop here first. Below this line, two equal cafés can look different only because one of them borrowed more.</p>` +
        `<p>A margin also lets you compare a big company with a small one, and this year with last.</p>`,
    ),
    "Rule two: judge the business at operating profit. Divide it by sales and you have the operating margin: how much of each dollar is left after running the cafés. This quarter it is five cents. A year ago it was three point four. Why stop at this line, and not go on to the bottom? Because below it, the numbers are about loans and taxes, not about coffee. Take two cafés that are exactly alike. One was opened with the owner's savings, and the other with a bank loan. Their operating profit is the same, and their net profit is not. A margin also lets you compare companies of different sizes. But compare like with like. A supermarket lives on a very thin margin, and a software company would be ashamed of it.",
  ),
  rule(
    "The balance sheet always balances",
    table(
      5,
      "Harbour Roast on 30 September.",
      ["What it owns", "", "Who paid for it", ""],
      [
        [
          "Cash",
          usd(september.cash),
          "Bills still to pay",
          usd(september.billsToPay),
        ],
        ["Stock", usd(september.stock), "The loan", usd(september.loan)],
        [
          "Owed by customers",
          usd(september.owedToUs),
          "The owners' part",
          usd(owners.september),
        ],
        ["Equipment", usd(september.equipment), "", ""],
        [
          "<b>Total</b>",
          `<b>${usd(totalAssets(september))}</b>`,
          "<b>Total</b>",
          `<b>${usd(totalAssets(september))}</b>`,
        ],
      ],
    ) +
      `<p>${hl("The owners' part")} = what it owns − what it owes. So the two sides are always equal.</p>` +
      `<p>It is what the owners put in and left in. It is <b>not</b> what the shares are worth.</p>`,
    `Rule three: the balance sheet always balances. It is a photograph of one day. On the left is everything the company owns: cash, stock such as coffee beans, money that customers still owe, and equipment. On the right is who paid for it. Suppliers did, because some of their bills are not paid yet. The bank did, with its loan. And the owners did, with the rest. The two sides are equal, because the owners' part is worked out as whatever is left. Its formal name is equity. Be careful with it. Thirty-five million is what the owners put in, and the profit they left in, over the years. It is not what the shares are worth. That depends on the future, and no balance sheet knows the future.`,
  ),
  rule(
    "Sort cash into three groups",
    table(
      6,
      "Harbour Roast's cash in the quarter.",
      ["Group", "What is in it", "Amount"],
      [
        [
          "Operations",
          "Running the cafés, interest, tax",
          signed(flow.operations),
        ],
        ["Investing", "Building new cafés", signed(flow.newEquipment)],
        ["Financing", "Borrowing, repaying, owners", signed(flow.loan)],
        ["<b>Change in cash</b>", "", `<b>${signed(flow.change)}</b>`],
      ],
    ) +
      `<p>The ${hl("group")} matters more than the total. A growing company often has a plus, then a minus, then whatever closes the gap.</p>` +
      `<p>A minus in the <b>first</b> group is the one to worry about.</p>`,
    `Rule four: sort the cash into three groups. Operations is cash from running the business: customers pay in, and wages, rent, interest and tax go out. Investing is cash spent on things that last, here the new cafés. Financing is cash from lenders and owners, or back to them. The cash flow statement is always set out this way, because the groups mean such different things. Harbour Roast took in ${usdSay(flow.operations)} from running its business, and spent twice that on new cafés. That is a choice, and it can be stopped. Now imagine the same total with the minus in the first group. Then the cafés themselves are using up cash, and nobody chose that. The total is the same, and the story is not. So read the groups before the total.`,
  ),
  rule(
    "Equipment is charged over its life",
    table(
      7,
      "Fitting out one café, for $800,000. It lasts ten years.",
      ["", "Cash", "Charge in profit", "Left in the books"],
      [
        ["The day it opens", "−$800,000", "None", "$800,000"],
        ["Year 1", "None", "−$80,000", "$720,000"],
        ["Year 2", "None", "−$80,000", "$640,000"],
        ["Year 10", "None", "−$80,000", "$0"],
      ],
    ) +
      `<p>The yearly charge is called ${hl("depreciation")}. The ovens do wear out, so the cost is real.</p>` +
      `<p>But no cash moves that year. To get from profit to cash, <b>add it back</b>.</p>`,
    "Rule five: equipment is charged over its life. Harbour Roast pays eight hundred thousand dollars to fit out a café: the counter, the ovens, the machines. If all of it counted as a cost on the first day, that quarter would look like a disaster, and the next ten years would look too good. So accountants spread it. The café is expected to last ten years, so each year's profit takes a charge of eighty thousand. This is called depreciation. It is a real cost, because ovens do wear out. But no cash leaves the bank in that year. It all left on the first day. So when you walk from profit to cash, you add the charge back. And notice that ten years is a judgment. Say fifteen, and profit goes up, though nothing has changed in any café.",
  ),
  rule(
    "Watch the three quiet users of cash",
    table(
      8,
      "What took cash and did not touch profit, this quarter.",
      ["What happened", "Cash"],
      [
        ["Stock grew: beans were bought early", less(MOVES.stock)],
        ["Customers took longer to pay", less(MOVES.owedToUs)],
        ["Suppliers were paid sooner", signed(MOVES.billsToPay)],
        ["<b>Together</b>", `<b>${signed(flow.working)}</b>`],
      ],
    ) +
      `<p>The money tied up here is called ${hl("working capital")}.</p>` +
      `<p>Each one also runs the other way. Use up the beans, collect the debts, pay later, and cash comes back.</p>`,
    `Rule six: watch the three quiet users of cash. None of them shows in profit. First, stock. Harbour Roast bought beans early, while the price was low. The money has gone, but beans in a warehouse are not a cost until they are used. Second, customers. More offices buy on account now, and they take longer to pay. Third, suppliers. The company paid some bills sooner than it used to. Together these took ${usdSay(Math.abs(flow.working))}, more than the whole net profit. The money tied up this way is called working capital. Every one of them can run in reverse, and then cash comes in with no extra profit. That is why one quarter's cash proves little. Look at a year or more, and at which way it keeps going.`,
  ),
  rule(
    "See how the three join",
    cols(
      figure(
        chain({
          boxes: [
            {
              title: "Profit statement",
              lines: [`Net profit ${usd(lines.netProfit)}`],
            },
            {
              title: "Cash flow statement",
              lines: [
                `${signed(flow.operations)}, ${signed(flow.newEquipment)}, ${signed(flow.loan)}`,
              ],
            },
            {
              title: "Balance sheet",
              lines: [
                `Cash: ${usd(JUNE.cash)} in June, now ${usd(september.cash)}`,
              ],
            },
          ],
          links: [
            "is where the cash flow starts",
            `change in cash: ${signed(flow.change)}`,
          ],
        }),
        2,
        "The same quarter, passed along.",
      ),
      `<p>Two checks:</p>` +
        steps([
          "The change in cash is the gap between the two balance sheets' cash.",
          `The owners' part grows by the profit they leave in: ${usd(ownersPart(JUNE))} + ${usd(lines.netProfit)} = ${usd(owners.september)}. Add shares sold, and take off shares bought back: here, none.`,
        ]) +
        `<p>If a model fails either one, the model is wrong.</p>`,
    ),
    `Rule seven: see how the three join. Net profit, the last line of the first statement, is the first line of the cash flow statement. Add back the equipment charge, take off the working capital, then the new cafés and the loan, and you reach the change in cash. That change is exactly the gap between the cash on June's balance sheet and the cash on September's. And the profit that the owners leave in adds to their part: ${usdSay(ownersPart(JUNE))} becomes ${usdSay(owners.september)}. Harbour Roast pays no dividend, so all of it stays, and it neither sold new shares nor bought any back, which would move that part too. Analysts use these two joins as tests. When someone hands you a spreadsheet that forecasts all three statements, look there first. A model works out the owners' part on its own, from June's figure and the profit. If the balance sheet then does not balance, something in the model is broken, and no number in it can be trusted.`,
  ),
  rule(
    "Know which lines to read first",
    table(
      9,
      "Six lines, and the question each one answers.",
      ["Line", "Question"],
      [
        ["Sales, and sales per café", "Is it growing, or only opening?"],
        ["Operating margin", "How much of each dollar is left?"],
        ["Cash from operations, beside profit", "Does profit become cash?"],
        ["Spending on equipment", "Is it growing, or just repairing?"],
        ["Cash, beside loans", "How long could it last?"],
        ["Stock and customers' debts", "Do they grow faster than sales?"],
      ],
    ) + `<p>Always beside another number: last year, or a rival.</p>`,
    "Rule eight: know which lines to read first. A real set of accounts runs to many pages, and nobody reads them evenly. Start with six. Sales, and sales per café, to see whether the business is growing or only opening more doors. Operating margin, to see what is left of each dollar. Cash from operations, set beside profit, to see whether profit turns into money. Spending on equipment, to see whether the company is growing or only repairing. Cash beside loans, to see how long it could last in a bad year. And stock and customers' debts, to see whether they grow faster than sales, which is an early warning. No line means much alone. Put each one beside last year, or beside a rival, and then ask your question.",
  ),
  rule(
    "“Adjusted” means something was left out",
    `<p>Many companies also give an ${hl("adjusted")} profit. It leaves out “unusual” costs.</p>` +
      table(
        10,
        "Three questions for any adjusted number.",
        ["Ask", "Because"],
        [
          ["What was left out?", "The name does not tell you"],
          ["Was it there last year too?", "Then it is not unusual"],
          ["Were lucky gains left out as well?", "Or only the bad news?"],
        ],
      ) +
      `<p>US companies must show the standard figure too, and how the two differ.</p>` +
      `<p class="small">Source: SEC Regulation G, 17 CFR 244.100.</p>`,
    "Rule nine: adjusted means that something was left out. The standard rules for accounts give one profit. Many companies also give a second one, and call it adjusted. They take out costs that they say are unusual, such as closing a warehouse. That can be fair. If a fire happens once, leaving it out shows you the normal business. But ask three questions. What was left out? Was it there last year as well? A company that closes a few warehouses every year does not have an unusual cost. It has a cost. And were the lucky gains left out too, or only the bad news? In the United States, the rules help you. A company that gives an adjusted figure must show the standard one with it, and how to get from one to the other.",
  ),
  rule(
    "The notes say what the lines can't",
    `<p>Pages of notes follow the three statements. Four things to look for:</p>` +
      steps([
        "<b>Leases</b>: rent already promised, often for years",
        "<b>Loans</b>: when each must be repaid, and at what rate",
        "<b>Counting</b>: when a sale becomes a sale",
        "<b>Claims</b>: court cases and other bills that may come",
      ]) +
      env(
        "note",
        "Harbour Roast's statements are simplified. A real café chain also shows its leases on the balance sheet, and they can be larger than its loans.",
      ),
    "Rule ten: the notes say what the lines can't. After the three statements come pages of notes, and experienced analysts often start there. Look for four things. Leases: a café chain has promised rent for years ahead, and that promise is a kind of debt. Loans: the balance sheet says how much, and the notes say when it must be repaid. Counting: when does a sale become a sale? A company that changes this rule can grow without selling anything more. And claims, such as court cases that may end in a bill. One warning about our example. Harbour Roast's statements are simplified, so that you can see the joins. On the balance sheet of a real café chain, leases have lines of their own, and they can be larger than the loans.",
  ),
];
