/**
 * The styles of the lab page, on top of Preprint, whose variables give both themes: day
 * (`data-theme="paper"`) and night. Two columns on a desk, one on a phone, a bar with Back and
 * Next that stays in view, and no motion for those who ask for less.
 */
export const LAB_STYLE = `
body { margin: 0; background: var(--paper); color: var(--ink); font-family: var(--font-sans); font-size: 17px; line-height: 1.5; }
main.lab { max-width: 1120px; margin: 0 auto; padding: 24px 28px 32px; }
.eyebrow { color: var(--ink-muted); font-size: 14px; margin: 0 0 4px; }
h1 { font-family: var(--font-serif); font-size: 28px; line-height: 1.25; margin: 0 0 16px; font-weight: 600; }
.cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 32px; align-items: start; }
.cols > * { min-width: 0; }
.prompt { font-weight: 600; }
.choices { display: grid; gap: 8px; margin: 12px 0 16px; }
.choice { font: inherit; text-align: left; padding: 10px 14px; border: var(--line-hair) solid var(--rule); background: var(--paper); color: var(--ink); border-radius: var(--radius-sm); cursor: pointer; }
.choice:disabled { cursor: default; opacity: 1; }
.choice.right { border-color: var(--green); background: var(--green-tint); font-weight: 600; }
.choice.wrong { border-color: var(--red); background: var(--red-tint); }
.why { border-left: 3px solid var(--blue); padding: 8px 12px; background: var(--blue-tint); outline: none; }
.why p, .after p { margin: 0 0 8px; }
.tool { border: var(--line-hair) solid var(--rule-soft); padding: 16px 18px; background: var(--paper-shade); border-radius: var(--radius-md); }
.locked, .review { color: var(--ink-muted); margin: 0 0 12px; font-style: italic; }
.slider { display: block; margin: 0 0 16px; }
.slider span { display: flex; justify-content: space-between; gap: 12px; }
input[type=range] { width: 100%; margin: 6px 0 0; accent-color: var(--blue); }
table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; margin: 0 0 12px; }
th, td { text-align: left; padding: 6px 8px; border-bottom: var(--line-hair) solid var(--rule-soft); vertical-align: top; overflow-wrap: break-word; }
.n { text-align: right; white-space: nowrap; }
.formula { font-family: var(--font-mono); font-size: 13px; color: var(--ink-muted); overflow-wrap: anywhere; }
table.sheet { font-size: 15px; }
.tool button { font: inherit; font-size: 15px; padding: 6px 12px; margin: 0 8px 8px 0; border: var(--line-hair) solid var(--ink); background: var(--paper); color: var(--ink); border-radius: var(--radius-sm); }
.bad { color: var(--red); font-weight: 600; }
.good { color: var(--green); font-weight: 600; }
nav.bar { position: sticky; bottom: 0; display: flex; justify-content: space-between; gap: 12px; padding: 12px 28px; background: var(--paper); border-top: var(--line-hair) solid var(--rule-soft); }
nav.bar button { font: inherit; padding: 10px 22px; border: var(--line-hair) solid var(--ink); background: var(--paper); color: var(--ink); border-radius: var(--radius-sm); cursor: pointer; }
nav.bar #next { background: var(--ink); color: var(--paper); }
button:disabled { opacity: 0.45; cursor: default; }
[hidden] { display: none !important; }
@media (max-width: 760px) {
  .cols { grid-template-columns: minmax(0, 1fr); gap: 20px; }
  main.lab { padding: 16px 16px 24px; }
  h1 { font-size: 23px; }
  nav.bar { padding: 10px 16px; }
}
@media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto !important; transition: none !important; } }
`;
