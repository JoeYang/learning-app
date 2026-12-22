import { readFileSync } from "node:fs";
import { bridgeClientScript } from "@joes-learning-app/kits";
import { LAB, type LabStep, type Tool } from "../financial-analysts-lab";
import { LAB_SCRIPT } from "./lab-script";
import { LAB_STYLE } from "./lab-style";
import { tables } from "./lab-data";

/**
 * Writes the two files of the lab: `manifest.json`, whose questions are the steps' questions in
 * order (each pointing at its step), and `index.html`, one page with Preprint (the decks' fonts and
 * both themes), the steps, the numbers as a JSON block, the app's bridge script and the lab's own
 * script. It has no address in it, so it runs offline from a `blob:` URL, as decks do.
 */

const PREPRINT = readFileSync(
  new URL("../../../.lavish/preprint.css", import.meta.url),
  "utf8",
);

const escape = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const slider = (
  id: string,
  label: string,
  range: { min: number; max: number; step: number },
  value: number,
) =>
  `<label class="slider" for="${id}"><span>${label} <b id="${id}-v"></b></span>` +
  `<input type="range" id="${id}" min="${String(range.min)}" max="${String(range.max)}" step="${String(range.step)}" value="${String(value)}" disabled></label>`;

const readout = (rows: readonly (readonly [string, string])[]) =>
  `<table><tbody>${rows.map(([label, id]) => `<tr><th scope="row">${label}</th><td class="n"><output id="${id}" aria-live="polite"></output></td></tr>`).join("")}</tbody></table>`;

const t = tables;

/** The sheet's formulas, as the colleague wrote them and as they should be. */
const FORMULA = {
  wrong: "= Plan orders × Kilos an order × Price a kilo",
  right: "= Orders × Kilos an order × Price a kilo",
};

const TOOLS: Readonly<Record<Tool, string>> = {
  moves:
    slider(
      "s1-orders",
      "Orders per café a day",
      t.moves.orders,
      t.moves.start.orders,
    ) +
    slider(
      "s1-average",
      "Average order",
      t.moves.averageOrder,
      t.moves.start.averageOrder,
    ) +
    readout([
      ["Sales", "s1-sales"],
      ["Operating profit", "s1-profit"],
    ]),
  switches:
    `<p><button type="button" id="s2-next" disabled>Switch the next driver</button><button type="button" id="s2-reset" disabled>Start again</button></p>` +
    `<table><tbody><tr><th scope="row">The plan</th><td class="n">${t.switches.start}</td></tr>` +
    t.switches.steps
      .map(
        (s) =>
          `<tr data-switch hidden><th scope="row">${s.label}</th><td class="n">${s.amount}</td></tr>`,
      )
      .join("") +
    `<tr><th scope="row">Profit so far</th><td class="n"><output id="s2-profit" aria-live="polite"></output></td></tr></tbody></table>`,
  sheet:
    `<p><button type="button" id="s3-formulas" aria-pressed="false" disabled>Show formulas</button><button type="button" id="s3-fix" disabled>Fix it</button></p>` +
    `<table class="sheet"><tbody>` +
    [
      ["Orders", "= Cafés × Orders a day × Days", t.sheet.orders, ""],
      ["Sales", "= Orders × Average order", t.sheet.sales, ""],
      ["Ingredients", FORMULA.wrong, "", "s3-ingredients"],
      ["Café costs", "= Cafés × Cost a café", t.sheet.cafeCosts, ""],
      ["Head office", "an input", t.sheet.headOffice, ""],
      [
        "Operating profit",
        "= Sales − Ingredients − Café costs − Head office",
        "",
        "s3-profit",
      ],
      [
        "Check: ingredients ÷ orders",
        "should be Kilos an order × Price a kilo",
        "",
        "s3-check",
      ],
    ]
      .map(
        ([line, formula, value, id]) =>
          `<tr><th scope="row">${line ?? ""}</th><td class="formula"${id === "s3-ingredients" ? ' id="s3-ingredients-f"' : ""} hidden>${formula ?? ""}</td>` +
          `<td class="n">${id === "" ? (value ?? "") : `<output id="${id ?? ""}" aria-live="polite"></output>`}</td></tr>`,
      )
      .join("") +
    `</tbody></table>`,
  rival:
    slider(
      "s4-near",
      "Cafés near the rival",
      t.rival.cafes,
      t.rival.cafes.min,
    ) +
    readout([
      ["Average orders per café a day", "s4-orders"],
      ["Next quarter's operating profit", "s4-profit"],
    ]),
  cafe:
    slider(
      "s5-orders",
      "Orders a day at the new café",
      t.cafe.orders,
      t.cafe.start.orders,
    ) +
    slider("s5-rate", "The rate it must earn", t.cafe.rate, t.cafe.start.rate) +
    readout([
      ["What the café adds", "s5-npv"],
      ["Payback", "s5-payback"],
    ]),
  verdict: "",
};

/** Shown with step 6 once it is answered: the two desks' answers to their two questions. */
const VERDICT = `<table><thead><tr><th></th><th>Sam, inside</th><th>Alex, outside</th></tr></thead><tbody>
<tr><th scope="row">The question</th><td>Is the plan worth more than it costs?</td><td>Is the share worth more than its price?</td></tr>
<tr><th scope="row">The answer</th><td>Yes, in two steps</td><td>Hold: the price already pays for the plan, and more</td></tr>
</tbody></table><p>Both are right: they answer different questions.</p>`;

function stepHtml(step: LabStep, n: number): string {
  const q = step.question;
  const choices = q.options
    .map(
      (o, i) =>
        `<button type="button" class="choice" data-study-choice data-index="${String(i)}">${escape(o)}</button>`,
    )
    .join("");
  return `<section class="step" data-step="${String(n)}" data-q="${q.id}" data-answer="${String(q.answer)}" data-tool="${step.tool}" hidden>
<p class="eyebrow">Lab · Harbour Roast</p>
<h1>${escape(step.heading)}</h1>
<div class="cols"><div class="ask">
${step.intro}
<p class="prompt">${escape(step.prompt)}</p>
<div class="choices" role="group" aria-label="Your answer">${choices}</div>
<div class="why" tabindex="-1" hidden><p><b>Why.</b> ${escape(q.why)}</p></div>
</div><div class="tool">
<p class="locked">Answer first, then try it.</p>
<p class="review" hidden>You answered this on an earlier visit.</p>
${TOOLS[step.tool]}
<div class="after" hidden>${step.after}${step.tool === "verdict" ? VERDICT : ""}</div>
</div></div>
</section>`;
}

/** The numbers and the words the script needs, as JSON that is safe inside a script element. */
const pageData = JSON.stringify({
  ...t,
  sheet: { ...t.sheet, formula: FORMULA },
}).replace(/</g, "\\u003c");

export function labHtml(): string {
  return `<!doctype html>
<html lang="en" data-theme="paper">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escape(LAB.title)}</title>
<style>
${PREPRINT}${LAB_STYLE}</style>
</head>
<body>
<main class="lab">
${LAB.steps.map((s, i) => stepHtml(s, i + 1)).join("\n")}
</main>
<nav class="bar" id="bar" aria-label="Lab controls" hidden><button type="button" id="back">Back</button><button type="button" id="next" data-study-next disabled>Next</button></nav>
<script type="application/json" id="lab-data">${pageData}</script>
${bridgeClientScript()}
<script>
${LAB_SCRIPT}
</script>
</body>
</html>
`;
}

export function labManifest(): string {
  const manifest = {
    id: LAB.id,
    version: LAB.version,
    title: LAB.title,
    track: LAB.track,
    minutes: LAB.minutes,
    kind: "html",
    entry: "index.html",
    questions: LAB.steps.map((s, i) => ({
      id: s.question.id,
      prompt: s.question.stem,
      options: s.question.options,
      answer: s.question.answer,
      why: s.question.why,
      slide: i + 1,
    })),
  };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/** The two files of the lab's folder. */
export function labFiles(): { "manifest.json": string; "index.html": string } {
  return { "manifest.json": labManifest(), "index.html": labHtml() };
}
