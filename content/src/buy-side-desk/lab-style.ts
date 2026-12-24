/**
 * The styles of a lab page on a phone, on top of Preprint, whose variables give both themes: day
 * (`data-theme="paper"`) and night. One column at every width, every button at least 44 px high,
 * a bar with Back and Next at the bottom, and the tool high enough to be seen without a scroll
 * once the other choices are folded away.
 */
export const LAB_STYLE = `
body { margin: 0; min-height: 100vh; display: flex; flex-direction: column; background: var(--paper); color: var(--ink); font-family: var(--font-sans); font-size: 16px; line-height: 1.4; }
main.lab { box-sizing: border-box; flex: 1; width: 100%; max-width: 560px; margin: 0 auto; padding: 8px 14px 16px; }
.step p { margin: 0 0 8px; }
.step .eyebrow { color: var(--ink-muted); font-size: 13px; margin: 0; }
.step h1 { font-family: var(--font-serif); font-size: 20px; line-height: 1.3; margin: 0 0 6px; font-weight: 600; }
.step .prompt { font-weight: 600; }
button { font: inherit; box-sizing: border-box; min-height: 44px; min-width: 44px; padding: 6px 12px; border: var(--line-hair) solid var(--ink); background: var(--paper); color: var(--ink); border-radius: var(--radius-sm); cursor: pointer; }
button:disabled { opacity: 0.45; cursor: default; }
.choices { display: grid; gap: 6px; margin: 0 0 8px; }
.choice { text-align: left; border-color: var(--rule-soft); }
.choice:disabled { opacity: 1; }
.choice.right { border-color: var(--green); background: var(--green-tint); font-weight: 600; }
.choice.wrong { border-color: var(--red); background: var(--red-tint); }
.folded:not(.unfolded) .choice:not(.right):not(.wrong) { display: none; }
.fold { border: 0; padding: 0; margin: 0 0 4px; color: var(--blue); text-decoration: underline; font-size: 14px; }
.why { border-left: 3px solid var(--blue); padding: 6px 10px 1px; margin: 0 0 8px; background: var(--blue-tint); outline: none; }
.why p { margin: 0 0 5px; }
.tool { border: var(--line-hair) solid var(--rule-soft); padding: 8px 10px; margin: 0 0 8px; background: var(--paper-shade); border-radius: var(--radius-md); }
.locked, .review { color: var(--ink-muted); font-style: italic; }
.chips, .stepper { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 8px; }
.chips button { flex: 1; padding: 4px 6px; font-size: 14px; }
.chips button[aria-pressed="true"] { background: var(--ink); color: var(--paper); font-weight: 600; }
.stepper { align-items: center; justify-content: center; gap: 16px; }
.stepper output { min-width: 8em; text-align: center; font-weight: 600; }
table { border-collapse: collapse; width: 100%; font-size: 14px; font-variant-numeric: tabular-nums; margin: 0 0 8px; }
th, td { text-align: left; padding: 5px 4px; border-bottom: var(--line-hair) solid var(--rule-soft); vertical-align: top; overflow-wrap: break-word; }
.n { text-align: right; white-space: nowrap; }
tr.over th, tr.over td { background: var(--red-tint); color: var(--red); font-weight: 600; }
.bad { color: var(--red); font-weight: 600; }
.good { color: var(--green); font-weight: 600; }
.send { width: 100%; }
nav.bar { position: sticky; bottom: 0; display: flex; justify-content: space-between; gap: 12px; padding: 8px 14px; background: var(--paper); border-top: var(--line-hair) solid var(--rule-soft); }
nav.bar button { padding: 6px 22px; }
nav.bar #next { background: var(--ink); color: var(--paper); }
[hidden] { display: none !important; }
@media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto !important; transition: none !important; } }
`;
