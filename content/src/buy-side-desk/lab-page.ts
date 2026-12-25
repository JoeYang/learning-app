import { readFileSync } from "node:fs";
import { bridgeClientScript } from "@joes-learning-app/kits";
import { labScript } from "./lab-script";
import { LAB_STYLE } from "./lab-style";
import { closeLab, ticketLab } from "./lab-tables";
import type { Lab, LabStep } from "./lab-types";

/**
 * Writes the two files of a lab: `manifest.json`, whose questions are the steps' questions in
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

/** A tool of a step: the numbers that its script looks up, and its markup, all disabled. */
interface Tool {
  readonly data: unknown;
  readonly html: string;
  /** Styles of this tool alone, so that a page without it stays as it is. */
  readonly style?: string;
}

const chips = (id: string, label: string, names: readonly string[]) =>
  `<div class="chips" id="${id}" role="group" aria-label="${label}">` +
  names
    .map(
      (name) =>
        `<button type="button" aria-pressed="false" disabled>${escape(name)}</button>`,
    )
    .join("") +
  `</div>`;

const output = (id: string) =>
  `<output id="${id}" aria-live="polite"></output>`;

/** A table of a name and its value on each row. A value is text, or an output's place. */
const readout = (rows: readonly (readonly [string, string])[]) =>
  `<table><tbody>${rows.map(([label, value]) => `<tr><th scope="row">${label}</th><td class="n">${value}</td></tr>`).join("")}</tbody></table>`;

const { size, check, hedge, exit } = ticketLab;
const rowLabels = check.tickets[0]?.[0]?.rows.map((row) => row.label) ?? [];

const button = (id: string, label: string) =>
  `<p><button type="button" class="send" id="${id}" disabled>${label}</button></p>`;

const { impact, explain, reconcile, mandate } = closeLab;

/** Every tool of the course's labs, by the name that a step gives. Each has its script. */
const TOOLS: Readonly<Record<string, Tool>> = {
  size: {
    data: size,
    html:
      chips(
        "size-stock",
        "The stock",
        size.stocks.map((s) => `${s.label} ${s.volatility} a day`),
      ) +
      readout([
        ["Risk budget a day", size.budget],
        ["Position", output("size-position")],
        ["Typical daily move", output("size-move")],
      ]),
  },
  check: {
    data: check,
    html:
      chips("check-side", "Buy or short", check.sides) +
      `<div class="stepper" role="group" aria-label="Size">` +
      `<button type="button" id="check-down" aria-label="Smaller" disabled>−</button>` +
      output("check-size") +
      `<button type="button" id="check-up" aria-label="Larger" disabled>+</button></div>` +
      `<table><thead><tr><th></th><th class="n">Now</th><th class="n">After</th><th class="n">Limit</th></tr></thead><tbody>` +
      rowLabels
        .map(
          (label, k) =>
            `<tr id="check-row-${String(k)}"><th scope="row">${label}</th><td class="n" id="check-now-${String(k)}"></td>` +
            `<td class="n">${output(`check-after-${String(k)}`)}</td><td class="n" id="check-limit-${String(k)}"></td></tr>`,
        )
        .join("") +
      `<tr><th scope="row">Result</th><td class="n" colspan="3">${output("check-result")}</td></tr></tbody></table>` +
      `<p>The stock: beta ${check.stock.beta}, trading ${check.stock.volume} a day.</p>`,
  },
  hedge: {
    data: hedge,
    html:
      chips(
        "hedge-beta",
        "The stock's beta",
        hedge.betas.map((b) => `Beta ${b.beta}`),
      ) +
      `<p><button type="button" class="send" id="hedge-go" disabled>Hedge with futures</button></p>` +
      readout([
        ["Net before the buy", hedge.netBefore],
        ["The buy", hedge.buy],
        ["Net after the buy", output("hedge-after")],
        ["Futures sold", output("hedge-futures")],
        ["Net left", output("hedge-left")],
      ]) +
      `<p>One SPI 200 future is ${hedge.future}: ${hedge.index} points, a round number for illustration, at ${hedge.pointValue} a point.</p>`,
  },
  exit: {
    data: exit,
    html:
      chips(
        "exit-volume",
        "What the stock trades a day",
        exit.volumes.map((v) => `${v.volume} a day`),
      ) +
      readout([
        ["The order", exit.order],
        ["Days to sell", output("exit-days")],
        ["Limit, days", output("exit-limit")],
        ["Result", output("exit-result")],
      ]) +
      `<p><button type="button" class="send" id="exit-send" disabled>Send</button></p>` +
      `<p>${output("exit-sent")}</p>`,
  },
  impact: {
    data: impact,
    html:
      `<p>The order, as a share of a day's volume:</p>` +
      chips(
        "impact-share",
        "The order's share of a day's volume",
        impact.orders.map((o) => o.share),
      ) +
      readout([
        ["Daily volatility", impact.volatility],
        ["Impact", output("impact-cost")],
        ["Edge", impact.edge],
        ["Left of the edge", output("impact-left")],
      ]) +
      `<p>Left is the edge less the impact. Impact only: the spread and fees come on top.</p>`,
    style:
      "#impact-share { display: grid; grid-template-columns: repeat(3, 1fr); }\n",
  },
  explain: {
    data: explain,
    html:
      button("explain-go", "Show the explain") +
      `<table><tbody><tr><th scope="row">Change in the fund's value</th><td class="n">${explain.total}</td></tr>` +
      explain.lines
        .map(
          ({ label }, k) =>
            `<tr id="explain-row-${String(k)}" hidden><th scope="row">${label}</th><td class="n">${output(`explain-line-${String(k)}`)}</td></tr>`,
        )
        .join("") +
      `</tbody></table><p>${output("explain-sum")}</p>`,
  },
  reconcile: {
    data: reconcile,
    html:
      button("rec-compare", "Compare") +
      `<table class="rec"><thead><tr><th>Holding</th><th class="n">Ledger</th><th class="n">Broker</th><th class="n">Match</th></tr></thead><tbody>` +
      reconcile.rows
        .map(({ holding }, k) => {
          const n = String(k);
          return (
            `<tr><th scope="row"><button type="button" id="rec-row-${n}" disabled>${holding}</button></th>` +
            `<td class="n" id="rec-ledger-${n}"></td><td class="n" id="rec-broker-${n}"></td><td class="n">${output(`rec-mark-${n}`)}</td></tr>`
          );
        })
        .join("") +
      `</tbody></table><p>${output("rec-cause")}</p>` +
      button("rec-repair", "Repair") +
      `<p>${output("rec-state")}</p>` +
      `<p>Cash is shares times the price of the fill, ${reconcile.rejected.price}.</p>`,
    style:
      ".rec th, .rec td { vertical-align: middle; }\n" +
      ".rec th button { width: 100%; text-align: left; }\n" +
      ".rec th button:disabled { opacity: 1; border-color: transparent; background: none; }\n",
  },
  mandate: {
    data: mandate,
    html:
      `<div class="stepper" role="group" aria-label="Tonight's value">` +
      `<button type="button" id="mandate-down" aria-label="Lower value" disabled>−</button>` +
      `<span>Tonight's value</span>` +
      `<button type="button" id="mandate-up" aria-label="Higher value" disabled>+</button></div>` +
      readout([
        ["The peak", mandate.peak],
        ["Tonight", output("mandate-value")],
        ["Fall from the peak", output("mandate-fall")],
        ["The mandate says", output("mandate-action")],
      ]) +
      `<p>From the peak: flag at ${mandate.levels.flag}, halve at ${mandate.levels.cut}, stop at ${mandate.levels.stop}.</p>`,
  },
};

/** The tool of each step. A lab that would not make a working page is an Error. */
function toolsOf(lab: Lab): { step: LabStep; tool: Tool }[] {
  if (lab.steps.length === 0) throw new Error(`${lab.id} has no step`);
  return lab.steps.map((step, i) => {
    const name = step.tool;
    const tool = TOOLS[name];
    if (!tool) throw new Error(`${lab.id}: there is no tool "${name}"`);
    // The script finds a tool's step, and its controls, by the tool's name.
    if (lab.steps.findIndex((s) => s.tool === name) !== i) {
      throw new Error(`${lab.id}: the tool "${name}" is used twice`);
    }
    return { step, tool };
  });
}

function stepHtml(lab: Lab, step: LabStep, tool: Tool, n: number): string {
  const q = step.question;
  const choices = q.options
    .map(
      (o) =>
        `<button type="button" class="choice" data-study-choice>${escape(o)}</button>`,
    )
    .join("");
  return `<section class="step" data-step="${String(n)}" data-q="${q.id}" data-answer="${String(q.answer)}" data-tool="${step.tool}" hidden>
<p class="eyebrow">${escape(lab.eyebrow)}</p>
<h1>${escape(step.heading)}</h1>
${step.intro}
<p class="prompt">${escape(step.prompt)}</p>
<div class="choices" role="group" aria-label="Your answer">${choices}</div>
<button type="button" class="fold" aria-expanded="false" hidden>Show all choices</button>
<div class="why" tabindex="-1" hidden><p><b>Why.</b> ${escape(q.why)}</p></div>
<div class="tool">
<p class="locked">Answer first, then try it.</p>
<p class="review" hidden>You answered this on an earlier visit.</p>
${tool.html}
</div>
<div class="after" hidden>${step.after}</div>
</section>`;
}

export function labHtml(lab: Lab): string {
  const tools = toolsOf(lab);
  const sections = tools.map(({ step, tool }, i) =>
    stepHtml(lab, step, tool, i + 1),
  );
  // Safe inside a script element: no "<" is left that could end it.
  const data = JSON.stringify(
    Object.fromEntries(tools.map((t) => [t.step.tool, t.tool.data])),
  ).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en" data-theme="paper">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escape(lab.title)}</title>
<style>
${PREPRINT}${LAB_STYLE}${tools.map((t) => t.tool.style ?? "").join("")}</style>
</head>
<body>
<main class="lab">
${sections.join("\n")}
</main>
<nav class="bar" id="bar" aria-label="Lab controls" hidden><button type="button" id="back">Back</button><button type="button" id="next" data-study-next disabled>Next</button></nav>
<script type="application/json" id="lab-data">${data}</script>
${bridgeClientScript()}
<script>
${labScript(lab.steps.map((s) => s.tool))}
</script>
</body>
</html>
`;
}

export function labManifest(lab: Lab): string {
  const manifest = {
    id: lab.id,
    version: lab.version,
    title: lab.title,
    track: lab.track,
    minutes: lab.minutes,
    kind: "html",
    entry: "index.html",
    questions: lab.steps.map(({ question: q }, i) => ({
      id: q.id,
      prompt: q.stem,
      options: q.options,
      answer: q.answer,
      why: q.why,
      slide: i + 1,
    })),
  };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/** The two files of a lab's folder. */
export function labFiles(lab: Lab): {
  "manifest.json": string;
  "index.html": string;
} {
  return { "manifest.json": labManifest(lab), "index.html": labHtml(lab) };
}
