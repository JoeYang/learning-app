/**
 * The SVG pieces every diagram module of the NFL course shares: escaping, the number format, and
 * an arrow that bends smoothly through its points and ends in a small triangle. A deck is one
 * document, so an arrow draws its own head: there is no `<marker>` to point at.
 */

export type Pt = readonly [number, number];

export const esc = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const num = (n: number) => String(Math.round(n * 10) / 10);
export const pt = ([x, y]: Pt) => `${num(x)} ${num(y)}`;
export const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const toward = (a: Pt, b: Pt): Pt => {
  const d = dist(a, b);
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
};

/** Room for a head at the end of an arrow. */
export const HEAD = 9;

/** The line of an arrow (path data), where it ends, and the way it points there. */
export interface Stroke {
  readonly line: string;
  readonly tip: Pt;
  readonly dir: Pt;
}

/**
 * The line of an arrow: it starts `gap` past its first point, bends through the points between,
 * and stops `lead` short of its tip, to leave room for a head. None for fewer than two points or
 * for an end of no length.
 */
export function stroke(
  points: readonly Pt[],
  gap: number,
  lead: number,
): Stroke | undefined {
  const [from, second] = points;
  const tip = points.at(-1);
  const prev = points.at(-2);
  if (!from || !second || !tip || !prev) return undefined;
  if (dist(from, second) === 0 || dist(prev, tip) === 0) return undefined;
  const [sx, sy] = toward(from, second);
  const dir = toward(prev, tip);
  const start: Pt = [from[0] + sx * gap, from[1] + sy * gap];
  const base: Pt = [tip[0] - dir[0] * lead, tip[1] - dir[1] * lead];
  const bends = points.slice(1, -1).map((p, i) => {
    const next = points[i + 2] ?? tip;
    return `Q${pt(p)} ${pt([(p[0] + next[0]) / 2, (p[1] + next[1]) / 2])}`;
  });
  return { line: `M${pt(start)}${bends.join("")}L${pt(base)}`, tip, dir };
}

/** A small triangle on the tip, its base `HEAD` back along `dir`. */
export function head(tip: Pt, [dx, dy]: Pt, colour: string): string {
  const base: Pt = [tip[0] - dx * HEAD, tip[1] - dy * HEAD];
  const wing = (k: number): Pt => [
    base[0] - dy * 4.5 * k,
    base[1] + dx * 4.5 * k,
  ];
  return `<path d="M${pt(tip)}L${pt(wing(1))}L${pt(wing(-1))}Z" style="fill:${colour};stroke:${colour};stroke-width:1;stroke-linejoin:round"/>`;
}
