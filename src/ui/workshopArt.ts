import type { DiscId, PartId, RelicId, StampId } from '../core/index.ts';

export type WorkshopItem = PartId | RelicId | DiscId | StampId;
export type SavantId = Extract<RelicId, `savant${string}`>;

/**
 * Oliver Byrne's Elements of Euclid (1847) diagram language:
 * Four pure woodblock pigments (vermilion red, cerulean blue, ochre yellow, deep ink black)
 * on warm vellum, drawn with crisp compass circles, chords, angle sectors, and Book V
 * proportional magnitude glyphs. Flat colour and hairline ink, no gradients or glows.
 */

const INK = '#181715';
const PAPER = '#f6efe0';
const BRASS = '#eab426';
const COBALT = '#2c7bb6';
const VERMILION = '#d94b2b';
const MONEY = '#eab426';
const GOLD = '#eab426';
const HOLE = '#181715';
const ENAMEL = '#f6efe0';

/** Part jewels, as on the board (render/palette.ts PART_COLORS; app/art.test.ts checks). */
export const PART_JEWELS: Readonly<Record<PartId, string>> = {
  mint: '#6bc195',
  furnace: '#dc7a5e',
  seamMagnet: '#9a7db6',
  parityAmplifier: '#e9af68',
  splitterPrism: '#6ac2e3',
  brassBumper: '#bf9a5b',
  chiralBumper: '#c67097',
  inverterGate: '#50aea0',
  oneSidedPeg: '#b85637',
  chainBell: '#e5ce79',
  ledgerPeg: '#94c774',
  scalingCore: '#bd5862',
  stitchPair: '#5e79cb',
  vaneMagnet: '#b87ea6',
  turnstile: '#489f8c',
  springCup: '#568cb8',
  escrowPeg: '#deb06e',
  bankShot: '#cb7390',
  blackHole: '#776bc1',
  abacusPeg: '#65a1de',
  tallyPeg: '#4286ab',
  plumbBob: '#6c8aa8',
  keystone: '#a38f6a',
  ballast: '#5b6472',
  emberPeg: '#e28e60',
  climber: '#ed9ca8',
  lantern: '#edc97c',
  evenPeg: '#e38798',
  oddPeg: '#73c0e6',
  mobiusKnot: '#76ded2',
  antipode: '#b087bd',
  glassPeg: '#abe3f1',
  duskLamp: '#b3734c',
  fusePeg: '#d56e65',
  echoChamber: '#86d0c6',
  relay: '#82c888',
  tracingPeg: '#a2c3f6',
  mirrorPeg: '#d8dde6',
  crucible: '#a0573e',
  sugarPeg: '#ffd1e8',
  tollPeg: '#8f9956',
  twoFacedPeg: '#a270a0',
  wormholePair: '#3c3d7a',
  aegisPeg: '#39c4ad',
  fastPassPeg: '#f8983e',
  skeletonKeyPeg: '#e2b839',
  gyroscopePeg: '#9c94ff',
  quotientPeg: '#65ba8d',
  jackpotPeg: '#5d90d2',
  shadowPeg: '#3a3a48',
  monolith: '#4e5285',
  ouroboros: '#3e9e8c',
  bellows: '#d48342',
  debtCollector: '#9e3e58',
  inheritancePeg: '#378e86',
  equalizerPeg: '#506eb2',
  vampirePeg: '#b13252',
  conductorPeg: '#ad762c',
  rubberBandPeg: '#eb7156',
  stencilPeg: '#638aca',
  badPressPeg: '#e6a445',
  supernovaPeg: '#f59853',
  wetPaintPeg: '#28bfaa',
  vanishingPointPeg: '#91cce9',
  compoundPeg: '#8959a8',
  pendulumWeight: '#c9a34a',
};

type Face = 0 | 1;
const FACE = [COBALT, VERMILION] as const;
const n = (v: number): string => String(Math.round(v * 100) / 100);

// Pieces -------------------------------------------------------------------------------------

/** A plain Euclidean point-peg: crisp ochre disc with fine ink ring. */
const peg = (x: number, y: number, r = 3.6, fill = BRASS): string =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" stroke="${INK}" stroke-width="1.2"/>`;

/** A part's peg: Euclidean compass ring with its board jewel & center construction dot. */
const part = (id: PartId, x: number, y: number, r = 6.4): string =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${PAPER}" stroke="${INK}" stroke-width="1.15"/>` +
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.68)}" fill="${PART_JEWELS[id]}" stroke="${INK}" stroke-width="1.1"/>` +
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.22)}" fill="${INK}"/>`;

/** A disc: Byrne primary circle with crisp inscribed construction ring. */
const disc = (x: number, y: number, face: Face | string, r = 5.6): string =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${typeof face === 'string' ? face : FACE[face]}" stroke="${INK}" stroke-width="1.2"/>` +
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.48)}" fill="none" stroke="${PAPER}" stroke-width="1.15"/>`;

/** A disc bisected down its vertical diameter: blue on the left, red on the right. */
const halfDisc = (x: number, y: number, r = 6): string =>
  `<path d="M${n(x)} ${n(y - r)}A${n(r)} ${n(r)} 0 0 0 ${n(x)} ${n(y + r)}Z" fill="${COBALT}"/>` +
  `<path d="M${n(x)} ${n(y - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + r)}Z" fill="${VERMILION}"/>` +
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${INK}" stroke-width="1.2"/>` +
  `<line x1="${n(x)}" y1="${n(y - r)}" x2="${n(x)}" y2="${n(y + r)}" stroke="${INK}" stroke-width="1"/>`;

/** A coin of cash: Byrne Book V golden square/circle magnitude medallion. */
const coin = (x: number, y: number, r = 4.6): string =>
  `<rect x="${n(x - r)}" y="${n(y - r)}" width="${n(r * 2)}" height="${n(r * 2)}" fill="${GOLD}" stroke="${INK}" stroke-width="1.15"/>` +
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.45)}" fill="${INK}"/>`;

/** Oliver Byrne filled angle-sector wedge (degrees clockwise from +x). */
const sector = (
  cx: number,
  cy: number,
  r: number,
  from: number,
  to: number,
  fill: string,
  stroke = INK,
): string => {
  const a = (from * Math.PI) / 180;
  const b = (to * Math.PI) / 180;
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  return `<path d="M${n(cx)} ${n(cy)}L${n(cx + Math.cos(a) * r)} ${n(cy + Math.sin(a) * r)}A${n(r)} ${n(r)} 0 ${large} ${to > from ? 1 : 0} ${n(cx + Math.cos(b) * r)} ${n(cy + Math.sin(b) * r)}Z" fill="${fill}" stroke="${stroke}" stroke-width="0.95" stroke-linejoin="round"/>`;
};

/** Byrne Book V blue diamond magnitude glyph. */
const dia = (cx: number, cy: number, r: number, fill = COBALT): string =>
  `<polygon points="${n(cx)},${n(cy - r)} ${n(cx + r * 0.82)},${n(cy)} ${n(cx)},${n(cy + r)} ${n(cx - r * 0.82)},${n(cy)}" fill="${fill}" stroke="${INK}" stroke-width="0.9"/>`;

/** Byrne fine compass circle. */
const compass = (cx: number, cy: number, r: number, stroke = INK, dash = ''): string =>
  `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="none" stroke="${stroke}" stroke-width="1.15"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;

/** A rail at the board's edge: the seam, cobalt on the board's side and vermilion beyond. */
const rail = (x: number, top = 5, bottom = 43): string =>
  `<rect x="${n(x)}" y="${n(top)}" width="3" height="${n(bottom - top)}" fill="${COBALT}"/>` +
  `<rect x="${n(x + 3)}" y="${n(top)}" width="3" height="${n(bottom - top)}" fill="${VERMILION}"/>` +
  `<rect x="${n(x)}" y="${n(top)}" width="6" height="${n(bottom - top)}" rx="1.5" fill="none" stroke="${INK}" stroke-width="1.5"/>`;

/** A landing slab, its colour strip on the edge a disc comes in by. */
const slab = (x: number, y: number, w: number, h: number, strip = BRASS, lit = false): string =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="1.5" fill="${lit ? '#e9d394' : PAPER}" stroke="${INK}" stroke-width="1.4"/>` +
  `<rect x="${n(x + 1.2)}" y="${n(y + 1.2)}" width="${n(w - 2.4)}" height="2" fill="${strip}"/>`;

/** A dotted path: where a disc goes. */
const trail = (d: string, colour = INK): string =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="2.1" stroke-linecap="round" stroke-dasharray="0.1 3.7"/>`;

/** An arrowhead at (x, y), pointing along (dx, dy). */
const head = (x: number, y: number, dx: number, dy: number, colour = INK, size = 4.6): string => {
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const bx = x - ux * size;
  const by = y - uy * size;
  const w = size * 0.6;
  return `<path d="M${n(x)} ${n(y)}L${n(bx - uy * w)} ${n(by + ux * w)}L${n(bx + uy * w)} ${n(by - ux * w)}Z" fill="${colour}" stroke="${colour}" stroke-width="1" stroke-linejoin="round"/>`;
};

/**
 * A solid arrow along a quadratic from (x1, y1) through control (cx, cy) to its tip (x2, y2).
 * Pass the control as the start for a straight arrow.
 */
const arrow = (
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  colour = INK,
  width = 2.4,
): string => {
  const dx = x2 - cx || x2 - x1;
  const dy = y2 - cy || y2 - y1;
  const length = Math.hypot(dx, dy) || 1;
  const ex = x2 - (dx / length) * 3.4;
  const ey = y2 - (dy / length) * 3.4;
  return (
    `<path d="M${n(x1)} ${n(y1)}Q${n(cx)} ${n(cy)} ${n(ex)} ${n(ey)}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round"/>` +
    head(x2, y2, dx, dy, colour)
  );
};

/** A straight arrow. */
const straight = (x1: number, y1: number, x2: number, y2: number, colour = INK, width = 2.4) =>
  arrow(x1, y1, x1, y1, x2, y2, colour, width);

/** Short strokes radiating from a point: something struck or lit. */
const burst = (x: number, y: number, r1: number, r2: number, colour = INK, count = 8, turn = 0) =>
  Array.from({ length: count }, (_, i) => {
    const a = turn + (i / count) * Math.PI * 2;
    return `<path d="M${n(x + Math.cos(a) * r1)} ${n(y + Math.sin(a) * r1)}L${n(x + Math.cos(a) * r2)} ${n(y + Math.sin(a) * r2)}" stroke="${colour}" stroke-width="1.8" stroke-linecap="round"/>`;
  }).join('');

/** An arc of a circle, angles in degrees clockwise from +x. */
const arc = (
  x: number,
  y: number,
  r: number,
  from: number,
  to: number,
  colour = INK,
  width = 2,
): string => {
  const a = (from * Math.PI) / 180;
  const b = (to * Math.PI) / 180;
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  return `<path d="M${n(x + Math.cos(a) * r)} ${n(y + Math.sin(a) * r)}A${n(r)} ${n(r)} 0 ${large} ${to > from ? 1 : 0} ${n(x + Math.cos(b) * r)} ${n(y + Math.sin(b) * r)}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round"/>`;
};

/** An arc with an arrowhead at its end. */
const turnArrow = (x: number, y: number, r: number, from: number, to: number, colour = INK) => {
  const b = (to * Math.PI) / 180;
  const sense = to > from ? 1 : -1;
  // Stop the line short of the head.
  const stop = to - (sense * ((3.2 / r) * 180)) / Math.PI;
  return (
    arc(x, y, r, from, stop, colour, 2.2) +
    head(
      x + Math.cos(b) * r,
      y + Math.sin(b) * r,
      -Math.sin(b) * sense,
      Math.cos(b) * sense,
      colour,
    )
  );
};

/** Bold figures: a multiplier or a sum, knocked out of whatever is behind them. */
const label = (x: number, y: number, text: string, colour: string, size = 12): string =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${size}" font-weight="900" text-anchor="middle" fill="${colour}" stroke="${PAPER}" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${text}</text>`;

/** A log spiral's arm, from radius `r0` out to `r1`, turning `turns` times. */
const spiral = (x: number, y: number, r0: number, r1: number, start: number, turns: number) => {
  const steps = 28;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const r = r0 * Math.pow(r1 / r0, t);
    const a = start + t * turns * Math.PI * 2;
    return `${n(x + Math.cos(a) * r)} ${n(y + Math.sin(a) * r)}`;
  });
  return `M${points.join('L')}`;
};

/** Sierpinski's triangle: the corners and sides of the filled triangles, `depth` steps down. */
const sierpinski = (
  x: number,
  y: number,
  side: number,
  depth: number,
): (readonly [number, number, number])[] => {
  if (depth === 0) return [[x, y, side]];
  const half = side / 2;
  return [
    ...sierpinski(x, y, half, depth - 1),
    ...sierpinski(x + half, y, half, depth - 1),
    ...sierpinski(x + half / 2, y - half * 0.866, half, depth - 1),
  ];
};

/** Three gallery frames in a row, filled left to right. */
const frames = (fills: readonly string[]): string =>
  fills
    .map(
      (fill, i) =>
        `<rect x="${6 + i * 13}" y="17" width="10" height="14" fill="${fill}" stroke="${INK}" stroke-width="1.15"/>`,
    )
    .join('');

// Items --------------------------------------------------------------------------------------

const ART: Record<Exclude<WorkshopItem, SavantId>, () => string> = {
  // Parts: what the peg does when a disc meets it.
  mint: () =>
    straight(8, 3, 11, 9, COBALT, 2) +
    disc(12, 14, 0) +
    part('mint', 19, 28) +
    straight(24, 23, 30, 18, GOLD, 2.1) +
    straight(25, 28, 34, 27, GOLD, 2.1) +
    coin(35, 14) +
    coin(40, 27),

  furnace: () =>
    straight(24, 17, 24, 21, VERMILION, 2) +
    disc(24, 11, 1) +
    peg(7, 33) +
    peg(41, 33) +
    straight(17, 30, 11, 32, VERMILION, 2) +
    straight(31, 30, 37, 32, VERMILION, 2) +
    arc(24, 28, 12, 148, 204, PART_JEWELS.furnace, 1.8) +
    arc(24, 28, 12, -24, 32, PART_JEWELS.furnace, 1.8) +
    part('furnace', 24, 28),

  seamMagnet: () =>
    rail(40) +
    trail('M6 4L9 10') +
    disc(12, 14, 0) +
    part('seamMagnet', 14, 30) +
    arrow(20, 24, 28, 22, 36, 14, PART_JEWELS.seamMagnet),

  parityAmplifier: () =>
    halfDisc(14, 13, 6.4) +
    turnArrow(14, 13, 10, 200, 320) +
    part('parityAmplifier', 18, 34) +
    label(36, 31, '×2', VERMILION, 15),

  splitterPrism: () =>
    straight(24, 2, 24, 10, INK, 2.1) +
    peg(24, 17, 6.6) +
    `<path d="M24 13.4L28 20.2H20Z" fill="${PART_JEWELS.splitterPrism}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>` +
    straight(19, 23, 13, 31, COBALT, 2.2) +
    straight(29, 23, 35, 31, VERMILION, 2.2) +
    disc(10, 37, 0) +
    disc(38, 37, 1),

  brassBumper: () =>
    trail('M6 6L15 22') +
    part('brassBumper', 21, 33, 7.4) +
    arrow(19, 24, 22, 12, 30, 9) +
    disc(37, 9, 0),

  chiralBumper: () =>
    peg(24, 30, 7) +
    `<path d="M24 26V34A4 4 0 0 1 24 26Z" fill="${COBALT}"/><path d="M24 26V34A4 4 0 0 0 24 26Z" fill="${VERMILION}"/><circle cx="24" cy="30" r="4" fill="none" stroke="${INK}" stroke-width="1.2"/>` +
    arrow(17, 27, 14, 24, 10, 23, COBALT) +
    arrow(31, 27, 34, 24, 38, 23, VERMILION) +
    disc(7, 15, 0) +
    disc(41, 15, 1),

  inverterGate: () =>
    straight(14, 11, 19, 17, COBALT, 2.1) +
    straight(29, 31, 34, 37, VERMILION, 2.1) +
    disc(12, 7, 0, 5) +
    `<circle cx="24" cy="24" r="8.4" fill="none" stroke="${INK}" stroke-width="5"/><circle cx="24" cy="24" r="8.4" fill="none" stroke="${PART_JEWELS.inverterGate}" stroke-width="2.6"/>` +
    turnArrow(24, 24, 13.5, -70, 20) +
    disc(36, 41, 1, 5),

  oneSidedPeg: () =>
    straight(14, 3, 14, 35, COBALT, 2.2) +
    `<circle cx="16" cy="22" r="7" fill="none" stroke="${INK}" stroke-width="5.2"/><circle cx="16" cy="22" r="7" fill="none" stroke="${VERMILION}" stroke-width="2.8"/>` +
    disc(14, 41, 0) +
    straight(38, 12, 28, 17, VERMILION, 1.8) +
    arrow(27, 19, 34, 23, 40, 31, VERMILION, 2.2) +
    disc(38, 7, 1, 4.6),

  chainBell: () =>
    `<circle cx="24" cy="24" r="10.6" fill="none" stroke="${PART_JEWELS.chainBell}" stroke-width="2.2"/>` +
    [
      [18, 24, 12, 24],
      [30, 24, 36, 24],
      [21, 19, 18, 14],
      [27, 19, 30, 14],
      [21, 29, 18, 34],
      [27, 29, 30, 34],
    ]
      .map(([x1, y1, x2, y2]) => straight(x1!, y1!, x2!, y2!, INK, 1.6))
      .join('') +
    [
      [8, 24],
      [40, 24],
      [16, 10],
      [32, 10],
      [16, 38],
      [32, 38],
    ]
      .map(([x, y]) => peg(x!, y!, 3.8, PART_JEWELS.chainBell))
      .join('') +
    part('chainBell', 24, 24),

  ledgerPeg: () =>
    [38, 34, 30]
      .map(
        (y) =>
          `<ellipse cx="12" cy="${y}" rx="8" ry="3.4" fill="${MONEY}" stroke="${INK}" stroke-width="1.4"/>`,
      )
      .join('') +
    arrow(14, 24, 18, 14, 25, 14) +
    part('ledgerPeg', 33, 17) +
    coin(39, 34, 4.2),

  scalingCore: () =>
    part('scalingCore', 12, 33) +
    [
      [22, 34, 8],
      [30, 34, 15],
      [38, 34, 22],
    ]
      .map(
        ([x, base, h]) =>
          `<rect x="${x}" y="${base! + 6 - h!}" width="6" height="${h}" rx="1" fill="${COBALT}" stroke="${INK}" stroke-width="1.4"/>`,
      )
      .join('') +
    arrow(19, 18, 24, 10, 33, 6),

  stitchPair: () =>
    `<path d="M10 30H38" stroke="${PART_JEWELS.stitchPair}" stroke-width="2"/>` +
    [14, 19, 24, 29, 34]
      .map(
        (x) =>
          `<path d="M${x - 1.6} 27.4L${x + 1.6} 32.6" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`,
      )
      .join('') +
    part('stitchPair', 7, 30, 5.8) +
    part('stitchPair', 41, 30, 5.8) +
    disc(7, 15, 0, 5.2) +
    disc(41, 15, 1, 5.2) +
    arrow(13, 11, 24, 2, 35, 11, COBALT, 2.2),

  vaneMagnet: () =>
    `<circle cx="17" cy="27" r="14" fill="none" stroke="${PART_JEWELS.vaneMagnet}" stroke-width="1.2" opacity="0.6"/>` +
    [27, 33]
      .map(
        (x) =>
          `<path d="M${x} 21L${x + 4} 27L${x} 33" fill="none" stroke="${PART_JEWELS.vaneMagnet}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.55"/>`,
      )
      .join('') +
    straight(22, 27, 45, 27, PART_JEWELS.vaneMagnet, 3) +
    part('vaneMagnet', 17, 27) +
    turnArrow(17, 27, 10.4, 200, 290) +
    trail('M5 3Q20 8 30 12') +
    disc(36, 13, 0, 5),

  blackHole: () =>
    [0, Math.PI]
      .map(
        (start) =>
          `<path d="${spiral(20, 27, 6, 16, start, -0.75)}" fill="none" stroke="${PART_JEWELS.blackHole}" stroke-width="2.6" stroke-linecap="round"/>`,
      )
      .join('') +
    `<circle cx="20" cy="27" r="6.6" fill="${HOLE}" stroke="${PART_JEWELS.blackHole}" stroke-width="1.6"/>` +
    trail('M20 16.5A10.5 10.5 0 1 1 10 31') +
    arrow(31, 21, 35, 14, 37, 9) +
    disc(41, 6, 0, 4.6),

  turnstile: () =>
    disc(24, 9, 0, 5) +
    part('turnstile', 24, 26) +
    straight(17, 26, 4, 26, INK, 2.6) +
    `<path d="M31 26H39" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-dasharray="2.6 2.4"/>` +
    `<path d="M44 26L39.5 23.2V28.8Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>` +
    label(9, 42, '1', INK, 11) +
    label(39, 42, '2', INK, 11),

  springCup: () =>
    straight(24, 18, 24, 2, INK, 2.6) +
    `<path d="M24 38L19 40.5L29 43L19 45.5L24 47" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path d="M12 24V30Q12 38 24 38Q36 38 36 30V24" fill="${PART_JEWELS.springCup}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>` +
    disc(24, 28, 0, 5.4),

  escrowPeg: () =>
    part('escrowPeg', 12, 30) +
    straight(19, 30, 26, 30, COBALT, 2.2) +
    `<path d="M27 21H43V38Q43 43 38 43H32Q27 43 27 38Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/>` +
    [38, 33.5, 29]
      .map(
        (y) =>
          `<rect x="29.5" y="${y}" width="11" height="3.4" rx="1.4" fill="${COBALT}" stroke="${INK}" stroke-width="1"/>`,
      )
      .join('') +
    arrow(35, 19, 35, 19, 35, 11, VERMILION) +
    disc(35, 6, 1, 4.6),

  bankShot: () =>
    part('bankShot', 10, 12) +
    peg(23, 27) +
    straight(14, 17, 20, 24, INK, 2) +
    straight(27, 26, 36, 22, COBALT, 2.2) +
    rail(40) +
    disc(38, 21, 0, 5) +
    label(16, 42, '+50', COBALT, 11),

  abacusPeg: () =>
    [12, 21, 30]
      .map(
        (y, row) =>
          `<path d="M4 ${y}H28" stroke="${INK}" stroke-width="1.4"/>` +
          Array.from({ length: row + 2 }, (_, i) => disc(8 + i * 6, y, 0, 2.6)).join(''),
      )
      .join('') +
    part('abacusPeg', 37, 34) +
    straight(37, 26, 37, 19, COBALT, 2) +
    label(37, 14, '+3n', COBALT, 10),

  tallyPeg: () =>
    part('tallyPeg', 12, 32) +
    [24, 29, 34, 39]
      .map(
        (x) =>
          `<path d="M${x} 9V25" stroke="${COBALT}" stroke-width="2.4" stroke-linecap="round"/>`,
      )
      .join('') +
    `<path d="M21 22L43 12" stroke="${COBALT}" stroke-width="2.4" stroke-linecap="round"/>` +
    disc(8, 12, 0, 4.6) +
    straight(9, 17, 11, 25, COBALT, 2) +
    straight(18, 29, 25, 24, INK, 1.9),

  plumbBob: () =>
    `<path d="M14 2V26" stroke="${INK}" stroke-width="1.4"/>` +
    `<path d="M14 26L9 32L14 42L19 32Z" fill="${PART_JEWELS.plumbBob}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>` +
    straight(33, 4, 33, 21, COBALT, 2.4) +
    disc(33, 28, 0) +
    label(33, 45, '+60', COBALT, 11),

  keystone: () =>
    [
      ['mint', 10, 12],
      ['furnace', 38, 12],
      ['chainBell', 10, 36],
      ['relay', 38, 36],
    ]
      .map(([id, x, y]) => part(id as PartId, x as number, y as number, 5))
      .join('') +
    straight(15, 16, 19, 20, INK, 1.7) +
    straight(33, 16, 29, 20, INK, 1.7) +
    straight(15, 32, 19, 28, INK, 1.7) +
    straight(33, 32, 29, 28, INK, 1.7) +
    part('keystone', 24, 24, 7),

  ballast: () =>
    disc(16, 11, 0) +
    straight(16, 19, 16, 40, INK, 3) +
    `<path d="M28 22H42L45 40H25Z" fill="${PART_JEWELS.ballast}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<circle cx="35" cy="19" r="2.6" fill="none" stroke="${INK}" stroke-width="1.5"/>` +
    label(35, 36, '100', PAPER, 9),

  emberPeg: () =>
    `<path d="M24 4C30 12 32 16 28 22C27 18 25 17 24 16C23 19 19 20 20 25C16 21 17 13 24 4Z" fill="${PART_JEWELS.emberPeg}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>` +
    part('emberPeg', 24, 32) +
    straight(42, 26, 42, 11, VERMILION, 2.2) +
    [
      [8, 40, 4],
      [13, 40, 7],
      [35, 40, 10],
      [40, 40, 13],
    ]
      .map(
        ([x, base, h]) =>
          `<rect x="${x}" y="${base! + 4 - h!}" width="4" height="${h}" rx="1" fill="${VERMILION}" stroke="${INK}" stroke-width="1"/>`,
      )
      .join(''),

  climber: () =>
    peg(10, 40) +
    peg(20, 28) +
    peg(30, 16) +
    arrow(10, 40, 18, 28, 29, 16, VERMILION, 2.2) +
    part('climber', 38, 8, 5.6) +
    disc(32, 13, 1, 4.6) +
    straight(42, 40, 42, 22, VERMILION, 2.4),

  lantern: () =>
    `<path d="M24 3V8" stroke="${INK}" stroke-width="1.5"/>` +
    `<rect x="17" y="8" width="14" height="18" rx="3" fill="${PART_JEWELS.lantern}" stroke="${INK}" stroke-width="1.5"/>` +
    `<path d="M17 13H31M17 21H31" stroke="${INK}" stroke-width="1"/>` +
    [3, 10, 17, 25, 32, 39].map((x, i) => slab(x, 33, 6.4, 11, BRASS, i % 2 === 0)).join(''),

  evenPeg: () => part('evenPeg', 24, 15) + label(24, 40, '2 · 4 · 6', VERMILION, 11),

  oddPeg: () => part('oddPeg', 24, 15) + label(24, 40, '1 · 3 · 5', COBALT, 11),

  mobiusKnot: () =>
    `<path d="M8 24C8 12 22 12 24 24C26 36 40 36 40 24C40 12 26 12 24 24C22 36 8 36 8 24Z" fill="none" stroke="${PART_JEWELS.mobiusKnot}" stroke-width="3.2"/>` +
    `<path d="M8 24C8 12 22 12 24 24C26 36 40 36 40 24C40 12 26 12 24 24C22 36 8 36 8 24Z" fill="none" stroke="${INK}" stroke-width="0.9" stroke-dasharray="2 2"/>` +
    part('mobiusKnot', 24, 24, 5.2) +
    label(24, 46, '×1.25ⁿ', VERMILION, 10),

  antipode: () =>
    `<rect x="3" y="6" width="21" height="30" fill="${COBALT}" opacity="0.25"/>` +
    `<rect x="24" y="6" width="21" height="30" fill="${VERMILION}" opacity="0.25"/>` +
    `<rect x="3" y="6" width="42" height="30" rx="2" fill="none" stroke="${INK}" stroke-width="1.4"/>` +
    straight(10, 20, 27, 20, VERMILION, 2.2) +
    disc(34, 19, 0, 4.6) +
    part('antipode', 34, 30, 5.2) +
    label(14, 45, '×1.5', VERMILION, 11),

  glassPeg: () =>
    part('glassPeg', 18, 26, 8) +
    `<path d="M13 21L18 26L15 32M18 26L24 24" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>` +
    `<path d="M33 10L36 13L32 15ZM38 30L42 31L39 34ZM30 38L33 37L33 41Z" fill="${PART_JEWELS.glassPeg}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>` +
    label(37, 24, '×2', VERMILION, 13),

  duskLamp: () =>
    `<path d="M10 30A14 14 0 0 1 38 30Z" fill="${PART_JEWELS.duskLamp}" stroke="${INK}" stroke-width="1.5"/>` +
    burst(24, 30, 17, 21, INK, 5, Math.PI) +
    `<path d="M3 30H45" stroke="${INK}" stroke-width="1.6"/>` +
    label(24, 45, '×3', VERMILION, 13),

  fusePeg: () =>
    part('fusePeg', 12, 30) +
    `<path d="M18 28C24 20 28 30 34 22" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="3 1.6"/>` +
    burst(36, 19, 2, 6, PART_JEWELS.fusePeg, 6) +
    [26, 32, 38].map((x) => `<circle cx="${x}" cy="40" r="2.2" fill="${INK}"/>`).join('') +
    label(16, 14, '×2', VERMILION, 12),

  echoChamber: () =>
    part('echoChamber', 11, 24) +
    straight(18, 24, 31, 24, PART_JEWELS.echoChamber, 2.3) +
    arc(11, 24, 11, -38, 38, PART_JEWELS.echoChamber, 2) +
    arc(11, 24, 16, -32, 32, PART_JEWELS.echoChamber, 1.5) +
    part('furnace', 37, 24, 5.6) +
    label(37, 42, '×2', INK, 11),

  relay: () =>
    disc(24, 6, 0, 4.6) +
    part('relay', 24, 18) +
    straight(24, 25, 24, 35, PART_JEWELS.relay, 2.6) +
    burst(24, 41, 5.4, 8, PART_JEWELS.relay, 8) +
    peg(24, 41, 3.8) +
    peg(10, 41) +
    peg(38, 41),

  tracingPeg: () =>
    part('tracingPeg', 11, 26) +
    `<circle cx="11" cy="26" r="9.4" fill="none" stroke="${INK}" stroke-width="1.2" stroke-dasharray="2 2"/>` +
    part('chainBell', 37, 26) +
    arrow(30, 18, 24, 10, 17, 18, INK, 2) +
    rail(43, 30, 44),

  mirrorPeg: () =>
    `<path d="M24 3V45" stroke="${INK}" stroke-width="1.4" stroke-dasharray="3 2.4"/>` +
    part('mirrorPeg', 11, 26) +
    part('mint', 37, 26) +
    disc(11, 9, 1, 4.4) +
    disc(37, 9, 0, 4.4) +
    straight(30, 40, 18, 40, INK, 2),

  crucible: () =>
    part('ledgerPeg', 24, 7, 4.6) +
    straight(24, 12, 24, 20, GOLD, 2.2) +
    `<path d="M9 21H39L35 41Q34 44 31 44H17Q14 44 13 41Z" fill="${PART_JEWELS.crucible}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path d="M11 26Q24 31 37 26" fill="none" stroke="${GOLD}" stroke-width="2.2"/>` +
    label(24, 39, '+12/$', PAPER, 8),

  sugarPeg: () =>
    `<rect x="9" y="10" width="18" height="18" rx="3" fill="${PART_JEWELS.sugarPeg}" stroke="${INK}" stroke-width="1.5"/>` +
    `<path d="M13 28V33M19 28V36M24 28V31" stroke="${PART_JEWELS.sugarPeg}" stroke-width="2.4" stroke-linecap="round"/>` +
    straight(29, 14, 29, 41, COBALT, 2) +
    label(39, 18, '120', COBALT, 10) +
    label(39, 31, '105', COBALT, 9) +
    label(39, 43, '90', COBALT, 8),

  tollPeg: () =>
    part('tollPeg', 14, 24) +
    straight(20, 21, 30, 15, GOLD, 2) +
    straight(20, 27, 30, 31, GOLD, 2) +
    coin(36, 14, 5.4) +
    coin(36, 30, 5.4) +
    label(14, 44, '−20', COBALT, 11),

  twoFacedPeg: () =>
    halfDisc(17, 18, 9) +
    turnArrow(17, 18, 13, 210, 330, INK) +
    part('twoFacedPeg', 33, 32) +
    label(14, 42, '×4', INK, 10),

  wormholePair: () =>
    part('wormholePair', 8, 30, 5.6) +
    part('wormholePair', 40, 30, 5.6) +
    `<path d="M8 22Q24 0 40 22" fill="none" stroke="${PART_JEWELS.wormholePair}" stroke-width="2.4" stroke-dasharray="3 2"/>` +
    head(40, 23, 0.4, 1, PART_JEWELS.wormholePair) +
    `<path d="M24 4V44" stroke="${INK}" stroke-width="1" stroke-dasharray="2 3"/>` +
    disc(8, 43, 0, 4) +
    disc(40, 43, 0, 4),

  aegisPeg: () =>
    `<path d="M24 4L42 10Q42 34 24 44Q6 34 6 10Z" fill="#bce4d5" stroke="${INK}" stroke-width="2.6"/>` +
    part('aegisPeg', 24, 19, 8) +
    straight(18, 30, 22, 34, INK, 2.5) +
    straight(22, 34, 31, 26, INK, 2.5),
  fastPassPeg: () =>
    `<path d="M4 10H44V19a5 5 0 0 0 0 10V38H4V29a5 5 0 0 0 0-10Z" fill="#ffd395" stroke="${INK}" stroke-width="2.5"/>` +
    part('fastPassPeg', 15, 24, 6) +
    `<path d="M24 17l6 7-6 7M31 17l6 7-6 7" fill="none" stroke="${INK}" stroke-width="3"/>`,
  skeletonKeyPeg: () =>
    straight(16, 16, 41, 41, INK, 6) +
    straight(29, 29, 21, 37, INK, 4) +
    straight(37, 37, 31, 43, INK, 4) +
    part('skeletonKeyPeg', 15, 15, 10),
  gyroscopePeg: () =>
    straight(18, 3, 30, 45, INK, 3) +
    `<ellipse cx="24" cy="24" rx="21" ry="10" transform="rotate(-17 24 24)" fill="none" stroke="${COBALT}" stroke-width="3"/>` +
    part('gyroscopePeg', 24, 24, 7),
  turnabout: () =>
    turnArrow(24, 24, 18, 205, 355, COBALT) +
    turnArrow(24, 24, 18, 25, 175, VERMILION) +
    label(14, 30, '−', VERMILION, 17) +
    label(33, 30, '+', COBALT, 19),
  quotientPeg: () =>
    part('quotientPeg', 12, 24) +
    peg(36, 24, 6.4, '#a4613f') +
    `<path d="M20 24H28" stroke="${INK}" stroke-width="1.4" stroke-dasharray="2 2"/>` +
    label(36, 11, '−', VERMILION, 13) +
    straight(36, 31, 36, 37, INK, 1.8) +
    label(36, 47, '+', MONEY, 13),

  jackpotPeg: () =>
    part('jackpotPeg', 24, 13) +
    straight(24, 23, 24, 31, COBALT, 2) +
    label(24, 44, '+10', COBALT, 12),
  shadowPeg: () =>
    disc(12, 12, HOLE, 6) +
    `<circle cx="12" cy="12" r="6" fill="none" stroke="#8b262f" stroke-width="1.6"/>` +
    straight(16, 17, 22, 23, VERMILION, 2.2) +
    part('shadowPeg', 26, 29) +
    label(38, 18, '×2', VERMILION, 13),

  monolith: () =>
    `<rect x="17" y="13" width="14" height="28" rx="2" fill="#4e5285" stroke="${INK}" stroke-width="1.4"/>` +
    `<path d="M17 22H31M17 31H31" stroke="${GOLD}" stroke-width="1.2" opacity="0.85"/>` +
    `<polygon points="24,4 28,9 24,14 20,9" fill="${GOLD}" stroke="${INK}" stroke-width="1"/>` +
    label(39, 13, '×+', GOLD, 11),

  ouroboros: () =>
    `<path d="M12 24C12 16 20 16 24 24C28 32 36 32 36 24C36 16 28 16 24 24C20 32 12 32 12 24Z" fill="none" stroke="#3e9e8c" stroke-width="3.2" stroke-linecap="round"/>` +
    `<path d="M12 24C12 16 20 16 24 24" fill="none" stroke="${COBALT}" stroke-width="1.4"/>` +
    `<path d="M24 24C28 32 36 32 36 24" fill="none" stroke="${VERMILION}" stroke-width="1.4"/>` +
    part('ouroboros', 24, 24) +
    label(24, 11, '×+', GOLD, 11),

  bellows: () =>
    disc(12, 14, 0, 5.5) +
    disc(36, 14, 1, 5.5) +
    straight(17, 15, 22, 17, GOLD, 1.8) +
    straight(31, 15, 26, 17, GOLD, 1.8) +
    part('bellows', 24, 32) +
    label(24, 9, '✦', GOLD, 11),

  debtCollector: () =>
    disc(12, 13, HOLE, 5.8) +
    `<circle cx="12" cy="13" r="5.8" fill="none" stroke="#8b262f" stroke-width="1.5"/>` +
    straight(17, 17, 23, 23, '#9e3e58', 2) +
    part('debtCollector', 28, 29) +
    label(38, 15, '+×', VERMILION, 11),

  inheritancePeg: () =>
    part('inheritancePeg', 24, 10) +
    straight(24, 17, 10, 35, INK, 2) +
    straight(24, 17, 38, 35, INK, 2) +
    peg(10, 35, 6, COBALT) +
    peg(38, 35, 6, VERMILION) +
    label(24, 41, '½', GOLD, 12),
  equalizerPeg: () =>
    straight(6, 23, 42, 23, INK, 2) +
    peg(8, 23, 6, COBALT) +
    peg(40, 23, 6, VERMILION) +
    part('equalizerPeg', 24, 23) +
    label(24, 39, '=', INK, 14),
  vampirePeg: () =>
    peg(12, 29, 9, COBALT) +
    straight(16, 24, 36, 10, VERMILION, 2) +
    head(36, 10, 1, -1, VERMILION) +
    part('vampirePeg', 34, 15) +
    label(32, 38, '⅕', INK, 12),
  conductorPeg: () =>
    compass(24, 24, 17, GOLD) +
    peg(7, 24, 5, VERMILION) +
    peg(41, 24, 5, COBALT) +
    part('conductorPeg', 24, 24) +
    label(24, 9, '+', INK, 12),
  badPressPeg: () =>
    part('badPressPeg', 24, 14) +
    straight(7, 22, 41, 22, INK, 3) +
    label(24, 39, '×2', VERMILION, 15),
  rubberBandPeg: () => ART.rubberBand(),
  stencilPeg: () => ART.stencil(),
  supernovaPeg: () => ART.supernova(),
  wetPaintPeg: () => ART.wetPaint(),
  vanishingPointPeg: () => ART.vanishingPoint(),
  compoundPeg: () =>
    compass(24, 24, 18, INK) +
    compass(24, 24, 12, GOLD) +
    part('compoundPeg', 24, 24) +
    label(24, 42, '×1', VERMILION, 11),
  trapdoor: () =>
    straight(5, 26, 19, 40, INK, 3) +
    straight(29, 40, 43, 26, INK, 3) +
    disc(24, 19, COBALT, 8) +
    head(24, 6, 0, -1, VERMILION),
  carousel: () =>
    compass(24, 24, 16, INK) +
    head(40, 24, 0, 1, VERMILION) +
    head(8, 24, 0, -1, COBALT) +
    coin(24, 24, 7),
  windingNumber: () =>
    compass(24, 24, 18, INK) +
    compass(24, 24, 12, COBALT) +
    head(24, 6, 1, 0, VERMILION) +
    label(24, 28, '±', INK, 13),
  glassCannon: () =>
    straight(10, 33, 34, 9, COBALT, 8) +
    disc(14, 34, VERMILION, 8) +
    peg(39, 5, 4, GOLD) +
    straight(18, 25, 29, 26, INK, 1.5),
  calledShot: () =>
    compass(24, 24, 18, INK) +
    compass(24, 24, 12, VERMILION) +
    disc(24, 24, COBALT) +
    straight(24, 24, 43, 5, INK, 2) +
    head(43, 5, 1, -1, GOLD),
  tradingPlaces: () =>
    disc(10, 24, COBALT, 7) +
    disc(38, 24, VERMILION, 7) +
    straight(9, 10, 38, 10, INK, 2) +
    head(38, 10, 1, 0, GOLD) +
    straight(38, 38, 10, 38, INK, 2) +
    head(10, 38, -1, 0, GOLD),
  quantumEntanglement: () =>
    compass(16, 24, 13, COBALT) +
    compass(32, 24, 13, VERMILION) +
    disc(16, 24, COBALT) +
    disc(32, 24, VERMILION),
  hotPotato: () =>
    straight(6, 30, 42, 30, INK, 2) +
    head(42, 30, 1, 0, COBALT) +
    disc(23, 18, VERMILION, 11) +
    coin(23, 18),
  binaryStar: () =>
    compass(24, 24, 19, INK) +
    straight(10, 11, 38, 37, GOLD, 2) +
    disc(12, 12, COBALT, 8) +
    disc(36, 36, VERMILION, 8),
  supernova: () =>
    Array.from(
      { length: 8 },
      (_, i) =>
        `<path transform="rotate(${i * 45} 24 24)" d="M24 3L27 17H21Z" fill="${i % 2 ? GOLD : VERMILION}"/>`,
    ).join('') + disc(24, 24, COBALT, 9),
  wetPaint: () =>
    `<path d="M16 4Q-6 38 16 38Q38 38 16 4Z" fill="${COBALT}" stroke="${INK}"/>` +
    disc(34, 30, VERMILION, 10),
  afterimage: () =>
    straight(6, 6, 42, 42, INK, 1) +
    peg(9, 9, 4, GOLD) +
    peg(19, 19, 6, VERMILION) +
    disc(33, 33, COBALT, 10),
  bookmark: () =>
    `<path d="M12 5H36V43L24 32L12 43Z" fill="${VERMILION}" stroke="${INK}" stroke-width="2"/>` +
    disc(24, 17, GOLD, 7),
  stencil: () =>
    frames([COBALT, GOLD, VERMILION]) + compass(24, 24, 19, INK) + peg(24, 24, 4, PAPER),
  badPress: () =>
    `<path d="M10 5H38V43L30 37L24 43L18 37L10 43Z" fill="${GOLD}" stroke="${INK}"/>` +
    label(24, 28, '½', INK, 18),
  pawnShop: () => coin(24, 32, 11) + straight(8, 36, 40, 36, INK, 3) + disc(24, 12, COBALT, 8),
  allIn: () =>
    coin(11, 28, 7) + coin(24, 20, 9) + coin(37, 12, 7) + straight(14, 42, 44, 29, VERMILION, 3),
  layaway: () =>
    compass(24, 24, 18, INK) +
    straight(24, 24, 24, 11, COBALT, 3) +
    straight(24, 24, 33, 24, VERMILION, 3) +
    coin(12, 37, 7),
  forbiddenFruit: () =>
    disc(16, 27, VERMILION, 12) +
    disc(32, 27, VERMILION, 12) +
    straight(24, 20, 30, 5, INK, 2) +
    peg(32, 7, 4, GOLD),
  safetyPin: () =>
    `<path d="M32 9L10 30Q5 45 18 39L40 17Z" stroke="${INK}" fill="none" stroke-width="3"/>` +
    coin(35, 13, 7) +
    disc(13, 35, COBALT, 5),
  rubberBand: () =>
    straight(6, 12, 22, 33, VERMILION, 3) +
    straight(22, 33, 42, 12, VERMILION, 3) +
    peg(6, 12, 4, COBALT) +
    peg(42, 12, 4, COBALT) +
    disc(22, 24, GOLD),
  vanishingPoint: () =>
    straight(4, 42, 24, 6, INK, 2) +
    straight(44, 42, 24, 6, INK, 2) +
    peg(24, 6, 4, VERMILION) +
    compass(24, 32, 9, COBALT),
  mobiusScissors: () =>
    straight(13, 36, 38, 6, INK, 3) +
    straight(35, 36, 10, 6, INK, 3) +
    disc(12, 36, COBALT, 8) +
    disc(36, 36, VERMILION, 8) +
    peg(24, 22, 4, GOLD),
  antipodalTwins: () =>
    straight(7, 10, 41, 38, INK, 2) +
    disc(10, 12, VERMILION, 8) +
    compass(38, 36, 8, COBALT) +
    halfDisc(24, 24, 5),
  kleinBottle: () =>
    `<path d="M13 40C3 14 43 12 33 30S13 31 19 20L26 4" stroke="${COBALT}" stroke-width="6" fill="none"/>` +
    disc(14, 39, VERMILION) +
    coin(26, 7),
  kickStart: () =>
    straight(7, 15, 24, 15, GOLD, 2.5) +
    straight(4, 24, 17, 24, VERMILION, 3.5) +
    straight(7, 33, 24, 33, GOLD, 2.5) +
    peg(31, 24, 11, COBALT) +
    `<path d="m27 17 8 7-8 7" stroke="${PAPER}" stroke-width="3" fill="none"/>`,
  moonDust: () =>
    compass(24, 24, 19, INK) +
    `<path d="M28 8a16 16 0 1 0 10 24A17 17 0 0 1 28 8" fill="${COBALT}"/>` +
    peg(31, 17, 5, GOLD) +
    peg(24, 23, 2, VERMILION),
  ironHeart: () =>
    `<path d="M7 20 17 9h14l10 11-17 22z" fill="${VERMILION}" stroke="${INK}" stroke-width="1.6"/>` +
    `<path d="m7 20 17 8 17-8M24 42V28" fill="none" stroke="${INK}" stroke-width="1.6"/>` +
    peg(24, 18, 5, GOLD),
  springRim: () =>
    `<path d="M5 11 19 37 39 8M29 12l10-4-1 11" fill="none" stroke="${COBALT}" stroke-width="2.4"/>` +
    straight(9, 41, 30, 41, INK, 2) +
    peg(19, 30, 6, GOLD) +
    peg(32, 18, 5, VERMILION),
  velvetRim: () =>
    `<path d="M5 16q1 23 19 23t19-23" stroke="${VERMILION}" stroke-width="5" fill="none"/>` +
    `<path d="M24 4v12" stroke="${INK}" stroke-width="2" stroke-dasharray="3 2"/>` +
    peg(24, 25, 9, COBALT) +
    straight(13, 44, 35, 44, GOLD, 2),
  sidecar: () =>
    straight(15, 7, 15, 41, INK, 1.5) +
    straight(36, 7, 36, 41, INK, 1.5) +
    straight(15, 24, 36, 24, GOLD, 5) +
    peg(15, 24, 11, COBALT) +
    peg(36, 24, 7, GOLD) +
    peg(36, 24, 3, COBALT),
  railJet: () =>
    straight(7, 6, 7, 42, INK, 2) +
    straight(41, 6, 41, 42, INK, 2) +
    `<path d="M7 25h27m-9-9 9 9-9 9" fill="none" stroke="${VERMILION}" stroke-width="3"/>` +
    peg(15, 25, 7, COBALT) +
    peg(15, 25, 2, PAPER),
  redshift: () =>
    compass(24, 24, 18, INK) +
    `<path d="M11 21 24 7 37 21M24 10v21" fill="none" stroke="${VERMILION}" stroke-width="4"/>` +
    peg(24, 32, 8, VERMILION) +
    straight(20, 30, 28, 30, PAPER, 2) +
    straight(20, 34, 28, 34, PAPER, 2),
  skippingStone: () =>
    `<path d="M3 12 10 35Q19 -9 25 35Q34 3 40 35" fill="none" stroke="${COBALT}" stroke-width="2.4"/>` +
    peg(10, 37, 4, GOLD) +
    peg(25, 37, 4, GOLD) +
    peg(40, 37, 4, GOLD) +
    peg(18, 13, 6, VERMILION),
  wishbone: () =>
    `<path d="M24 4V22L10 38M24 22 38 38" fill="none" stroke="${INK}" stroke-width="2.6"/>` +
    peg(24, 22, 5, GOLD) +
    peg(10, 38, 7, COBALT) +
    peg(38, 38, 7, VERMILION),
  kingmaker: () =>
    `<path d="M7 12 L16 21 L24 6 L32 21 L41 12 L37 32 H11 Z" fill="${GOLD}" stroke="${INK}" stroke-width="1.6"/>` +
    peg(24, 24, 5, VERMILION) +
    label(24, 41, '×2', INK, 12),
  pendulumWeight: () =>
    `<line x1="24" y1="4" x2="24" y2="15" stroke="${INK}" stroke-width="1.6"/>` +
    part('pendulumWeight', 24, 17) +
    straight(21, 24, 13, 35, GOLD, 1.6) +
    straight(27, 24, 35, 35, GOLD, 1.6) +
    peg(12, 38, 4.5, GOLD) +
    peg(36, 38, 4.5, GOLD) +
    label(24, 44, '+4', COBALT, 11),

  // Relics: Oliver Byrne Elements of Euclid geometric proof diagrams.
  // Book I Prop. 15 — Vertical Angles: opposing blue & red triangles meeting at the half-twist vertex.
  twistedRibbon: () =>
    compass(24, 24, 19, GOLD) +
    `<polygon points="6,13 24,24 6,35" fill="${COBALT}" stroke="${INK}" stroke-width="1.15" stroke-linejoin="round"/>` +
    `<polygon points="42,13 24,24 42,35" fill="${VERMILION}" stroke="${INK}" stroke-width="1.15" stroke-linejoin="round"/>` +
    sector(24, 24, 8.5, -148, -32, GOLD) +
    sector(24, 24, 8.5, 32, 148, INK) +
    `<circle cx="24" cy="24" r="2.2" fill="${PAPER}" stroke="${INK}" stroke-width="1"/>`,

  // Twin parallel chords descending from a golden hopper trapezoid into twin blue circles.
  twinHopper: () =>
    `<polygon points="7,6 41,6 32,16 16,16" fill="${GOLD}" stroke="${INK}" stroke-width="1.15" stroke-linejoin="round"/>` +
    `<line x1="16" y1="16" x2="16" y2="42" stroke="${COBALT}" stroke-width="1.4" stroke-dasharray="2.4 2"/>` +
    `<line x1="32" y1="16" x2="32" y2="42" stroke="${COBALT}" stroke-width="1.4" stroke-dasharray="2.4 2"/>` +
    `<circle cx="16" cy="29" r="7.5" fill="${COBALT}" stroke="${INK}" stroke-width="1.15"/>` +
    sector(16, 29, 7.5, -90, 0, GOLD) +
    `<circle cx="32" cy="29" r="7.5" fill="${COBALT}" stroke="${INK}" stroke-width="1.15"/>` +
    sector(32, 29, 7.5, 90, 180, VERMILION),

  rowLedger: () =>
    `<path d="M7 12h34M7 24h34M7 36h34" stroke="${INK}" stroke-width="1.2"/>` +
    `<path d="M7 24h34" stroke="${COBALT}" stroke-width="4" stroke-linecap="round"/>` +
    `<circle cx="13" cy="24" r="3" fill="${GOLD}"/><circle cx="24" cy="24" r="3" fill="${GOLD}"/><circle cx="35" cy="24" r="3" fill="${GOLD}"/>`,
  // A thick coin seen edge-on beside a thin one: the wider PLONK.
  heavyCoin: () =>
    `<ellipse cx="17" cy="30" rx="7" ry="2.6" fill="${COBALT}" stroke="${INK}" stroke-width="1"/>` +
    `<rect x="10" y="27" width="14" height="3" fill="${COBALT}"/>` +
    `<ellipse cx="17" cy="27" rx="7" ry="2.6" fill="#7fb3dd" stroke="${INK}" stroke-width="1"/>` +
    `<ellipse cx="31" cy="34" rx="12" ry="4.2" fill="${GOLD}" stroke="${INK}" stroke-width="1.2"/>` +
    `<rect x="19" y="24" width="24" height="10" fill="${GOLD}"/>` +
    `<path d="M19 24v10M43 24v10" stroke="${INK}" stroke-width="1.2"/>` +
    `<ellipse cx="31" cy="24" rx="12" ry="4.2" fill="#f4d77a" stroke="${INK}" stroke-width="1.2"/>` +
    `<path d="M22 29h18" stroke="${INK}" stroke-width="0.8" stroke-dasharray="1.6 1.4"/>` +
    `<path d="M8 12h32" stroke="${INK}" stroke-width="1.1"/>` +
    `<path d="M8 9v6M40 9v6" stroke="${INK}" stroke-width="1.1"/>`,
  // A horseshoe magnet bending a falling PLONK's path toward a peg.
  lodestone: () =>
    `<path d="M14 8v14a10 10 0 0 0 20 0V8" fill="none" stroke="${VERMILION}" stroke-width="6"/>` +
    `<path d="M14 8v4M34 8v4" stroke="${PAPER}" stroke-width="6"/>` +
    `<path d="M14 8v4M34 8v4" stroke="${INK}" stroke-width="0.9" fill="none"/>` +
    `<path d="M14 8v14a10 10 0 0 0 20 0V8" fill="none" stroke="${INK}" stroke-width="0.9"/>` +
    `<circle cx="24" cy="36" r="4" fill="${GOLD}" stroke="${INK}" stroke-width="1.1"/>` +
    `<path d="M41 12C41 26 34 34 28.5 36" fill="none" stroke="${COBALT}" stroke-width="1.6" stroke-dasharray="2.4 1.8"/>` +
    `<circle cx="41" cy="11" r="3.4" fill="${COBALT}" stroke="${INK}" stroke-width="1"/>`,
  // A loop that crosses the twist twice and comes home on the face it left on.
  returnTrip: () =>
    `<path d="M10 24c0-9 7-14 14-14s14 5 14 14-7 14-14 14" fill="none" stroke="${COBALT}" stroke-width="2.4"/>` +
    `<path d="M24 38c-7 0-14-5-14-14" fill="none" stroke="${VERMILION}" stroke-width="2.4"/>` +
    `<path d="M6 24h8M34 24h8" stroke="${INK}" stroke-width="1.2"/>` +
    `<circle cx="10" cy="24" r="2.2" fill="${GOLD}" stroke="${INK}" stroke-width="0.9"/>` +
    `<circle cx="38" cy="24" r="2.2" fill="${GOLD}" stroke="${INK}" stroke-width="0.9"/>` +
    head(24, 10, 1, 0, COBALT) +
    `<circle cx="24" cy="24" r="4.4" fill="${COBALT}" stroke="${INK}" stroke-width="1"/>`,
  // A wooden tally stick with notches carved in fives and a crack at its end.
  tallyStick: () =>
    `<rect x="6" y="19" width="36" height="10" rx="2" fill="#c89a5a" stroke="${INK}" stroke-width="1.2"/>` +
    `<path d="M11 19v10M15 19v10M19 19v10M23 19v10M10 28l14-8" stroke="${INK}" stroke-width="1.3"/>` +
    `<path d="M29 19v10M33 19v10" stroke="${INK}" stroke-width="1.3"/>` +
    `<path d="M39 19l-2 4 2 2-2 4" fill="none" stroke="${VERMILION}" stroke-width="1.3"/>` +
    `<path d="M10 37h28" stroke="${GOLD}" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M10 11h28" stroke="${COBALT}" stroke-width="1.2" stroke-dasharray="3 2"/>`,
  columnLedger: () =>
    `<path d="M12 7v34M24 7v34M36 7v34" stroke="${INK}" stroke-width="1.2"/>` +
    `<path d="M24 7v34" stroke="${VERMILION}" stroke-width="4" stroke-linecap="round"/>` +
    `<circle cx="24" cy="13" r="3" fill="${GOLD}"/><circle cx="24" cy="24" r="3" fill="${GOLD}"/><circle cx="24" cy="35" r="3" fill="${GOLD}"/>`,
  // Book IV Prop. 15 - Inscribed Hexagon: 5 geometric vertices building to the 6th vermilion resonance sector.
  brassResonance: () =>
    compass(24, 24, 18.5, INK) +
    `<polygon points="24,5.5 40,14.8 40,33.2 24,42.5 8,33.2 8,14.8" fill="none" stroke="${COBALT}" stroke-width="1.15"/>` +
    `<polygon points="24,24 40,33.2 24,42.5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.05"/>` +
    `<polygon points="24,24 8,14.8 24,5.5" fill="${GOLD}" stroke="${INK}" stroke-width="1.05"/>` +
    `<polygon points="24,24 8,33.2 8,14.8" fill="${COBALT}" stroke="${INK}" stroke-width="1.05"/>` +
    [
      [24, 5.5, GOLD],
      [40, 14.8, COBALT],
      [40, 33.2, VERMILION],
      [24, 42.5, VERMILION],
      [8, 33.2, COBALT],
      [8, 14.8, INK],
    ]
      .map(
        ([x, y, c]) =>
          `<circle cx="${x}" cy="${y}" r="2.6" fill="${c}" stroke="${INK}" stroke-width="1"/>`,
      )
      .join(''),

  // Byrne's signature quadrant square (Book II Prop. 4): 4 pure geometric facets in red, blue, yellow, black.
  polarityPolish: () =>
    `<rect x="7" y="7" width="17" height="17" fill="${GOLD}" stroke="${INK}" stroke-width="1.15"/>` +
    `<rect x="24" y="7" width="17" height="17" fill="${INK}" stroke="${INK}" stroke-width="1.15"/>` +
    `<rect x="7" y="24" width="17" height="17" fill="${VERMILION}" stroke="${INK}" stroke-width="1.15"/>` +
    `<rect x="24" y="24" width="17" height="17" fill="${COBALT}" stroke="${INK}" stroke-width="1.15"/>` +
    `<line x1="7" y1="41" x2="41" y2="7" stroke="${INK}" stroke-width="1.2"/>` +
    compass(24, 24, 17, PAPER),

  // Rising vermilion vector to top red chord with golden magnitude square.
  pocketMagnet: () =>
    compass(22, 25, 17, INK) +
    `<rect x="6" y="6" width="32" height="5.5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.15"/>` +
    sector(22, 11.5, 9, 0, 180, VERMILION) +
    `<line x1="22" y1="42" x2="22" y2="11.5" stroke="${INK}" stroke-width="1.35"/>` +
    `<circle cx="22" cy="31" r="4.8" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1"/>` +
    `<rect x="33" y="22" width="10" height="10" fill="${GOLD}" stroke="${INK}" stroke-width="1.15"/>`,

  // Book V Proportional Magnitudes: 4 black bars + 1 golden square & red circle bonus.
  extraToken: () =>
    [5, 12.5, 20, 27.5]
      .map(
        (x) =>
          `<rect x="${x}" y="18" width="5" height="22" fill="${INK}" stroke="${INK}" stroke-width="0.9"/>`,
      )
      .join('') +
    `<rect x="35" y="18" width="8" height="22" fill="${GOLD}" stroke="${INK}" stroke-width="1.15"/>` +
    `<circle cx="39" cy="10" r="4.4" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1"/>` +
    `<line x1="5" y1="43" x2="43" y2="43" stroke="${COBALT}" stroke-width="1.6"/>`,

  // Euclidean compass arc & right-angle golden sector measuring a calm horizontal chord.
  steadyHand: () =>
    compass(24, 34, 19, COBALT, '2.5 2') +
    `<line x1="5" y1="34" x2="43" y2="34" stroke="${INK}" stroke-width="1.4"/>` +
    sector(24, 34, 14, -150, -90, COBALT) +
    sector(24, 34, 14, -90, -35, GOLD) +
    `<line x1="24" y1="34" x2="24" y2="12" stroke="${VERMILION}" stroke-width="1.4"/>` +
    `<circle cx="24" cy="34" r="3" fill="${INK}"/>`,

  // Symmetrical golden expansion sector straddling a bisected circle.
  gildedNotch: () =>
    compass(24, 24, 18, INK) +
    sector(24, 24, 18, -135, -45, GOLD) +
    sector(24, 24, 18, 45, 135, GOLD) +
    `<rect x="16" y="18" width="16" height="12" fill="${VERMILION}" stroke="${INK}" stroke-width="1.15"/>` +
    `<line x1="6" y1="24" x2="42" y2="24" stroke="${INK}" stroke-width="1.2"/>` +
    `<circle cx="24" cy="24" r="3.2" fill="${PAPER}" stroke="${INK}" stroke-width="1.1"/>`,

  // Vertical chord bisecting dark shadow-red semicircle into purified cerulean semicircle.
  groundingStrap: () =>
    `<path d="M24 6 A18 18 0 0 0 24 42 Z" fill="${INK}" stroke="${INK}" stroke-width="1.15"/>` +
    `<path d="M24 6 A18 18 0 0 1 24 42 Z" fill="${COBALT}" stroke="${INK}" stroke-width="1.15"/>` +
    sector(24, 24, 10, 90, 270, VERMILION) +
    sector(24, 24, 10, -90, 90, GOLD) +
    `<line x1="24" y1="3" x2="24" y2="45" stroke="${PAPER}" stroke-width="1.6"/>`,

  // Axial symmetry proof: dashed left triangle mirrored into solid blue/gold right triangle across vertical axis.
  lookingGlass: () =>
    `<line x1="24" y1="4" x2="24" y2="44" stroke="${INK}" stroke-width="1.3" stroke-dasharray="2.6 2"/>` +
    `<polygon points="7,36 21,12 21,36" fill="none" stroke="${COBALT}" stroke-width="1.3" stroke-dasharray="2.2 1.8"/>` +
    `<polygon points="41,36 27,12 27,36" fill="${COBALT}" stroke="${INK}" stroke-width="1.15" stroke-linejoin="round"/>` +
    sector(27, 36, 7, -90, 0, GOLD) +
    arc(24, 12, 11, 200, 340, VERMILION, 1.5),

  // Byrne Book V Four-Magnitude Theorem: 4 colored corner sectors framing a golden center square.
  fullHouse: () =>
    `<rect x="6" y="6" width="36" height="36" fill="none" stroke="${INK}" stroke-width="1.2"/>` +
    sector(6, 6, 12, 0, 90, VERMILION) +
    sector(42, 6, 12, 90, 180, COBALT) +
    sector(42, 42, 12, 180, 270, GOLD) +
    sector(6, 42, 12, 270, 360, INK) +
    `<rect x="17" y="17" width="14" height="14" fill="${GOLD}" stroke="${INK}" stroke-width="1.2"/>` +
    compass(24, 24, 18, INK, '2 2'),

  // Book I Prop. 29 — Parallel Chords & Transversal with alternate interior Red & Blue angle sectors.
  bookends: () =>
    compass(24, 24, 19, INK) +
    `<line x1="6" y1="13" x2="42" y2="13" stroke="${VERMILION}" stroke-width="2.2"/>` +
    `<line x1="6" y1="35" x2="42" y2="35" stroke="${COBALT}" stroke-width="2.2"/>` +
    `<line x1="11" y1="42" x2="37" y2="6" stroke="${INK}" stroke-width="1.35"/>` +
    sector(32, 13, 8.5, 126, 180, VERMILION) +
    sector(16, 35, 8.5, -54, 0, COBALT) +
    `<circle cx="24" cy="24" r="2.6" fill="${GOLD}" stroke="${INK}" stroke-width="1"/>`,

  // Red-Start: Vermilion disc launching upward from bottom baseline chord toward zenith arc.
  antipodeLauncher: () =>
    compass(24, 24, 19, INK, '2 2') +
    `<line x1="8" y1="39" x2="40" y2="39" stroke="${INK}" stroke-width="1.8"/>` +
    arc(24, 24, 15, -145, -35, COBALT, 1.8) +
    `<line x1="24" y1="33" x2="24" y2="11" stroke="${VERMILION}" stroke-width="2.2"/>` +
    head(24, 10, 0, -1, VERMILION) +
    `<circle cx="24" cy="35" r="5.5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.15"/>`,

  // Alternating blue-down / red-up launch vectors linked by a golden pendulum arc.
  pendulumDrop: () =>
    `<line x1="24" y1="5" x2="24" y2="43" stroke="${INK}" stroke-width="1" stroke-dasharray="2 2"/>` +
    arc(24, 24, 16, 20, 160, GOLD, 1.8) +
    `<line x1="14" y1="10" x2="14" y2="31" stroke="${COBALT}" stroke-width="2"/>` +
    head(14, 32, 0, 1, COBALT) +
    `<circle cx="14" cy="11" r="4.5" fill="${COBALT}" stroke="${INK}" stroke-width="1.1"/>` +
    `<line x1="34" y1="38" x2="34" y2="17" stroke="${VERMILION}" stroke-width="2"/>` +
    head(34, 16, 0, -1, VERMILION) +
    `<circle cx="34" cy="37" r="4.5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1"/>`,

  // Mirrored Blue & Red discs launching simultaneously from opposite corners across a gold chord.
  solarInversion: () =>
    compass(24, 24, 19, GOLD) +
    `<line x1="9" y1="39" x2="39" y2="9" stroke="${INK}" stroke-width="1.15" stroke-dasharray="2.4 2"/>` +
    `<line x1="13" y1="12" x2="13" y2="29" stroke="${COBALT}" stroke-width="2"/>` +
    head(13, 30, 0, 1, COBALT) +
    `<circle cx="13" cy="12" r="5" fill="${COBALT}" stroke="${INK}" stroke-width="1.1"/>` +
    `<line x1="35" y1="36" x2="35" y2="19" stroke="${VERMILION}" stroke-width="2"/>` +
    head(35, 18, 0, -1, VERMILION) +
    `<circle cx="35" cy="36" r="5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1"/>`,

  // Diagonal Euclid chord linking lower-left and upper-right portal rings with parallel vectors.
  euclidsChord: () =>
    `<line x1="12" y1="36" x2="36" y2="12" stroke="${GOLD}" stroke-width="2.2" stroke-dasharray="3 2"/>` +
    `<circle cx="12" cy="36" r="6.5" fill="none" stroke="${VERMILION}" stroke-width="2"/>` +
    `<circle cx="12" cy="36" r="2.8" fill="${VERMILION}"/>` +
    `<circle cx="36" cy="12" r="6.5" fill="none" stroke="${COBALT}" stroke-width="2"/>` +
    `<circle cx="36" cy="12" r="2.8" fill="${COBALT}"/>` +
    `<line x1="4" y1="28" x2="10" y2="34" stroke="${INK}" stroke-width="1.6"/>` +
    `<line x1="38" y1="14" x2="44" y2="20" stroke="${INK}" stroke-width="1.6"/>` +
    head(44, 20, 1, 1, INK),

  // Four-vertex Klein figure-8 linking 1st and 4th struck pegs with a golden warp chord.
  kleinLoop: () =>
    `<path d="M12 14 C24 4, 24 44, 36 34 C44 27, 44 21, 36 14 C24 4, 24 44, 12 34 C4 27, 4 21, 12 14 Z" fill="none" stroke="${INK}" stroke-width="1.2"/>` +
    `<line x1="12" y1="14" x2="36" y2="34" stroke="${GOLD}" stroke-width="2.2"/>` +
    `<circle cx="12" cy="14" r="4.5" fill="${COBALT}" stroke="${INK}" stroke-width="1.1"/>` +
    `<circle cx="36" cy="14" r="3.2" fill="${PAPER}" stroke="${INK}" stroke-width="1.1"/>` +
    `<circle cx="12" cy="34" r="3.2" fill="${PAPER}" stroke="${INK}" stroke-width="1.1"/>` +
    `<circle cx="36" cy="34" r="4.5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1"/>`,

  // Rail seam aperture shifting trajectory 2 rows against gravity at the same angle.
  apertureShift: () =>
    `<line x1="24" y1="5" x2="24" y2="43" stroke="${INK}" stroke-width="1.8"/>` +
    `<line x1="6" y1="36" x2="22" y2="28" stroke="${COBALT}" stroke-width="2"/>` +
    `<line x1="24" y1="28" x2="24" y2="14" stroke="${GOLD}" stroke-width="2.4" stroke-dasharray="2.4 1.6"/>` +
    `<line x1="26" y1="14" x2="42" y2="22" stroke="${VERMILION}" stroke-width="2"/>` +
    head(43, 22, 2, 1, VERMILION) +
    `<circle cx="24" cy="28" r="3" fill="${COBALT}" stroke="${INK}" stroke-width="1"/>` +
    `<circle cx="24" cy="14" r="3" fill="${VERMILION}" stroke="${INK}" stroke-width="1"/>`,

  // Golden crit diamond splitting into two fanned Cobalt/Gold discs.
  goldNotchMitosis: () =>
    `<polygon points="24,5 30,13 24,21 18,13" fill="${GOLD}" stroke="${INK}" stroke-width="1.2"/>` +
    `<line x1="21" y1="20" x2="12" y2="36" stroke="${COBALT}" stroke-width="1.9"/>` +
    `<line x1="27" y1="20" x2="36" y2="36" stroke="${VERMILION}" stroke-width="1.9"/>` +
    `<circle cx="12" cy="37" r="5" fill="${COBALT}" stroke="${INK}" stroke-width="1.1"/>` +
    `<circle cx="36" cy="37" r="5" fill="${GOLD}" stroke="${INK}" stroke-width="1.1"/>`,

  // Equilateral Euclid prism refracting one beam into three cascaded colored discs.
  prismCascade: () =>
    `<polygon points="24,8 37,30 11,30" fill="${GOLD}" fill-opacity="0.28" stroke="${INK}" stroke-width="1.35" stroke-linejoin="round"/>` +
    `<line x1="24" y1="2" x2="24" y2="16" stroke="${INK}" stroke-width="1.6"/>` +
    `<circle cx="11" cy="39" r="4.5" fill="${COBALT}" stroke="${INK}" stroke-width="1.1"/>` +
    `<circle cx="24" cy="40" r="4.5" fill="${GOLD}" stroke="${INK}" stroke-width="1.1"/>` +
    `<circle cx="37" cy="39" r="4.5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1"/>`,

  // Bin trapezoid catching a Blue disc and rebounding a Vermilion copy upward.
  binEcho: () =>
    `<polygon points="10,41 14,31 34,31 38,41" fill="${GOLD}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<line x1="18" y1="9" x2="18" y2="29" stroke="${COBALT}" stroke-width="1.9"/>` +
    head(18, 30, 0, 1, COBALT) +
    `<line x1="30" y1="31" x2="30" y2="11" stroke="${VERMILION}" stroke-width="2"/>` +
    head(30, 10, 0, -1, VERMILION) +
    `<circle cx="30" cy="10" r="3.6" fill="${VERMILION}" stroke="${INK}" stroke-width="1"/>`,

  // Solid launch disc paired with a dashed-outline phantom twin on a parallel track.
  ghostReel: () =>
    `<line x1="16" y1="8" x2="16" y2="40" stroke="${COBALT}" stroke-width="1.6" stroke-dasharray="2.4 2"/>` +
    `<line x1="32" y1="8" x2="32" y2="40" stroke="${INK}" stroke-width="1.8"/>` +
    `<circle cx="16" cy="24" r="7" fill="none" stroke="${COBALT}" stroke-width="1.8" stroke-dasharray="3 2"/>` +
    `<circle cx="32" cy="24" r="7" fill="${COBALT}" stroke="${INK}" stroke-width="1.2"/>` +
    `<circle cx="32" cy="24" r="2.6" fill="${GOLD}"/>`,

  // Two colliding discs kissing at a golden spark diamond with opposing recoil vectors.
  billiardResonance: () =>
    `<circle cx="15" cy="24" r="8" fill="${COBALT}" stroke="${INK}" stroke-width="1.2"/>` +
    `<circle cx="33" cy="24" r="8" fill="${VERMILION}" stroke="${INK}" stroke-width="1.2"/>` +
    `<polygon points="24,14 28,24 24,34 20,24" fill="${GOLD}" stroke="${INK}" stroke-width="1.1"/>` +
    `<line x1="11" y1="13" x2="5" y2="7" stroke="${COBALT}" stroke-width="1.8"/>` +
    head(5, 7, -1, -1, COBALT) +
    `<line x1="37" y1="35" x2="43" y2="41" stroke="${VERMILION}" stroke-width="1.8"/>` +
    head(43, 41, 1, 1, VERMILION),

  // Cobalt and vermilion discs fusing into a glowing royal Purple PLONK at the center.
  violetFusion: () =>
    `<circle cx="13" cy="24" r="7.5" fill="${COBALT}" stroke="${INK}" stroke-width="1.1" opacity="0.88"/>` +
    `<circle cx="35" cy="24" r="7.5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1" opacity="0.88"/>` +
    `<circle cx="24" cy="24" r="10.5" fill="#7c48b8" stroke="${GOLD}" stroke-width="2"/>` +
    `<circle cx="24" cy="24" r="6.8" fill="none" stroke="#e4c6ff" stroke-width="1.1" stroke-dasharray="2.2 1.6"/>` +
    `<circle cx="24" cy="24" r="2.2" fill="#f7f1e8"/>` +
    `<rect x="19" y="21" width="1.7" height="6" rx="0.8" fill="#f7f1e8"/>` +
    `<rect x="27.3" y="21" width="1.7" height="6" rx="0.8" fill="#f7f1e8"/>`,

  // Harmonic equilateral triangle of three active discs resonating inside concentric compass rings.
  chorusEffect: () =>
    compass(24, 24, 19, GOLD) +
    compass(24, 24, 12, INK, '2 2') +
    `<polygon points="24,10 36,32 12,32" fill="none" stroke="${INK}" stroke-width="1.35"/>` +
    `<circle cx="24" cy="10" r="4.6" fill="${GOLD}" stroke="${INK}" stroke-width="1.1"/>` +
    `<circle cx="12" cy="32" r="4.6" fill="${COBALT}" stroke="${INK}" stroke-width="1.1"/>` +
    `<circle cx="36" cy="32" r="4.6" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1"/>`,

  // Two discs landing in the same architectural bin with concentric golden doubling arcs.
  sympatheticBins: () =>
    `<path d="M9 28 L9 41 L39 41 L39 28" fill="none" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` +
    `<rect x="11" y="34" width="26" height="5" fill="${GOLD}" stroke="${INK}" stroke-width="1"/>` +
    `<circle cx="18" cy="26" r="5.2" fill="${COBALT}" stroke="${INK}" stroke-width="1.1"/>` +
    `<circle cx="30" cy="26" r="5.2" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1"/>` +
    arc(24, 28, 15, -155, -25, GOLD, 1.8) +
    arc(24, 28, 19, -145, -35, VERMILION, 1.3),

  // Positional cards: a row of three frames, read by a blue arrow from the left and a red arrow
  // from the right. Gold marks the frame that pays.
  frontispiece: () =>
    frames([GOLD, PAPER, GOLD]) +
    straight(9, 13, 21, 13, COBALT, 2) +
    straight(39, 37, 27, 37, VERMILION, 2) +
    label(24, 14, '+', INK, 11),

  hinge: () =>
    `<polygon points="7,10 22,14 22,38 7,34" fill="${COBALT}" stroke="${INK}" stroke-width="1.15" stroke-linejoin="round"/>` +
    `<polygon points="41,10 26,14 26,38 41,34" fill="${VERMILION}" stroke="${INK}" stroke-width="1.15" stroke-linejoin="round"/>` +
    `<rect x="21.5" y="12" width="5" height="28" rx="2.2" fill="${GOLD}" stroke="${INK}" stroke-width="1.1"/>` +
    [17, 24, 31].map((y) => `<circle cx="24" cy="${y}" r="1.4" fill="${INK}"/>`).join(''),

  dittoMark: () =>
    `<rect x="5" y="13" width="15" height="20" fill="${PAPER}" stroke="${INK}" stroke-width="1.15"/>` +
    `<rect x="28" y="13" width="15" height="20" fill="${GOLD}" stroke="${INK}" stroke-width="1.15"/>` +
    `<circle cx="12.5" cy="23" r="4.6" fill="${COBALT}" stroke="${INK}" stroke-width="1.1"/>` +
    `<path d="M32 19.5 L33.6 26 M35.8 19.5 L37.4 26" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>` +
    straight(15, 9, 33, 9, COBALT, 1.8) +
    straight(33, 39, 15, 39, VERMILION, 1.8),

  colophon: () =>
    frames([GOLD, PAPER, GOLD]) +
    straight(9, 13, 37, 13, COBALT, 2) +
    straight(39, 37, 11, 37, VERMILION, 2) +
    label(24, 29, '×', INK, 11),

  // Loaded Discs: Oliver Byrne geometric constructions.
  seamTwin: () =>
    compass(24, 24, 19, INK, '2 2') +
    `<line x1="24" y1="36" x2="13" y2="13" stroke="${INK}" stroke-width="1.3"/>` +
    `<line x1="24" y1="36" x2="35" y2="13" stroke="${INK}" stroke-width="1.3"/>` +
    `<circle cx="24" cy="36" r="6" fill="${COBALT}" stroke="${INK}" stroke-width="1.15"/>` +
    `<circle cx="13" cy="13" r="6.5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.15"/>` +
    `<circle cx="35" cy="13" r="6.5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.15"/>` +
    sector(24, 36, 9, -116, -64, GOLD),

  switchback: () =>
    compass(24, 24, 19, GOLD) +
    `<polyline points="36,9 11,24 37,39" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>` +
    sector(11, 24, 9, -31, 31, COBALT) +
    `<circle cx="36" cy="9" r="3.8" fill="${COBALT}" stroke="${INK}" stroke-width="1.1"/>` +
    `<circle cx="37" cy="39" r="4.5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1"/>`,

  honeycomb: () =>
    `<polygon points="24,7 39,15.5 39,32.5 24,41 9,32.5 9,15.5" fill="none" stroke="${INK}" stroke-width="1.15"/>` +
    [
      [24, 13, GOLD],
      [14, 20, COBALT],
      [34, 20, VERMILION],
      [14, 31, VERMILION],
      [34, 31, COBALT],
      [24, 37, GOLD],
    ]
      .map(
        ([x, y, c]) =>
          `<circle cx="${x}" cy="${y}" r="4.6" fill="${c}" stroke="${INK}" stroke-width="1.1"/>`,
      )
      .join('') +
    `<circle cx="24" cy="24" r="3" fill="${INK}"/>`,

  deadeye: () =>
    `<circle cx="24" cy="24" r="18" fill="${COBALT}" stroke="${INK}" stroke-width="1.2"/>` +
    `<circle cx="24" cy="24" r="11.5" fill="${GOLD}" stroke="${INK}" stroke-width="1.15"/>` +
    `<circle cx="24" cy="24" r="5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1"/>` +
    `<line x1="4" y1="24" x2="44" y2="24" stroke="${INK}" stroke-width="1"/>` +
    `<line x1="24" y1="4" x2="24" y2="44" stroke="${INK}" stroke-width="1"/>`,

  // Euclid Book I Prop. 1 — Vesica Piscis (two congruent overlapping circles).
  carbonCopy: () =>
    `<circle cx="18" cy="24" r="13.5" fill="${COBALT}" fill-opacity="0.88" stroke="${INK}" stroke-width="1.2"/>` +
    `<circle cx="30" cy="24" r="13.5" fill="${GOLD}" fill-opacity="0.86" stroke="${INK}" stroke-width="1.2"/>` +
    `<polygon points="18,24 24,12.5 30,24" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>`,

  // Book V stepped magnitude bars driving a 3-sector wheel.
  flywheel: () =>
    `<rect x="5" y="8" width="9" height="5" fill="${COBALT}" stroke="${INK}" stroke-width="1"/>` +
    `<rect x="5" y="16" width="15" height="5" fill="${GOLD}" stroke="${INK}" stroke-width="1"/>` +
    `<rect x="5" y="24" width="21" height="5" fill="${VERMILION}" stroke="${INK}" stroke-width="1"/>` +
    `<circle cx="35" cy="34" r="9.5" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>` +
    sector(35, 34, 9.5, -90, 30, COBALT) +
    sector(35, 34, 9.5, 30, 150, GOLD) +
    sector(35, 34, 9.5, 150, 270, VERMILION),

  washer: () =>
    `<line x1="24" y1="3" x2="24" y2="45" stroke="${INK}" stroke-width="1.2" stroke-dasharray="2.2 2"/>` +
    `<circle cx="24" cy="24" r="14.5" fill="${COBALT}" stroke="${INK}" stroke-width="1.2"/>` +
    `<circle cx="24" cy="24" r="7.5" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>` +
    `<circle cx="24" cy="24" r="3" fill="${GOLD}" stroke="${INK}" stroke-width="1"/>`,

  loadedDie: () =>
    `<line x1="11" y1="34" x2="34" y2="14" stroke="${INK}" stroke-width="1.2" stroke-dasharray="2.4 2"/>` +
    `<rect x="5" y="28" width="12" height="12" fill="${COBALT}" stroke="${INK}" stroke-width="1.15"/>` +
    `<circle cx="11" cy="34" r="2.2" fill="${PAPER}"/>` +
    `<rect x="24" y="8" width="18" height="18" fill="${GOLD}" stroke="${INK}" stroke-width="1.15"/>` +
    [
      [29, 13],
      [37, 13],
      [33, 17],
      [29, 21],
      [37, 21],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="${INK}"/>`)
      .join('') +
    dia(33, 37, 5, VERMILION),

  // Styles: each school of art or mathematics drawn as its own diagram.
  // Non-Euclidean: a gallery with room for one more frame than it has.
  nonEuclidean: () =>
    [3, 14, 25]
      .map(
        (x) =>
          `<rect x="${x}" y="15" width="9" height="13" fill="${PAPER}" stroke="${INK}" stroke-width="1.15"/>`,
      )
      .join('') +
    `<rect x="36" y="15" width="9" height="13" fill="${BRASS}" fill-opacity="0.35" stroke="${INK}" stroke-width="1.15" stroke-dasharray="2.2 1.6"/>` +
    `<path d="M3 31.5Q24 36 45 31.5" fill="none" stroke="${INK}" stroke-width="1.15"/>`,

  // Euclidean: Elements I.1, the equilateral triangle from two circles on one segment.
  euclidean: () =>
    `<circle cx="18" cy="25" r="11" fill="none" stroke="${COBALT}" stroke-width="1.3"/>` +
    `<circle cx="30" cy="25" r="11" fill="none" stroke="${COBALT}" stroke-width="1.3"/>` +
    `<polygon points="18,25 30,25 24,14.6" fill="${GOLD}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>` +
    [
      [18, 25],
      [30, 25],
      [24, 14.6],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="${INK}"/>`)
      .join(''),

  // Surreal: a red apple floating in a blue sky over a cloud.
  surreal: () =>
    `<rect x="9" y="6" width="30" height="30" fill="${COBALT}" fill-opacity="0.32" stroke="${INK}" stroke-width="1.15"/>` +
    `<path d="M13 31q0-4.5 4.5-4.5 1-4.5 6.5-4.5 5.5 0 6.5 4.5 4.5 0 4.5 4.5z" fill="${PAPER}" stroke="${INK}" stroke-width="1.1"/>` +
    `<circle cx="24" cy="15.5" r="5" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1"/>` +
    `<path d="M24 10.5q0.5-2.5 2.5-3.5" fill="none" stroke="${INK}" stroke-width="1.1"/>`,

  // Abstract: point, line and plane, after Kandinsky.
  abstract: () =>
    `<circle cx="17" cy="17" r="8" fill="${GOLD}" stroke="${INK}" stroke-width="1.1"/>` +
    `<polygon points="27,35 41,35 34,21" fill="${VERMILION}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>` +
    `<rect x="9" y="28" width="8" height="8" fill="${COBALT}" stroke="${INK}" stroke-width="1.1"/>` +
    `<line x1="7" y1="40" x2="41" y2="8" stroke="${INK}" stroke-width="1.4"/>` +
    `<circle cx="34" cy="12" r="1.8" fill="${INK}"/>`,

  // Renaissance: a floor in perspective running to its vanishing point, under a gilded arch.
  renaissance: () =>
    `<path d="M8 37V17a16 16 0 0 1 32 0v20z" fill="${GOLD}" fill-opacity="0.3" stroke="${INK}" stroke-width="1.15"/>` +
    [8, 16, 24, 32, 40]
      .map((x) => `<line x1="${x}" y1="37" x2="24" y2="21" stroke="${INK}" stroke-width="0.9"/>`)
      .join('') +
    `<line x1="12.6" y1="32.4" x2="35.4" y2="32.4" stroke="${INK}" stroke-width="0.9"/>` +
    `<line x1="16.3" y1="28.7" x2="31.7" y2="28.7" stroke="${INK}" stroke-width="0.9"/>` +
    `<circle cx="24" cy="21" r="2" fill="${VERMILION}" stroke="${INK}" stroke-width="0.9"/>`,

  // Fractal: Sierpinski's triangle, two steps deep.
  fractal: () =>
    sierpinski(6, 37, 36, 2)
      .map(
        ([x, y, side]) =>
          `<polygon points="${n(x)},${n(y)} ${n(x + side)},${n(y)} ${n(x + side / 2)},${n(y - side * 0.866)}" fill="${VERMILION}" stroke="${INK}" stroke-width="0.9" stroke-linejoin="round"/>`,
      )
      .join(''),

  // Minimalist: an open center in a quiet grid.
  minimalist: () =>
    [
      [13, 8],
      [24, 8],
      [35, 8],
      [13, 19],
      [35, 19],
      [13, 30],
      [24, 30],
      [35, 30],
    ]
      .map(
        ([x, y]) =>
          `<circle cx="${x}" cy="${y}" r="3" fill="${INK}" fill-opacity="0.25" stroke="${INK}" stroke-width="0.9"/>`,
      )
      .join('') +
    `<circle cx="24" cy="19" r="4.2" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/>`,
};

const PORTRAITS: Record<SavantId, () => string> = {
  // René Magritte — bowler hat, tailored coat & crimson tie, face eclipsed by a luminous green apple.
  savantMagritte: () =>
    `<path d="M2 20q6-5 13-2 4-4 10-1v5H2z" fill="${PAPER}" opacity="0.72"/>` +
    `<path d="M28 16q5-4 11-1 3-3 7 0v4H28z" fill="${PAPER}" opacity="0.62"/>` +
    `<path d="M6 48 L10 33 Q24 28.5 38 33 L42 48 Z" fill="#17191f" stroke="${BRASS}" stroke-width="0.95"/>` +
    `<path d="M10 33 L18 33 L20.5 48 L12 48 Z" fill="#232730" opacity="0.7"/>` +
    `<polygon points="18.5,31.8 24,44.5 29.5,31.8" fill="${PAPER}"/>` +
    `<polygon points="22.6,33.2 25.4,33.2 26.2,44 24,47.2 21.8,44" fill="#a82d24"/>` +
    `<ellipse cx="24" cy="23.5" rx="8.6" ry="9.8" fill="#dfb995" stroke="#8a684a" stroke-width="0.6"/>` +
    `<path d="M24 13.7 A8.6 9.8 0 0 1 24 33.3 Z" fill="#b98e6b" opacity="0.34"/>` +
    `<circle cx="19.6" cy="22" r="1.15" fill="#17161a"/><circle cx="28.4" cy="22" r="1.15" fill="#17161a"/>` +
    `<path d="M13 17.2 C13 4.5, 35 4.5, 35 17.2 Z" fill="#15161a" stroke="${BRASS}" stroke-width="0.9"/>` +
    `<path d="M17.5 13.5 C18 8.5, 23 7, 27 8.2" fill="none" stroke="#4c515c" stroke-width="1.3" stroke-linecap="round" opacity="0.65"/>` +
    `<ellipse cx="24" cy="17.2" rx="16.2" ry="3.2" fill="#101114" stroke="#7d7158" stroke-width="0.85"/>` +
    `<path d="M24 21.8 q-1.8-4.2 1.2-6" fill="none" stroke="#5b4328" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="M24.4 19.6 q1.8-4.8 7.6-4.2 -1.8 4.8-7.6 4.2 z" fill="#4b7537" stroke="#2c4820" stroke-width="0.6"/>` +
    `<path d="M24 21.8 c-6.2-3.4-9.8 1-8 7.2 1.3 4.4 4.4 7 8 5.6 3.6 1.4 6.7-1.2 8-5.6 1.8-6.2-1.8-10.6-8-7.2 z" fill="#8cb546" stroke="#3c5425" stroke-width="0.95"/>` +
    `<ellipse cx="20.2" cy="24.6" rx="1.5" ry="2.4" transform="rotate(-18 20.2 24.6)" fill="#dff1a8" opacity="0.72"/>`,

  // Salvador Dalí — velvet smoking jacket, theatrical wide eyes, and gravity-defying waxed mustache.
  savantDali: () =>
    `<circle cx="24" cy="18" r="15.5" fill="${GOLD}" opacity="0.22"/>` +
    `<circle cx="24" cy="18" r="11" fill="${GOLD}" opacity="0.16"/>` +
    `<path d="M7 48 L11 33.5 Q24 29.5 37 33.5 L41 48 Z" fill="#3a1815" stroke="${BRASS}" stroke-width="0.95"/>` +
    `<path d="M14 33.5 L20.5 46 L17 48 L10.5 36 Z" fill="#59231d"/>` +
    `<path d="M34 33.5 L27.5 46 L31 48 L37.5 36 Z" fill="#59231d"/>` +
    `<polygon points="20.2,32.5 24,43 27.8,32.5" fill="${GOLD}" stroke="#7a5a26" stroke-width="0.6"/>` +
    `<path d="M14.2 18.5 C13.4 7, 34.6 7, 33.8 18.5 C33.5 28.5, 29.6 34.2, 24 34.2 C18.4 34.2, 14.5 28.5, 14.2 18.5 Z" fill="#e2b890" stroke="#966e4c" stroke-width="0.6"/>` +
    `<path d="M24 10.5 C30 10.5, 33.8 14, 33.8 18.5 C33.5 28.5, 29.6 34.2, 24 34.2 Z" fill="#b8845c" opacity="0.28"/>` +
    `<path d="M13.4 18.5 C12.4 5.5, 35.6 5.5, 34.6 18.5 C33 12.2, 29 10.4, 24 11.4 C19 10.4, 15 12.2, 13.4 18.5 Z" fill="#141110"/>` +
    `<path d="M17.5 9.2 Q24 6.8 30.5 9.2" fill="none" stroke="#4b433d" stroke-width="1.1" stroke-linecap="round" opacity="0.65"/>` +
    `<path d="M16.2 17.5 Q19.2 15.6 22 17.4" fill="none" stroke="#181310" stroke-width="1.2" stroke-linecap="round"/>` +
    `<path d="M26 17.4 Q28.8 15.6 31.8 17.5" fill="none" stroke="#181310" stroke-width="1.2" stroke-linecap="round"/>` +
    `<ellipse cx="19.2" cy="20.6" rx="2.7" ry="2.2" fill="#ffffff" stroke="#2c2119" stroke-width="0.6"/><circle cx="19.2" cy="20.6" r="1.35" fill="#171310"/><circle cx="18.6" cy="20" r="0.45" fill="#ffffff"/>` +
    `<ellipse cx="28.8" cy="20.6" rx="2.7" ry="2.2" fill="#ffffff" stroke="#2c2119" stroke-width="0.6"/><circle cx="28.8" cy="20.6" r="1.35" fill="#171310"/><circle cx="28.2" cy="20" r="0.45" fill="#ffffff"/>` +
    `<path d="M24 27.2 C18.5 27.2, 12.5 25.8, 7.6 20.6 C5 17.8, 3.6 14.5, 3.2 10.8" fill="none" stroke="#14110f" stroke-width="1.8" stroke-linecap="round"/>` +
    `<path d="M24 27.2 C29.5 27.2, 35.5 25.8, 40.4 20.6 C43 17.8, 44.4 14.5, 44.8 10.8" fill="none" stroke="#14110f" stroke-width="1.8" stroke-linecap="round"/>` +
    `<circle cx="3.2" cy="10.8" r="1.1" fill="${GOLD}"/><circle cx="44.8" cy="10.8" r="1.1" fill="${GOLD}"/>` +
    `<ellipse cx="24" cy="30.6" rx="1.6" ry="0.9" fill="#1b1512"/>`,

  // M. C. Escher — woodcut-inspired self-portrait with pointed silver beard & gleaming reflecting sphere.
  savantEscher: () =>
    `<polygon points="24,3 41,20 24,37 7,20" fill="none" stroke="#9dc4e4" stroke-width="0.7" opacity="0.38"/>` +
    `<polygon points="24,8 36,20 24,32 12,20" fill="none" stroke="#9dc4e4" stroke-width="0.6" opacity="0.24"/>` +
    `<path d="M6 48 L10.5 33.5 Q24 29 37.5 33.5 L42 48 Z" fill="#232a33" stroke="#b8cadc" stroke-width="0.9"/>` +
    `<path d="M18.5 31.8 L24 38.5 L29.5 31.8 Z" fill="#3b4754" stroke="#9eb2c4" stroke-width="0.5"/>` +
    `<path d="M15 17 C15 7.5, 33 7.5, 33 17 C33 25, 29.8 31.2, 24 33.5 C18.2 31.2, 15 25, 15 17 Z" fill="#e6ccb2" stroke="#857463" stroke-width="0.6"/>` +
    `<path d="M24 9.5 C29.5 9.5, 33 12.8, 33 17 C33 25, 29.8 31.2, 24 33.5 Z" fill="#9c8a7c" opacity="0.3"/>` +
    `<path d="M14.2 18 C13.8 11, 16.5 8, 20.5 8.8 C18 10.5, 16.2 13.5, 15.6 18 Z" fill="#cfd6dc"/>` +
    `<path d="M33.8 18 C34.2 11, 31.5 8, 27.5 8.8 C30 10.5, 31.8 13.5, 32.4 18 Z" fill="#b4bec7"/>` +
    `<path d="M15.4 23.2 C16.6 31.2, 20.6 35.8, 24 37.5 C27.4 35.8, 31.4 31.2, 32.6 23.2 C29.8 27.6, 26.8 28.8, 24 28.8 C21.2 28.8, 18.2 27.6, 15.4 23.2 Z" fill="#c8d0d8" stroke="#5d6a76" stroke-width="0.65"/>` +
    `<path d="M19.2 26.4 Q24 24.4 28.8 26.4 Q24 27.8 19.2 26.4 Z" fill="#dce2e8" stroke="#6c7884" stroke-width="0.45"/>` +
    `<path d="M20.5 29.8 L21.2 34.4 M24 29.8 L24 36.2 M27.5 29.8 L26.8 34.4" stroke="#6c7884" stroke-width="0.75" stroke-linecap="round" opacity="0.72"/>` +
    `<path d="M16.8 16.6 L22.2 17.4 M25.8 17.4 L31.2 16.6" stroke="#36424e" stroke-width="1.2" stroke-linecap="round"/>` +
    `<ellipse cx="19.8" cy="19.4" rx="1.9" ry="1.35" fill="#ffffff" stroke="#3c4650" stroke-width="0.45"/><circle cx="19.8" cy="19.4" r="0.95" fill="#1e3142"/><circle cx="19.4" cy="19" r="0.32" fill="#ffffff"/>` +
    `<ellipse cx="28.2" cy="19.4" rx="1.9" ry="1.35" fill="#ffffff" stroke="#3c4650" stroke-width="0.45"/><circle cx="28.2" cy="19.4" r="0.95" fill="#1e3142"/><circle cx="27.8" cy="19" r="0.32" fill="#ffffff"/>` +
    `<path d="M24 19.5 L23.5 23.6 L25 23.8" fill="none" stroke="#8a7460" stroke-width="0.8" stroke-linecap="round"/>` +
    `<circle cx="36.2" cy="38.2" r="7.2" fill="#2e5478" stroke="#eef3f7" stroke-width="1.05"/>` +
    `<path d="M29.4 39.2 Q36.2 35.4 43 39.2 A7.2 7.2 0 0 1 29.4 39.2 Z" fill="${VERMILION}" opacity="0.82"/>` +
    `<ellipse cx="36.2" cy="38.2" rx="3.4" ry="7" fill="none" stroke="#dbe9f4" stroke-width="0.6" opacity="0.5"/>` +
    `<path d="M31.6 35.2 Q36.2 31.8 40.4 34.8" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity="0.88"/>`,

  // Giorgio de Chirico — metaphysical piazza colonnade & dramatic chiaroscuro half-shadow.
  savantChirico: () =>
    `<path d="M4.5 41 L4.5 20 A6 6 0 0 1 16.5 20 L16.5 41" fill="none" stroke="#e2d1b2" stroke-width="1.3" opacity="0.58"/>` +
    `<path d="M31.5 41 L31.5 20 A6 6 0 0 1 43.5 20 L43.5 41" fill="none" stroke="#e2d1b2" stroke-width="1.3" opacity="0.58"/>` +
    `<path d="M8 48 L13 33.5 Q24 29.5 35 33.5 L40 48 Z" fill="#e5d6bc" stroke="#857458" stroke-width="0.95"/>` +
    `<path d="M24 30.8 Q30 31.2 35 33.5 L40 48 L24 48 Z" fill="#2a211b" opacity="0.72"/>` +
    `<polygon points="20.5,32 24,41 27.5,32" fill="#46382d" opacity="0.75"/>` +
    `<ellipse cx="24" cy="21" rx="8.8" ry="10.8" fill="#f3e6cf" stroke="#8e7a5c" stroke-width="0.6"/>` +
    `<path d="M24 10.2 A8.8 10.8 0 0 1 24 31.8 Z" fill="#352a21" opacity="0.66"/>` +
    `<path d="M14.2 18.2 C13.2 6.8, 34.8 6.8, 33.8 18.2 C31.2 11.8, 27.4 10.8, 24 12 C20.2 10.8, 16.4 12.2, 14.2 18.2 Z" fill="#282019"/>` +
    `<path d="M16.5 11.5 Q20 9.4 23.5 10.6" fill="none" stroke="#6c5a48" stroke-width="0.9" opacity="0.65"/>` +
    `<path d="M17.2 18.4 L21.8 18.8 M26.2 18.8 L30.8 18.4" stroke="#2c221b" stroke-width="1" stroke-linecap="round"/>` +
    `<circle cx="19.6" cy="21" r="1.2" fill="#1e1712"/><circle cx="28.4" cy="21" r="1.2" fill="#120e0a"/>` +
    `<path d="M24 19.2 L23.5 24.4 L25 24.6" fill="none" stroke="#8b7458" stroke-width="0.85" stroke-linecap="round"/>` +
    `<path d="M21.2 27.4 Q24 28.2 26.8 27.2" fill="none" stroke="#6c5540" stroke-width="0.9" stroke-linecap="round"/>`,

  // Joan Miró with Miro the black tuxedo cat perched on his shoulder (white triangles & white-and-green eyes).
  savantMiro: () =>
    `<circle cx="7.5" cy="9.5" r="3" fill="${VERMILION}"/>` +
    `<circle cx="40.5" cy="9" r="2.5" fill="${COBALT}"/>` +
    `<path d="M9.5 16 Q24 2.5 38.5 14" fill="none" stroke="${GOLD}" stroke-width="0.95" opacity="0.78"/>` +
    `<path d="M5.5 48 L10.5 32 Q24 27.5 37.5 32 L42.5 48 Z" fill="#293d54" stroke="${GOLD}" stroke-width="0.95"/>` +
    `<polygon points="19.8,31 24,41 28.2,31" fill="${VERMILION}" stroke="#f2d692" stroke-width="0.5"/>` +
    `<ellipse cx="21.5" cy="19.2" rx="8.6" ry="9.8" fill="#e8c19b" stroke="#9e7452" stroke-width="0.6"/>` +
    `<path d="M13 15.5 C13.4 7, 29.6 7, 30 15.5 C28 11.8, 24.8 10.6, 21.5 10.6 C18.2 10.6, 15 11.8, 13 15.5 Z" fill="#e2ded6" stroke="#9e998f" stroke-width="0.5"/>` +
    `<ellipse cx="18.2" cy="18.8" rx="1.6" ry="1.25" fill="#ffffff"/><circle cx="18.2" cy="18.8" r="0.85" fill="#181512"/>` +
    `<ellipse cx="24.8" cy="18.8" rx="1.6" ry="1.25" fill="#ffffff"/><circle cx="24.8" cy="18.8" r="0.85" fill="#181512"/>` +
    `<path d="M18.8 23.6 Q21.5 25.8 24.2 23.6" fill="none" stroke="#7c4c34" stroke-width="1.05" stroke-linecap="round"/>` +
    // Miro the tuxedo cat perched on shoulder with white triangles & white-and-green eyes
    `<g transform="translate(23.5,21.5)">` +
    `<ellipse cx="10.5" cy="16.5" rx="7.6" ry="6.6" fill="#131418" stroke="${PAPER}" stroke-width="0.95"/>` +
    `<polygon points="6.8,14 14.2,14 10.5,22.4" fill="#ffffff"/>` +
    `<polygon points="3.8,16.8 6.8,14.2 7.2,19.4" fill="#ffffff" opacity="0.92"/>` +
    `<circle cx="10.5" cy="9.6" r="5.6" fill="#131418" stroke="${PAPER}" stroke-width="0.95"/>` +
    `<polygon points="10.5,6.6 7.5,13.4 13.5,13.4" fill="#ffffff"/>` +
    `<polygon points="5.2,7.6 5.6,1.6 9.4,5.6" fill="#131418" stroke="${PAPER}" stroke-width="0.85"/>` +
    `<polygon points="6.2,6.6 6.4,3.5 8.4,5.6" fill="#ffffff"/>` +
    `<polygon points="15.8,7.6 15.4,1.6 11.6,5.6" fill="#131418" stroke="${PAPER}" stroke-width="0.85"/>` +
    `<polygon points="14.8,6.6 14.6,3.5 12.6,5.6" fill="#ffffff"/>` +
    `<circle cx="8" cy="9.5" r="1.75" fill="#ffffff"/><circle cx="8" cy="9.5" r="1.15" fill="#44b55c"/><ellipse cx="8" cy="9.5" rx="0.4" ry="0.95" fill="#0e0f14"/><circle cx="7.5" cy="9" r="0.38" fill="#ffffff"/>` +
    `<circle cx="13" cy="9.5" r="1.75" fill="#ffffff"/><circle cx="13" cy="9.5" r="1.15" fill="#44b55c"/><ellipse cx="13" cy="9.5" rx="0.4" ry="0.95" fill="#0e0f14"/><circle cx="12.5" cy="9" r="0.38" fill="#ffffff"/>` +
    `<polygon points="9.7,11.4 11.3,11.4 10.5,12.4" fill="#d98377"/>` +
    `</g>`,

  // August Ferdinand Möbius — 19th-century mathematician with celestial rings, silver scholar's hair, and gold spectacles.
  savantMobius: () =>
    `<circle cx="24" cy="21" r="17.5" fill="none" stroke="${GOLD}" stroke-width="0.7" stroke-dasharray="2 2.5" opacity="0.48"/>` +
    `<path d="M3.5 20 C3.5 11, 16.5 11, 24 20 C31.5 29, 44.5 29, 44.5 20" fill="none" stroke="#c8613f" stroke-width="2.2" stroke-linecap="round" opacity="0.75"/>` +
    `<path d="M44.5 20 C44.5 11, 31.5 11, 24 20 C16.5 29, 3.5 29, 3.5 20" fill="none" stroke="#6db3eb" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>` +
    `<circle cx="7.5" cy="9" r="1" fill="${GOLD}"/><circle cx="40.5" cy="9.5" r="1.1" fill="${GOLD}"/>` +
    `<path d="M6 48 L11 33.5 Q24 29 37 33.5 L42 48 Z" fill="#1b1917" stroke="${BRASS}" stroke-width="0.95"/>` +
    `<path d="M12.5 33.2 L19.5 46 L16.2 48 L9.8 36 Z" fill="#2e2923"/>` +
    `<path d="M35.5 33.2 L28.5 46 L31.8 48 L38.2 36 Z" fill="#2e2923"/>` +
    `<polygon points="18.2,32 24,44 29.8,32" fill="${ENAMEL}"/>` +
    `<polygon points="21.2,35.6 26.8,35.6 24,43.2" fill="${VERMILION}"/>` +
    `<path d="M14.2 14.5 C11.2 16, 11.4 23.5, 14.8 25.2 Z" fill="#cfc9be" stroke="#8b8478" stroke-width="0.5"/>` +
    `<path d="M33.8 14.5 C36.8 16, 36.6 23.5, 33.2 25.2 Z" fill="#b8b1a6" stroke="#8b8478" stroke-width="0.5"/>` +
    `<ellipse cx="24" cy="21" rx="8.6" ry="10.4" fill="#e8d4b8" stroke="#968166" stroke-width="0.6"/>` +
    `<path d="M24 10.6 A8.6 10.4 0 0 1 24 31.4 Z" fill="#bfa688" opacity="0.25"/>` +
    `<path d="M14.8 16.5 C15.2 9.5, 19 8.2, 24 8.6 C29 8.2, 32.8 9.5, 33.2 16.5 C30.8 12.2, 27.6 11.2, 24 11.6 C20.4 11.2, 17.2 12.2, 14.8 16.5 Z" fill="#d8d2c7" stroke="#8c867c" stroke-width="0.5"/>` +
    `<path d="M16.6 17.5 Q19.5 16.2 22.2 17.5 M25.8 17.5 Q28.5 16.2 31.4 17.5" fill="none" stroke="#6f675d" stroke-width="0.95" stroke-linecap="round"/>` +
    `<circle cx="19.5" cy="20.8" r="3.2" fill="rgba(130,192,238,0.24)" stroke="${GOLD}" stroke-width="1.2"/>` +
    `<circle cx="28.5" cy="20.8" r="3.2" fill="rgba(130,192,238,0.24)" stroke="${GOLD}" stroke-width="1.2"/>` +
    `<path d="M22.7 20.6 Q24 19.6 25.3 20.6" fill="none" stroke="${GOLD}" stroke-width="1.1"/>` +
    `<line x1="15.2" y1="20.2" x2="16.3" y2="20.5" stroke="${GOLD}" stroke-width="0.95"/>` +
    `<line x1="31.7" y1="20.5" x2="32.8" y2="20.2" stroke="${GOLD}" stroke-width="0.95"/>` +
    `<circle cx="19.5" cy="20.8" r="1.1" fill="#1b1712"/><circle cx="28.5" cy="20.8" r="1.1" fill="#1b1712"/>` +
    `<path d="M17.8 19.4 L18.8 18.8 M26.8 19.4 L27.8 18.8" stroke="#ffffff" stroke-width="0.75" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M24 21.4 L23.6 24.6 L24.8 24.8" fill="none" stroke="#968066" stroke-width="0.75" stroke-linecap="round"/>` +
    `<path d="M21 27.2 Q24 28.8 27 27.2" fill="none" stroke="#7d654d" stroke-width="0.95" stroke-linecap="round"/>`,

  // Euclid of Alexandria — Hellenistic geometer with compass halo, gilt fillet, and sculpted beard.
  savantEuclid: () =>
    `<circle cx="24" cy="21" r="18" fill="none" stroke="${GOLD}" stroke-width="0.8" stroke-dasharray="2 2.2" opacity="0.58"/>` +
    `<path d="M7 48 C9 35.5, 16 32.5, 24 32.5 C32 32.5, 39 35.5, 41 48 Z" fill="${COBALT}" stroke="${INK}" stroke-width="1"/>` +
    `<path d="M16 34 L25 48 M30 34 L21 48" stroke="${PAPER}" stroke-width="0.95" opacity="0.72"/>` +
    `<rect x="20.5" y="28.5" width="7" height="6" fill="#dfc098" stroke="${INK}" stroke-width="0.7"/>` +
    `<ellipse cx="24" cy="20.5" rx="8.4" ry="10.2" fill="#e8cba4" stroke="${INK}" stroke-width="0.95"/>` +
    `<path d="M14.8 17.5 C15 8.8, 33 8.8, 33.2 17.5 C30.8 13.4, 17.2 13.4, 14.8 17.5 Z" fill="#3a332b" stroke="${INK}" stroke-width="0.85"/>` +
    `<path d="M15.8 15.2 Q24 12.2 32.2 15.2" fill="none" stroke="${GOLD}" stroke-width="1.6"/>` +
    `<path d="M15.6 22 C15.8 30.2, 20.2 34, 24 34 C27.8 34, 32.2 30.2, 32.4 22 C30 25.8, 27 26.8, 24 26.8 C21 26.8, 18 25.8, 15.6 22 Z" fill="#4a4238" stroke="${INK}" stroke-width="0.95"/>` +
    `<circle cx="20.5" cy="19.6" r="1.15" fill="${INK}"/><circle cx="27.5" cy="19.6" r="1.15" fill="${INK}"/>` +
    `<path d="M24 19 L23.3 23 L24.8 23.2" fill="none" stroke="${INK}" stroke-width="0.8" stroke-linecap="round"/>` +
    `<path d="M36 37 L40.5 27.5 L44 37" fill="none" stroke="${GOLD}" stroke-width="1.4" stroke-linecap="round"/>`,

  // Sir Francis Galton — Victorian polymath with bell-curve halo, spectacles, mutton-chop sideburns, and cravat.
  savantGalton: () =>
    `<path d="M3 34 C12 34, 16.5 10, 24 10 C31.5 10, 36 34, 45 34" fill="none" stroke="${GOLD}" stroke-width="0.9" stroke-dasharray="2 2" opacity="0.62"/>` +
    `<path d="M7.5 48 C9.5 35.5, 16 33, 24 33 C32 33, 38.5 35.5, 40.5 48 Z" fill="#23201d" stroke="${BRASS}" stroke-width="0.95"/>` +
    `<polygon points="20,33.5 28,33.5 25.6,44 22.4,44" fill="${PAPER}" stroke="${INK}" stroke-width="0.75"/>` +
    `<circle cx="24" cy="37.2" r="1.6" fill="${VERMILION}"/>` +
    `<ellipse cx="24" cy="20.5" rx="8" ry="10.4" fill="#e8cba4" stroke="${INK}" stroke-width="0.95"/>` +
    `<path d="M15.8 17.5 C13.2 21.5, 14 27.5, 18.2 29.2 L18.2 23.5 Z" fill="#5e574e" stroke="${INK}" stroke-width="0.8"/>` +
    `<path d="M32.2 17.5 C34.8 21.5, 34 27.5, 29.8 29.2 L29.8 23.5 Z" fill="#5e574e" stroke="${INK}" stroke-width="0.8"/>` +
    `<circle cx="20.5" cy="20.4" r="2.7" fill="rgba(130,192,238,0.2)" stroke="${INK}" stroke-width="1"/>` +
    `<circle cx="27.5" cy="20.4" r="2.7" fill="rgba(130,192,238,0.2)" stroke="${INK}" stroke-width="1"/>` +
    `<line x1="23.2" y1="20.4" x2="24.8" y2="20.4" stroke="${INK}" stroke-width="1"/>` +
    `<circle cx="20.5" cy="20.4" r="0.95" fill="${INK}"/><circle cx="27.5" cy="20.4" r="0.95" fill="${INK}"/>` +
    `<path d="M21.2 26.4 Q24 27.8 26.8 26.4" fill="none" stroke="${INK}" stroke-width="0.85" stroke-linecap="round"/>`,
};

/** Each Savant's signature fine-art motif is the public face of the card. */
const SAVANT_ART = {
  // Magritte: Painted day sky, hovering bowler hat silhouette, and luminous floating green apple.
  savantMagritte:
    `<path class="savant-art-ground" fill="#6ca4c8" d="M0 0h48v48H0z"/>` +
    `<path class="savant-art-ground" fill="#a8cde0" d="M0 24q10-5 22-2t26-2v12H0z"/>` +
    `<path fill="#dce9ee" opacity="0.88" d="M2 27q6-6 14-3 5-5 13-2 7-4 17 1v5H2z"/>` +
    `<path class="savant-art-ground" fill="#5e6b70" d="M0 37h48v11H0z"/>` +
    `<ellipse cx="24" cy="43" rx="11" ry="1.8" fill="#2c353a" opacity="0.55"/>` +
    `<path d="M14 14.5 C14 5.5, 34 5.5, 34 14.5 Z" fill="#18191e" stroke="#d8c394" stroke-width="0.8"/>` +
    `<ellipse cx="24" cy="14.5" rx="14.5" ry="2.7" fill="#111216" stroke="#7d725c" stroke-width="0.7"/>` +
    `<path d="M24 22.5q-2.2-5 1.2-7.5" fill="none" stroke="#5b4328" stroke-width="1.8" stroke-linecap="round"/>` +
    `<path fill="#4b7537" stroke="#2d4920" stroke-width="0.7" d="M24.5 19.5q2-6.5 10.5-5.5-2.5 6.8-10.5 5.5z"/>` +
    `<path fill="#8cb546" stroke="#3d5426" stroke-width="1" d="M24 22.5c-8.8-5.2-14.2 1.2-11.6 10.2 1.8 6.4 6.2 10.2 11.6 8.2 5.4 2 9.8-1.8 11.6-8.2 2.6-9-2.8-15.4-11.6-10.2z"/>` +
    `<path fill="#b8d86e" opacity="0.85" d="M16.2 26.5c.8-3.8 4.4-4.2 5.8-2.4-2.8 1.6-4.2 4.6-4.8 8.2-1.2-1.5-1.5-3.8-1-5.8z"/>` +
    `<ellipse cx="18.2" cy="25.8" rx="1.6" ry="2.6" transform="rotate(-18 18.2 25.8)" fill="#e8f4be" opacity="0.7"/>`,

  // Dalí: Golden desert plateau, dark plinth shadow, and gleaming melting pocket watch.
  savantDali:
    `<path class="savant-art-ground" fill="#c99558" d="M0 0h48v48H0z"/>` +
    `<path class="savant-art-ground" fill="#6e93a4" d="M0 0h48v14H0z"/>` +
    `<path class="savant-art-ground" fill="#a87b4b" d="M28 14 L38 10 L48 13 L48 16 L26 16 Z"/>` +
    `<path fill="#3b2d20" d="M0 24 L31 19 L48 21 L30 25 L23 48 L0 48 Z"/>` +
    `<path fill="#5a4632" d="M0 24 L31 19 L28 24 L0 29 Z"/>` +
    `<circle cx="24.5" cy="11.5" r="2.2" fill="none" stroke="#e5c377" stroke-width="1.2"/>` +
    `<rect x="23.3" y="12.8" width="2.4" height="2.4" rx="0.6" fill="#d4a84f"/>` +
    `<path fill="#e3c67d" stroke="#534025" stroke-width="1.2" d="M11 18c4-6 17-5 21 1 3 6-4 9-1 17 3 8-6 10-10 3-3-5 1-11-4-12-8-1-10-4-6-9z"/>` +
    `<path fill="#f5ebd2" stroke="#9e8452" stroke-width="0.9" d="M13.5 19.2c3.2-4.2 13.4-3.6 16.2 1 2.2 4.6-3.2 7.2-.8 13.6 2 5.4-4.2 6.8-7 2.2-2.4-4 .8-9.2-3.4-10.2-6-.8-7.4-3-5-6.6z"/>` +
    `<path fill="none" stroke="#3c3124" stroke-width="1.3" stroke-linecap="round" d="M21 21.5 L26.2 23.2 M21 21.5 L17.6 23.8 M24.6 32.5 L25.6 37"/>` +
    `<circle cx="21" cy="21.5" r="1.4" fill="#3c3124"/>` +
    `<path fill="none" stroke="#7d694c" stroke-width="1" d="M21 17v1.6 M27 20.5l-1.4.8 M15.5 21.5l1.4.5"/>`,

  // Escher: Mathematically crisp three-beam Penrose impossible triangle with engraved endless staircase steps.
  savantEscher:
    `<path class="savant-art-ground" fill="#1e2f40" d="M0 0h48v48H0z"/>` +
    // Subtle isometric blueprint diamond behind the tribar
    `<polygon points="24,3 44,39 4,39" fill="none" stroke="#8fb8d8" stroke-width="0.6" opacity="0.24"/>` +
    // Beam 1 (Sunlit warm plaster): rises up left outer edge and folds into top-right inner corner
    `<path fill="#f5ecd6" stroke="#25323d" stroke-width="1" stroke-linejoin="round" d="M6.5 36.5 L21 8.5 L27 8.5 L15.5 31 L27 31 L24 36.5 Z"/>` +
    // Beam 2 (Cool cerulean slate): descends down right outer edge and folds into bottom-left inner lip
    `<path fill="#8eb4ca" stroke="#25323d" stroke-width="1" stroke-linejoin="round" d="M21 8.5 L27 8.5 L41.5 36.5 L35.5 36.5 L24 14.5 L18.2 25.5 L15.2 20 Z"/>` +
    // Beam 3 (Deep Prussian slate): spans bottom outer edge and folds up the left inner wall
    `<path fill="#47667d" stroke="#1b2630" stroke-width="1" stroke-linejoin="round" d="M6.5 36.5 L9.5 42 L38.5 42 L41.5 36.5 L15.5 36.5 L21.2 25.5 L24.2 31 L15.5 31 Z"/>` +
    // Crisp architectural staircase treads carved along the sunlit left beam
    `<path stroke="#6c6252" stroke-width="1" fill="none" d="M10.5 30.5 L15.2 30.5 M12.8 26 L17.5 26 M15.1 21.5 L19.8 21.5 M17.4 17 L22.1 17 M19.7 12.5 L24.4 12.5"/>` +
    // Subtle luminous edge catchlights on the impossible bevels
    `<path stroke="#ffffff" stroke-width="0.7" opacity="0.55" fill="none" d="M7.8 36 L21.5 9.5 M26.5 9.5 L40.2 36"/>`,

  // de Chirico: Metaphysical piazza arcade with raking afternoon shadows & solitary white statue.
  savantChirico:
    `<path class="savant-art-ground" fill="#6f8d84" d="M0 0h48v48H0z"/>` +
    `<path class="savant-art-ground" fill="#d9a65e" d="M0 27h48v21H0z"/>` +
    `<path fill="#382f26" d="M0 41 L32 28 L48 31 L20 48 L0 48 Z"/>` +
    `<path fill="#ead4a4" stroke="#6c593c" stroke-width="0.8" d="M0 8 L37 20 L37 31 L0 42 Z"/>` +
    `<path fill="#c4a672" d="M0 8 L37 20 L37 22.5 L0 11.5 Z"/>` +
    `<path fill="#3c3228" d="M4 40V23.5q3.5-9.5 7.5-1.5v15.5zm12-4V25q2.5-7 5.5-1.5v10.5zm8.5-3V25.5q2-5.5 4-1.2v8zm7-2.2V26.2q1.2-3.5 2.8-.8v5z"/>` +
    `<ellipse cx="38" cy="40.5" rx="6.5" ry="1.4" fill="#382f26" opacity="0.65"/>` +
    `<rect x="36.2" y="34.5" width="3.6" height="5.5" fill="#f3ead8" stroke="#6c593c" stroke-width="0.6"/>` +
    `<circle cx="38" cy="32.8" r="1.6" fill="#f3ead8" stroke="#6c593c" stroke-width="0.6"/>`,

  // Miró: Abstract Joan Miró biomorphic-geometric black tuxedo cat — offset white triangles, hypnotic white & green eyes, and calligraphic constellation lines.
  savantMiro:
    // Warm surrealist parchment canvas ground (fades to transparent on top vitrine cards)
    `<path class="savant-art-ground" fill="#e8d4af" d="M0 0h48v48H0z"/>` +
    // Joan Miró celestial constellation geometry (vermilion orb, cobalt disc, gold crescent, ink star & sweeping filament)
    `<circle cx="8" cy="10.5" r="3.4" fill="#bc3d32"/>` +
    `<circle cx="40.5" cy="9.5" r="2.7" fill="#3c6788"/>` +
    `<circle cx="38.5" cy="17" r="1.4" fill="#e3b548"/>` +
    `<path d="M5 18 Q24 2 43 15" fill="none" stroke="#18191f" stroke-width="0.9" opacity="0.62"/>` +
    `<path d="M6.5 23 L10.5 27 M10.5 23 L6.5 27 M8.5 22 L8.5 28" stroke="#18191f" stroke-width="0.95" stroke-linecap="round"/>` +
    // Sweeping calligraphic black tail curling upward with an abstract white triangle flag
    `<path d="M31 41 C40.5 42, 44.5 34, 41 25.5 C39.6 22.2, 36.2 22.8, 37.5 26" fill="none" stroke="#121318" stroke-width="2.6" stroke-linecap="round"/>` +
    `<polygon points="36.2,21.8 43.2,24.4 36.8,28.2" fill="#ffffff" stroke="#121318" stroke-width="0.9" stroke-linejoin="round"/>` +
    // Sculptural asymmetrical black tuxedo torso (Miró biomorphic-cubist silhouette)
    `<path d="M12 46 L16.2 30.5 Q24 28 32.5 31.2 L35.8 46 Z" fill="#121318" stroke="#f5efe3" stroke-width="0.85" stroke-linejoin="round"/>` +
    // Bold angular white tuxedo triangles slicing the torso
    `<polygon points="18.2,31.2 30.4,32.2 22.6,45.2" fill="#ffffff"/>` +
    `<polygon points="13.2,41.5 18.6,36.2 17.8,44.2" fill="#ffffff"/>` +
    `<polygon points="30.2,38.4 34.8,35.6 34.4,42.8" fill="#ffffff" opacity="0.95"/>` +
    // Offset, angular abstract triangular ears with sharp white inner triangles
    `<polygon points="12.4,21.2 9.8,6.8 21.8,13.6" fill="#121318" stroke="#f5efe3" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<polygon points="13.6,18.2 12.2,10.6 19,14.4" fill="#ffffff"/>` +
    `<polygon points="34.8,20.2 36.6,8.2 26.6,14.2" fill="#121318" stroke="#f5efe3" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<polygon points="33.4,17.8 34.4,11.6 28.8,14.8" fill="#ffffff"/>` +
    // Asymmetrical biomorphic black cat head tilted playfully
    `<path d="M12.2 21.8 C11.4 13.8, 22 11.4, 29.8 13.6 C35.8 15.2, 37.2 22.4, 34.2 27.8 C31.2 32.8, 21.4 33.4, 15.6 29.6 C13 27.8, 12.4 25, 12.2 21.8 Z" fill="#121318" stroke="#f5efe3" stroke-width="0.9"/>` +
    // Diagonal cubist-surrealist white tuxedo face triangle & forehead wedge
    `<polygon points="24.2,17.2 15.4,30.2 31.4,29.6" fill="#ffffff"/>` +
    `<polygon points="23.2,13.2 21.2,16.8 25.8,16.2" fill="#ffffff"/>` +
    // Hypnotic asymmetrical Miró WHITE & GREEN eyes (large left eye + slightly higher geometric right eye)
    `<circle cx="18.2" cy="21.4" r="3.6" fill="#ffffff" stroke="#121318" stroke-width="0.8"/>` +
    `<circle cx="18.5" cy="21.5" r="2.3" fill="#3eb858"/>` +
    `<path d="M16.9 22.3 A1.9 1.9 0 0 0 20.1 22.3 A1.5 1.1 0 0 1 16.9 22.3 Z" fill="#92f29e"/>` +
    `<ellipse cx="18.5" cy="21.5" rx="0.72" ry="1.9" fill="#0d0e12"/>` +
    `<circle cx="17.4" cy="20.4" r="0.8" fill="#ffffff"/>` +
    `<ellipse cx="29.4" cy="20.2" rx="3.3" ry="2.7" transform="rotate(-12 29.4 20.2)" fill="#ffffff" stroke="#121318" stroke-width="0.8"/>` +
    `<circle cx="29.2" cy="20.3" r="1.95" fill="#3eb858"/>` +
    `<path d="M27.8 21 A1.6 1.6 0 0 0 30.6 21 A1.3 0.9 0 0 1 27.8 21 Z" fill="#92f29e"/>` +
    `<ellipse cx="29.2" cy="20.3" rx="0.65" ry="1.65" fill="#0d0e12"/>` +
    `<circle cx="28.3" cy="19.4" r="0.7" fill="#ffffff"/>` +
    // Minimalist Miró red-terracotta triangular nose & calligraphic whisker arcs
    `<polygon points="22.4,25.2 25.8,24.8 24,27.2" fill="#bc3d32"/>` +
    `<path d="M21 28.4 L27.2 27.8" stroke="#121318" stroke-width="1" stroke-linecap="round"/>` +
    `<path d="M13.5 25.6 Q8.5 24.4 5.2 26.2 M14.2 28.2 Q9.5 29.5 6.8 32" fill="none" stroke="#121318" stroke-width="0.95" stroke-linecap="round"/>` +
    `<path d="M34.2 24.4 Q39 22.5 42.6 24.2 M33.6 27.2 Q38.5 28.2 41.2 30.6" fill="none" stroke="#121318" stroke-width="0.95" stroke-linecap="round"/>` +
    `<circle cx="5.2" cy="26.2" r="0.9" fill="#bc3d32"/><circle cx="42.6" cy="24.2" r="0.9" fill="#3c6788"/>`,

  // Möbius: Sculpted 3D filled two-faced Möbius ribbon (cerulean sky & terracotta earth) with continuous antique-gilt edges & riding PLÖNK chip.
  savantMobius:
    `<path class="savant-art-ground" fill="#1d2733" d="M0 0h48v48H0z"/>` +
    // Subtle brass celestial rings behind the strip
    `<circle cx="24" cy="24" r="18" fill="none" stroke="#d6b873" stroke-width="0.6" stroke-dasharray="2 3" opacity="0.35"/>` +
    // Back pass (shaded underside of the loop receding behind the center twist)
    `<path fill="#274b6e" stroke="#b8944c" stroke-width="1" d="M6 25 C6 13, 17 11, 24 20 L24 27 C17 19, 12 20, 12 26 Z"/>` +
    `<path fill="#8a3c25" stroke="#b8944c" stroke-width="1" d="M42 23 C42 35, 31 37, 24 28 L24 21 C31 29, 36 28, 36 22 Z"/>` +
    // Front swept cerulean-sky ribbon curving from left loop up through the half-twist
    `<path fill="#5291c9" stroke="#f5dfa0" stroke-width="1.15" stroke-linejoin="round" d="M6 25 C6 36, 17 37, 25 26 C31 18, 36 16, 42 23 C42 14, 32 11, 24 20 C17 28, 12 30, 6 25 Z"/>` +
    // Specular sky highlight along the cerulean ribbon crest
    `<path d="M9 30 C13 33, 19 31, 25 24" fill="none" stroke="#b5daf7" stroke-width="1.2" stroke-linecap="round" opacity="0.72"/>` +
    // Front swept terracotta-earth ribbon emerging from the half-twist around the right loop
    `<path fill="#c85f3c" stroke="#f5dfa0" stroke-width="1.15" stroke-linejoin="round" d="M42 23 C42 14, 31 12, 23 22 C17 29, 12 31, 6 25 C6 34, 16 36, 24 28 C31 20, 36 18, 42 23 Z" opacity="0.92"/>` +
    // Sculpted twist-crossing highlight so the half-twist reads cleanly in 3D
    `<path fill="#5291c9" stroke="#f5dfa0" stroke-width="1.1" d="M6 25 C6 35, 16.5 36.5, 24.5 26.5 L21.5 21.5 C15.5 29, 10.5 30, 6 25 Z"/>` +
    `<path d="M27 22 C32 17.5, 37 17, 39.5 20.5" fill="none" stroke="#f4b393" stroke-width="1.1" stroke-linecap="round" opacity="0.78"/>` +
    // Tiny gleaming gilt PLÖNK chip riding the top crest of the band
    `<circle cx="24" cy="14" r="3.4" fill="#437bb3" stroke="#f5dfa0" stroke-width="1.1"/>` +
    `<circle cx="24" cy="14" r="1.15" fill="#eef6ff"/>`,

  // Euclid: Oliver Byrne isometric Cube (Gold top, Cobalt left, Vermilion right) with compass halo & proof diagonal.
  savantEuclid:
    `<path class="savant-art-ground" fill="#e9dfc7" d="M0 0h48v48H0z"/>` +
    `<circle cx="24" cy="24" r="20" fill="none" stroke="${INK}" stroke-width="0.85" stroke-dasharray="2.2 1.8" opacity="0.62"/>` +
    `<polygon points="24,6 40,15 24,24 8,15" fill="${GOLD}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<polygon points="8,15 24,24 24,42 8,33" fill="${COBALT}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<polygon points="40,15 24,24 24,42 40,33" fill="${VERMILION}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<line x1="8" y1="15" x2="40" y2="33" stroke="${PAPER}" stroke-width="1" stroke-dasharray="2.2 1.8"/>` +
    `<circle cx="24" cy="24" r="2.2" fill="${PAPER}" stroke="${INK}" stroke-width="0.95"/>`,

  // Francis Galton: Actual Galton Board (quincunx hopper, staggered brass pegs, bell-curve bead bins & normal curve).
  savantGalton:
    `<path class="savant-art-ground" fill="#e9dfc7" d="M0 0h48v48H0z"/>` +
    `<rect x="6" y="4" width="36" height="40" rx="3" fill="${PAPER}" stroke="${INK}" stroke-width="1.3"/>` +
    `<path d="M16 4 L21.5 10.5 L26.5 10.5 L32 4" fill="${GOLD}" fill-opacity="0.38" stroke="${INK}" stroke-width="1"/>` +
    `<circle cx="24" cy="9" r="1.8" fill="${COBALT}"/>` +
    `<g fill="${INK}">` +
    `<circle cx="24" cy="14.5" r="1.15"/>` +
    `<circle cx="19.5" cy="18.5" r="1.15"/><circle cx="28.5" cy="18.5" r="1.15"/>` +
    `<circle cx="15" cy="22.5" r="1.15"/><circle cx="24" cy="22.5" r="1.15"/><circle cx="33" cy="22.5" r="1.15"/>` +
    `<circle cx="11.5" cy="26.5" r="1.15"/><circle cx="19.5" cy="26.5" r="1.15"/><circle cx="28.5" cy="26.5" r="1.15"/><circle cx="36.5" cy="26.5" r="1.15"/>` +
    `</g>` +
    `<rect x="9" y="39" width="4" height="5" fill="${COBALT}" stroke="${INK}" stroke-width="0.65"/>` +
    `<rect x="14.2" y="35" width="4" height="9" fill="${COBALT}" stroke="${INK}" stroke-width="0.65"/>` +
    `<rect x="19.4" y="30" width="4" height="14" fill="${GOLD}" stroke="${INK}" stroke-width="0.65"/>` +
    `<rect x="24.6" y="30" width="4" height="14" fill="${GOLD}" stroke="${INK}" stroke-width="0.65"/>` +
    `<rect x="29.8" y="35" width="4" height="9" fill="${VERMILION}" stroke="${INK}" stroke-width="0.65"/>` +
    `<rect x="35" y="39" width="4" height="5" fill="${VERMILION}" stroke="${INK}" stroke-width="0.65"/>` +
    `<path d="M8.5 40.5 C14 39.5, 18.5 28.5, 24 28.5 C29.5 28.5, 34 39.5, 39.5 40.5" fill="none" stroke="${VERMILION}" stroke-width="1.35"/>`,
} satisfies Record<SavantId, string>;

export function hasSavantProfile(id: WorkshopItem): id is SavantId {
  return Object.hasOwn(SAVANT_ART, id);
}

export function savantPortrait(id: SavantId): SVGSVGElement {
  const portrait = picture(PORTRAITS[id]());
  portrait.classList.add('savant-portrait');
  return portrait;
}

const SVG = 'http://www.w3.org/2000/svg';
const cache = new Map<WorkshopItem, SVGSVGElement>();

function picture(markup: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('class', 'item-art');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('font-family', "'Alegreya Sans', 'Trebuchet MS', sans-serif");
  svg.innerHTML = markup;
  return svg;
}

/** The picture for an item, as an inline SVG sized by CSS (`.item-art`). */
export function itemArt(id: WorkshopItem): SVGSVGElement {
  let template = cache.get(id);
  if (!template) {
    template = picture(itemArtMarkup(id));
    cache.set(id, template);
  }
  return template.cloneNode(true) as SVGSVGElement;
}

/** Every item's picture as markup, for checks and contact sheets. */
export function itemArtMarkup(id: WorkshopItem): string {
  return hasSavantProfile(id) ? SAVANT_ART[id] : ART[id]();
}
