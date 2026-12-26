/**
 * Euclid Book I, Prop. I, drawn across a level's three rounds in Byrne's inks:
 * round 1 describes the circle on A (red), round 2 the circle on B (blue), round 3 joins the
 * equilateral triangle (yellow). Earlier steps print already inked; only this round's step draws.
 */
const INK = '#332e26';
const RED = '#bf5132';
const BLUE = '#326c90';
const GOLD = '#dfa635';

const MID = 100;
const Y = 70;
const R = 60;
const APEX_Y = Y - (R * Math.sqrt(3)) / 2;

export const PROP_ONE_VIEWBOX = '0 0 200 140';

/** The same compass construction on the cover and field guide, symmetric about x = 105. */
export function guideCompass(): SVGSVGElement {
  const compass = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  compass.setAttribute('viewBox', '0 0 210 108');
  compass.setAttribute('class', 'guide-compass');
  compass.setAttribute('aria-hidden', 'true');
  compass.innerHTML =
    '<g fill="none" stroke="currentColor"><circle cx="82" cy="54" r="46"/><circle cx="128" cy="54" r="46"/><path d="M11 54h188M105 4v100" stroke-dasharray="2 4" opacity=".5"/><path d="m82 54 23-39.84L128 54Z" stroke-width="1.7"/></g><g fill="currentColor"><circle cx="82" cy="54" r="2"/><circle cx="128" cy="54" r="2"/><circle cx="105" cy="14.16" r="2"/></g>';
  return compass;
}

/** SVG markup for the figure as it stands at the start of `round` (1, 2 or 3). */
export function propOneFigure(round: number): string {
  const step = Math.min(3, Math.max(1, Math.trunc(round)));
  // Centre the visible construction. Only stages two and three need room for both circles.
  const ax = step === 1 ? MID : MID - R / 2;
  const bx = ax + R;
  const drawing = (n: number) => (n === step ? ' class="prop-one-draw"' : '');
  const circle = (x: number, colour: string, n: number) =>
    `<circle cx="${x}" cy="${Y}" r="${R}" fill="none" stroke="${colour}" stroke-width="2" pathLength="1"${drawing(n)}/>`;
  // A bright point of ink leads the line round (prop-one-tip in styles.css).
  const tip = (shape: string) =>
    `<${shape} fill="none" stroke-width="5" stroke-linecap="round" pathLength="1" class="prop-one-tip"/>`;
  const triangle = `M${ax} ${Y}L${bx} ${Y}L${MID} ${APEX_Y.toFixed(2)}Z`;
  const parts = [circle(ax, RED, 1)];
  if (step >= 2) parts.push(circle(bx, BLUE, 2));
  if (step >= 3) {
    parts.push(
      `<path d="${triangle}" fill="${GOLD}" class="prop-one-fill"/>`,
      `<path d="${triangle}" fill="none" stroke="${INK}" stroke-width="2.2" pathLength="1"${drawing(3)}/>`,
    );
  }
  parts.push(
    `<line x1="${ax}" y1="${Y}" x2="${bx}" y2="${Y}" stroke="${INK}" stroke-width="2.2"/>`,
  );
  parts.push(
    tip(
      step === 3
        ? `path d="${triangle}"`
        : `circle cx="${step === 1 ? ax : bx}" cy="${Y}" r="${R}"`,
    ),
  );
  for (const x of [ax, bx]) parts.push(`<circle cx="${x}" cy="${Y}" r="3" fill="${INK}"/>`);
  return parts.join('');
}
