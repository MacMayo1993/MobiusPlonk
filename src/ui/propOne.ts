/**
 * Euclid Book I, Prop. I, drawn across a level's three rounds in Byrne's inks:
 * round 1 describes the circle on A (red), round 2 the circle on B (blue), round 3 joins the
 * equilateral triangle (yellow). Earlier steps print already inked; only this round's step draws.
 */
const INK = '#332e26';
const RED = '#bf5132';
const BLUE = '#326c90';
const GOLD = '#dfa635';

const AX = 70;
const BX = 130;
const Y = 70;
const R = BX - AX;
const APEX_X = (AX + BX) / 2;
const APEX_Y = Y - (R * Math.sqrt(3)) / 2;

export const PROP_ONE_VIEWBOX = '0 0 200 140';

/** SVG markup for the figure as it stands at the start of `round` (1, 2 or 3). */
export function propOneFigure(round: number): string {
  const step = Math.min(3, Math.max(1, Math.trunc(round)));
  const drawing = (n: number) => (n === step ? ' class="prop-one-draw"' : '');
  const circle = (x: number, colour: string, n: number) =>
    `<circle cx="${x}" cy="${Y}" r="${R}" fill="none" stroke="${colour}" stroke-width="2" pathLength="1"${drawing(n)}/>`;
  const triangle = `M${AX} ${Y}L${BX} ${Y}L${APEX_X} ${APEX_Y.toFixed(2)}Z`;
  const parts = [circle(AX, RED, 1)];
  if (step >= 2) parts.push(circle(BX, BLUE, 2));
  if (step >= 3) {
    parts.push(
      `<path d="${triangle}" fill="${GOLD}" class="prop-one-fill"/>`,
      `<path d="${triangle}" fill="none" stroke="${INK}" stroke-width="2.2" pathLength="1"${drawing(3)}/>`,
    );
  }
  parts.push(
    `<line x1="${AX}" y1="${Y}" x2="${BX}" y2="${Y}" stroke="${INK}" stroke-width="2.2"/>`,
  );
  for (const x of [AX, BX]) parts.push(`<circle cx="${x}" cy="${Y}" r="3" fill="${INK}"/>`);
  return parts.join('');
}
