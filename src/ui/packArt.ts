/**
 * Booster wrappers for the workshop packs, drawn as Oliver Byrne plates: one Byrne primary per
 * card type (Peg red, Relic blue, PLONK yellow), cream paper figures and black ink rules, with a
 * crimped foil seal at each end.
 */

import type { PackKind } from '../core/index.ts';

export const BYRNE = {
  red: '#c8412b',
  blue: '#2c6e9f',
  yellow: '#e7a62c',
  black: '#1f1b17',
  paper: '#f1e7d0',
} as const;

const TYPE_FILL: Record<PackKind, string> = {
  peg: BYRNE.red,
  relic: BYRNE.blue,
  plonk: BYRNE.yellow,
};

/** Crimp teeth along a seal, from x=0 to x=100 at height y, pointing in direction dir. */
function crimp(y: number, dir: 1 | -1): string {
  const teeth = 12;
  const w = 100 / teeth;
  let d = `M0 ${y}`;
  for (let i = 0; i < teeth; i++) d += ` l${w / 2} ${3 * dir} l${w / 2} ${-3 * dir}`;
  return d;
}

/** The wrapper: crimped along the top seal left to right, then the bottom seal back. */
function body(): string {
  const teeth = 12;
  const w = 100 / teeth;
  let d = `M0 14`;
  for (let i = 0; i < teeth; i++) d += ` l${w / 2} -3 l${w / 2} 3`;
  d += ' L100 146';
  for (let i = 0; i < teeth; i++) d += ` l${-w / 2} 3 l${-w / 2} -3`;
  return d + ' Z';
}

/** Book I, Prop. I: the two circles and the equilateral triangle. Pegs are circles too. */
const pegFigure = `
  <circle cx="40" cy="70" r="20" fill="none" stroke="${BYRNE.blue}" stroke-width="2.4"/>
  <circle cx="60" cy="70" r="20" fill="none" stroke="${BYRNE.paper}" stroke-width="2.4"/>
  <path d="M40 70 L60 70 L50 52.7 Z" fill="${BYRNE.yellow}" stroke="${BYRNE.black}" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M40 70 L60 70" stroke="${BYRNE.black}" stroke-width="2.4"/>
  <circle cx="40" cy="70" r="2.4" fill="${BYRNE.black}"/>
  <circle cx="60" cy="70" r="2.4" fill="${BYRNE.black}"/>`;

/** A gallery frame: a square on its side, a quarter circle and the diagonal, Book II style. */
const relicFigure = `
  <rect x="28" y="48" width="44" height="44" fill="${BYRNE.paper}" stroke="${BYRNE.black}" stroke-width="1.6"/>
  <path d="M28 92 L28 70 A22 22 0 0 1 50 92 Z" fill="${BYRNE.red}"/>
  <path d="M72 48 L72 70 A22 22 0 0 1 50 48 Z" fill="${BYRNE.yellow}"/>
  <rect x="50" y="70" width="22" height="22" fill="${BYRNE.black}"/>
  <path d="M28 48 L72 92" stroke="${BYRNE.black}" stroke-width="1.6"/>`;

/** A PLONK in its square: blue face falling, red face rising, on the inscribed circle. */
const plonkFigure = `
  <rect x="27" y="47" width="46" height="46" fill="none" stroke="${BYRNE.black}" stroke-width="1.6"/>
  <path d="M50 49 A21 21 0 0 0 50 91 Z" fill="${BYRNE.blue}"/>
  <path d="M50 49 A21 21 0 0 1 50 91 Z" fill="${BYRNE.red}"/>
  <circle cx="50" cy="70" r="21" fill="none" stroke="${BYRNE.black}" stroke-width="1.6"/>
  <path d="M50 44 L50 96" stroke="${BYRNE.paper}" stroke-width="1.4" stroke-dasharray="2.4 2"/>
  <circle cx="42" cy="70" r="2.6" fill="${BYRNE.paper}"/>
  <path d="M55 68.5 h6 M55 71.5 h6" stroke="${BYRNE.paper}" stroke-width="1.5"/>`;

const FIGURE: Record<PackKind, string> = { peg: pegFigure, relic: relicFigure, plonk: plonkFigure };

/** Roman numeral on the wrapper's band, so the three packs read as plates of one book. */
const PLATE: Record<PackKind, string> = { peg: 'I', relic: 'II', plonk: 'III' };

export function packArt(kind: PackKind): SVGSVGElement {
  const fill = TYPE_FILL[kind];
  const ink = kind === 'plonk' ? BYRNE.black : BYRNE.paper;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 160');
  svg.setAttribute('class', `pack-art pack-art-${kind}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.innerHTML = `
    <defs>
      <linearGradient id="foil-${kind}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#8d7a55"/><stop offset="0.45" stop-color="#f4e2a8"/>
        <stop offset="0.55" stop-color="#fff6d6"/><stop offset="1" stop-color="#8d7a55"/>
      </linearGradient>
    </defs>
    <path d="${body()}" fill="${fill}" stroke="${BYRNE.black}" stroke-width="1"/>
    <path d="M0 4 L100 4 L100 14 L0 14 Z" fill="url(#foil-${kind})"/>
    <path d="${crimp(4, -1)}" fill="none" stroke="${BYRNE.black}" stroke-width="0.6"/>
    <path d="M0 146 L100 146 L100 156 L0 156 Z" fill="url(#foil-${kind})"/>
    <path d="${crimp(156, 1)}" fill="none" stroke="${BYRNE.black}" stroke-width="0.6"/>
    <rect x="7" y="20" width="86" height="120" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.8"/>
    <rect x="9.5" y="22.5" width="81" height="115" fill="none" stroke="${ink}" stroke-width="0.4" opacity="0.7"/>
    <text x="50" y="35" text-anchor="middle" font-family="EB Garamond Variable, Georgia, serif"
      font-size="8" font-weight="600" letter-spacing="1.6" fill="${ink}">PLATE ${PLATE[kind]}</text>
    <circle cx="50" cy="70" r="31" fill="${BYRNE.paper}" opacity="${kind === 'relic' ? 0.18 : 0.22}"/>
    ${FIGURE[kind]}
    <path d="M18 112 L82 112" stroke="${ink}" stroke-width="0.6"/>
    <path d="M18 128 L82 128" stroke="${ink}" stroke-width="0.6"/>`;
  return svg;
}
