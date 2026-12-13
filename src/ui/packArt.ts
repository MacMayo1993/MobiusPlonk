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

/** The pack's printed name: just the kind, set large (the wrapper says it is a pack). */
export const PACK_LABEL: Record<PackKind, string> = { peg: 'Peg', relic: 'Relic', plonk: 'PLÖNK' };

/**
 * Wrinkles in the foil: a few long creases, each a light edge beside a dark one, as a sealed
 * wrapper catches the light. Fixed per kind so each pack keeps its own crumple.
 */
const CREASES: Record<PackKind, readonly [number, number, number, number][]> = {
  peg: [
    [14, 18, 30, 142],
    [70, 16, 86, 90],
    [58, 96, 92, 140],
  ],
  relic: [
    [22, 16, 12, 120],
    [80, 18, 64, 140],
    [36, 100, 70, 144],
  ],
  plonk: [
    [10, 40, 34, 144],
    [88, 16, 74, 120],
    [44, 18, 60, 60],
  ],
};

let serial = 0;
export function packArt(kind: PackKind): SVGSVGElement {
  const fill = TYPE_FILL[kind];
  const ink = kind === 'plonk' ? BYRNE.black : BYRNE.paper;
  const number = ++serial;
  const id = (name: string) => `pack-${kind}-${number}-${name}`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 160');
  svg.setAttribute('class', `pack-art pack-art-${kind}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const creases = CREASES[kind]
    .map(
      ([x1, y1, x2, y2]) =>
        `<path d="M${x1} ${y1} Q${(x1 + x2) / 2 + 3} ${(y1 + y2) / 2} ${x2} ${y2}" stroke="#fff" stroke-opacity="0.22" stroke-width="1.1" fill="none"/>` +
        `<path d="M${x1 + 1.2} ${y1} Q${(x1 + x2) / 2 + 4.2} ${(y1 + y2) / 2} ${x2 + 1.2} ${y2}" stroke="#000" stroke-opacity="0.16" stroke-width="0.9" fill="none"/>`,
    )
    .join('');
  svg.innerHTML = `
    <defs>
      <radialGradient id="${id('wax')}" cx=".3" cy=".25" r=".8">
        <stop stop-color="#ff8362"/><stop offset=".4" stop-color="#bb3723"/><stop offset="1" stop-color="#681c19"/>
      </radialGradient>
      <linearGradient id="${id('foil')}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#6f5c38"/><stop offset="0.18" stop-color="#c9b27a"/>
        <stop offset="0.42" stop-color="#f6e7b4"/><stop offset="0.5" stop-color="#fffaf0"/>
        <stop offset="0.6" stop-color="#e9d49a"/><stop offset="0.85" stop-color="#a68d5c"/>
        <stop offset="1" stop-color="#5e4c2d"/>
      </linearGradient>
      <pattern id="${id('ribs')}" width="2.2" height="10" patternUnits="userSpaceOnUse">
        <rect width="1.1" height="10" fill="#000" fill-opacity="0.22"/>
        <rect x="1.1" width="0.5" height="10" fill="#fff" fill-opacity="0.35"/>
      </pattern>
      <!-- Pillow shading: the wrapper bulges, so its middle is lit and its edges fall away. -->
      <linearGradient id="${id('pillow')}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#000" stop-opacity="0.38"/>
        <stop offset="0.12" stop-color="#000" stop-opacity="0.08"/>
        <stop offset="0.4" stop-color="#fff" stop-opacity="0.12"/>
        <stop offset="0.62" stop-color="#fff" stop-opacity="0.04"/>
        <stop offset="0.9" stop-color="#000" stop-opacity="0.12"/>
        <stop offset="1" stop-color="#000" stop-opacity="0.42"/>
      </linearGradient>
      <linearGradient id="${id('fall')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#000" stop-opacity="0.28"/>
        <stop offset="0.1" stop-color="#000" stop-opacity="0"/>
        <stop offset="0.9" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity="0.32"/>
      </linearGradient>
      <linearGradient id="${id('gloss')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0.28" stop-color="#fff" stop-opacity="0"/>
        <stop offset="0.36" stop-color="#fff" stop-opacity="0.32"/>
        <stop offset="0.4" stop-color="#fff" stop-opacity="0.08"/>
        <stop offset="0.47" stop-color="#fff" stop-opacity="0.2"/>
        <stop offset="0.55" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <filter id="${id('grain')}" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="${PLATE[kind].length * 7}"/>
        <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.5 0"/>
        <feComposite in2="SourceGraphic" operator="in"/>
      </filter>
      <clipPath id="${id('clip')}"><path d="${body()}"/></clipPath>
    </defs>
    <path d="${body()}" fill="${fill}"/>
    <g clip-path="url(#${id('clip')})">
      <rect x="7" y="20" width="86" height="120" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.8"/>
      <rect x="9.5" y="22.5" width="81" height="115" fill="none" stroke="${ink}" stroke-width="0.4" opacity="0.7"/>
      <text x="50" y="34" text-anchor="middle" font-family="EB Garamond Variable, Georgia, serif"
        font-size="7.5" font-weight="600" letter-spacing="1.8" fill="${ink}">PLATE ${PLATE[kind]}</text>
      <circle cx="50" cy="68" r="31" fill="${BYRNE.paper}" opacity="${kind === 'relic' ? 0.18 : 0.22}"/>
      <g transform="translate(0 -2)">${FIGURE[kind]}</g>
      <path d="M16 104 L84 104 M16 106 L84 106" stroke="${ink}" stroke-width="0.5"/>
      <path d="M16 128 L84 128" stroke="${ink}" stroke-width="0.6"/>
      ${creases}
      <rect width="100" height="160" fill="url(#${id('pillow')})"/>
      <rect width="100" height="160" fill="url(#${id('fall')})"/>
      <rect width="100" height="160" fill="url(#${id('gloss')})"/>
      <rect width="100" height="160" fill="#fff" filter="url(#${id('grain')})" opacity="0.35"/>
    </g>
    <path d="${body()}" fill="none" stroke="${BYRNE.black}" stroke-width="0.9"/>
    <!-- Crimped seals: ribbed foil with a serrated edge. -->
    <g class="pack-strip">
      <path d="M0 12H100V16L88 18 82 16 69 19 60 17 52 18 44 16 37 19 24 17 18 18 7 16 0 18Z" fill="#f5deb2"/>
      <path d="M0 4 L100 4 L100 15 L0 15 Z" fill="url(#${id('foil')})"/>
      <path d="M0 4 L100 4 L100 15 L0 15 Z" fill="url(#${id('ribs')})"/>
      <path d="M0 15 L100 15" stroke="#000" stroke-opacity="0.35" stroke-width="0.8"/>
      <path d="${crimp(4, -1)}" fill="none" stroke="${BYRNE.black}" stroke-width="0.6"/>
      <g transform="translate(84,16)">
        <path d="M-11 -3 Q-9 -12 -3 -10 Q6 -14 10 -5 Q14 1 9 6 Q5 13 -4 10 Q-13 9 -11 -3Z" fill="url(#${id('wax')})" stroke="#621d12" stroke-width=".8"/>
        <circle r="7.7" stroke="#ffac7e" stroke-width=".8" fill="#861d17"/>
        <path d="M-5 3L0 -5 5 3Z M-4 0H4" stroke="#ffc97d" fill="none" stroke-width="1.3"/>
      </g>
    </g>
    <g>
      <path d="M0 145 L100 145 L100 156 L0 156 Z" fill="url(#${id('foil')})"/>
      <path d="M0 145 L100 145 L100 156 L0 156 Z" fill="url(#${id('ribs')})"/>
      <path d="M0 145 L100 145" stroke="#000" stroke-opacity="0.35" stroke-width="0.8"/>
      <path d="${crimp(156, 1)}" fill="none" stroke="${BYRNE.black}" stroke-width="0.6"/>
    </g>`;
  return svg;
}
