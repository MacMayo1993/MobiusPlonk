import type { DiscId, PartId, RelicId, StampId } from '../core/index.ts';

export type WorkshopItem = PartId | RelicId | DiscId | StampId;

/**
 * Pictures of what each workshop item does, drawn from the board's own pieces: brass pegs (a
 * part's peg carries its jewel in the colour it has on the board), cobalt and vermilion discs,
 * the seam rails, the slabs and the drop meter. Dotted lines are a disc's path; solid arrows
 * are a kick, a pull or a payout. Flat colour and ink, no gradients or glows (the interface's
 * style guide), on a 48-unit square, and bold enough to read at 20 px in the relic tray.
 */

const INK = '#23211c';
const PAPER = '#fffdf8';
const BRASS = '#c19f66';
const COBALT = '#437bb3';
const VERMILION = '#b85637';
const MONEY = '#48702f';
const GOLD = '#dfb459';
const HOLE = '#14131a';
const ENAMEL = '#efe7d6';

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
  oneSidedPeg: VERMILION,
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
  quotientPeg: '#65ba8d',
  jackpotPeg: '#5d90d2',
  shadowPeg: '#3a3a48',
};

type Face = 0 | 1;
const FACE = [COBALT, VERMILION] as const;
const n = (v: number): string => String(Math.round(v * 100) / 100);

// Pieces -------------------------------------------------------------------------------------

/** A plain brass peg. */
const peg = (x: number, y: number, r = 3.6, fill = BRASS): string =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" stroke="${INK}" stroke-width="1.5"/>`;

/** A part's peg: a brass cap with its jewel. */
const part = (id: PartId, x: number, y: number, r = 6.4): string =>
  peg(x, y, r) +
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.56)}" fill="${PART_JEWELS[id]}" stroke="${INK}" stroke-width="1.2"/>`;

/** A disc: a face colour (or any fill) with the chip's printed ring. */
const disc = (x: number, y: number, face: Face | string, r = 5.6): string =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${typeof face === 'string' ? face : FACE[face]}" stroke="${INK}" stroke-width="1.5"/>` +
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.5)}" fill="none" stroke="${PAPER}" stroke-width="1.3"/>`;

/** A disc split down the middle, cobalt on the left and vermilion on the right. */
const halfDisc = (x: number, y: number, r = 6): string =>
  `<path d="M${n(x)} ${n(y - r)}A${n(r)} ${n(r)} 0 0 0 ${n(x)} ${n(y + r)}Z" fill="${COBALT}"/>` +
  `<path d="M${n(x)} ${n(y - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + r)}Z" fill="${VERMILION}"/>` +
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${INK}" stroke-width="1.5"/>`;

/** A coin of cash. */
const coin = (x: number, y: number, r = 4.6): string =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${MONEY}" stroke="${INK}" stroke-width="1.4"/>` +
  `<text x="${n(x)}" y="${n(y + r * 0.6)}" font-size="${n(r * 1.7)}" font-weight="900" text-anchor="middle" fill="${PAPER}">$</text>`;

/** A rail at the board's edge: the seam, cobalt on the board's side and vermilion beyond. */
const rail = (x: number, top = 5, bottom = 43): string =>
  `<rect x="${n(x)}" y="${n(top)}" width="3" height="${n(bottom - top)}" fill="${COBALT}"/>` +
  `<rect x="${n(x + 3)}" y="${n(top)}" width="3" height="${n(bottom - top)}" fill="${VERMILION}"/>` +
  `<rect x="${n(x)}" y="${n(top)}" width="6" height="${n(bottom - top)}" rx="1.5" fill="none" stroke="${INK}" stroke-width="1.5"/>`;

/** A landing slab, its colour strip on the edge a disc comes in by. */
const slab = (x: number, y: number, w: number, h: number, strip = BRASS, lit = false): string =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="1.5" fill="${lit ? '#e9d394' : PAPER}" stroke="${INK}" stroke-width="1.4"/>` +
  `<rect x="${n(x + 1.2)}" y="${n(y + 1.2)}" width="${n(w - 2.4)}" height="2" fill="${strip}"/>`;

/** The drop meter's strip. */
const meter = (y: number, h = 9): string =>
  `<rect x="4" y="${n(y)}" width="40" height="${n(h)}" rx="2" fill="${PAPER}" stroke="${INK}" stroke-width="1.5"/>` +
  [12, 20, 28, 36]
    .map(
      (x) =>
        `<path d="M${x} ${n(y + h - 2.6)}V${n(y + h - 0.8)}" stroke="${INK}" stroke-width="1"/>`,
    )
    .join('');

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

// Items --------------------------------------------------------------------------------------

const ART: Record<WorkshopItem, () => string> = {
  // Parts: what the peg does when a disc meets it.
  mint: () =>
    trail('M8 3L11 9') +
    disc(12, 14, 0) +
    part('mint', 19, 28) +
    arc(19, 28, 11, -60, -20, INK, 1.6) +
    coin(35, 14) +
    coin(40, 27),

  furnace: () =>
    disc(24, 11, 1) +
    peg(7, 33) +
    peg(41, 33) +
    arc(24, 28, 10.5, 150, 200, PART_JEWELS.furnace, 2.2) +
    arc(24, 28, 15, 155, 195, PART_JEWELS.furnace, 1.6) +
    arc(24, 28, 10.5, -20, 30, PART_JEWELS.furnace, 2.2) +
    arc(24, 28, 15, -15, 25, PART_JEWELS.furnace, 1.6) +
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
    trail('M24 2V8') +
    peg(24, 17, 6.6) +
    `<path d="M24 13.4L28 20.2H20Z" fill="${PART_JEWELS.splitterPrism}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>` +
    trail('M19 23L13 31') +
    trail('M29 23L35 31') +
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
    trail('M14 9L34 39') +
    disc(12, 7, 0, 5) +
    `<circle cx="24" cy="24" r="8.4" fill="none" stroke="${INK}" stroke-width="5"/><circle cx="24" cy="24" r="8.4" fill="none" stroke="${PART_JEWELS.inverterGate}" stroke-width="2.6"/>` +
    turnArrow(24, 24, 13.5, -70, 20) +
    disc(36, 41, 1, 5),

  oneSidedPeg: () =>
    trail('M14 3V35') +
    `<circle cx="16" cy="22" r="7" fill="none" stroke="${INK}" stroke-width="5.2"/><circle cx="16" cy="22" r="7" fill="none" stroke="${VERMILION}" stroke-width="2.8"/>` +
    disc(14, 41, 0) +
    trail('M38 3L28 14') +
    arrow(27, 18, 34, 22, 40, 30, VERMILION) +
    disc(38, 7, 1, 4.6),

  chainBell: () =>
    `<circle cx="24" cy="24" r="10.6" fill="none" stroke="${PART_JEWELS.chainBell}" stroke-width="2.6"/>` +
    `<circle cx="24" cy="24" r="10.6" fill="none" stroke="${INK}" stroke-width="0.8" stroke-dasharray="2 2"/>` +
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
    trail('M13 11Q24 4 35 11'),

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
    trail('M19 30H25') +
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
    trail('M14 17L20 24') +
    trail('M27 26L36 22') +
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
    part('abacusPeg', 37, 33) +
    label(37, 16, '+3n', COBALT, 10),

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
    trail('M9 18L11 25'),

  plumbBob: () =>
    `<path d="M14 2V26" stroke="${INK}" stroke-width="1.4"/>` +
    `<path d="M14 26L9 32L14 42L19 32Z" fill="${PART_JEWELS.plumbBob}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>` +
    trail('M33 4V24') +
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
    `<path d="M16 15L20 20M32 15L28 20M16 33L20 28M32 33L28 28" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>` +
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
    trail('M8 46L12 36L18 32L24 22L28 18') +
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
    trail('M30 8L33 15') +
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
    arc(11, 24, 10, -40, 40, PART_JEWELS.echoChamber, 2.2) +
    arc(11, 24, 15, -35, 35, PART_JEWELS.echoChamber, 1.8) +
    arc(11, 24, 20, -30, 30, PART_JEWELS.echoChamber, 1.4) +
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
    trail('M24 13V19') +
    `<path d="M9 21H39L35 41Q34 44 31 44H17Q14 44 13 41Z" fill="${PART_JEWELS.crucible}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path d="M11 26Q24 31 37 26" fill="none" stroke="${GOLD}" stroke-width="2.2"/>` +
    label(24, 39, '+12/$', PAPER, 8),

  sugarPeg: () =>
    `<rect x="9" y="10" width="18" height="18" rx="3" fill="${PART_JEWELS.sugarPeg}" stroke="${INK}" stroke-width="1.5"/>` +
    `<path d="M13 28V33M19 28V36M24 28V31" stroke="${PART_JEWELS.sugarPeg}" stroke-width="2.4" stroke-linecap="round"/>` +
    label(36, 18, '120', COBALT, 10) +
    label(36, 31, '105', COBALT, 9) +
    label(36, 43, '90', COBALT, 8),

  tollPeg: () =>
    part('tollPeg', 14, 24) +
    coin(36, 14, 5.4) +
    coin(36, 30, 5.4) +
    label(14, 44, '−20', COBALT, 11),

  twoFacedPeg: () =>
    halfDisc(17, 18, 9) + part('twoFacedPeg', 33, 32) + label(14, 42, '×4', INK, 10),

  wormholePair: () =>
    part('wormholePair', 8, 30, 5.6) +
    part('wormholePair', 40, 30, 5.6) +
    `<path d="M8 22Q24 0 40 22" fill="none" stroke="${PART_JEWELS.wormholePair}" stroke-width="2.4" stroke-dasharray="3 2"/>` +
    head(40, 23, 0.4, 1, PART_JEWELS.wormholePair) +
    `<path d="M24 4V44" stroke="${INK}" stroke-width="1" stroke-dasharray="2 3"/>` +
    disc(8, 43, 0, 4) +
    disc(40, 43, 0, 4),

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
    trail('M16 18L22 24') +
    part('shadowPeg', 26, 29) +
    label(38, 18, '×2', VERMILION, 13),

  // Relics: rules that change how drops play.
  twistedRibbon: () =>
    `<path d="M3 13C14 13 18 18 24 24C18 30 14 35 3 35Z" fill="${COBALT}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path d="M45 13C34 13 30 18 24 24C30 30 34 35 45 35Z" fill="${VERMILION}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>` +
    trail('M9 6Q24 0 39 6') +
    label(24, 46, '+0.6', VERMILION, 11),

  twinHopper: () =>
    `<path d="M8 3H40L32 11H16Z" fill="${BRASS}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>` +
    disc(16, 19, 0) +
    disc(32, 19, 0) +
    trail('M16 28V44') +
    trail('M32 28V44'),

  brassResonance: () =>
    trail('M8 13L18 13L28 13L36 20L28 28L18 34') +
    [
      [8, 13],
      [18, 13],
      [28, 13],
      [36, 21],
      [28, 28],
    ]
      .map(([x, y]) => peg(x!, y!, 3.4))
      .join('') +
    burst(14, 36, 8.6, 12, VERMILION, 8, Math.PI / 8) +
    peg(14, 36, 6, VERMILION) +
    label(14, 39.6, '6', PAPER, 9),

  polarityPolish: () =>
    peg(24, 30, 7) +
    `<path d="M33 9L34.6 13.4L39 15L34.6 16.6L33 21L31.4 16.6L27 15L31.4 13.4Z" fill="${GOLD}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>` +
    disc(8, 19, 0) +
    disc(40, 31, 1) +
    `<path d="M13 23.5L16 26M12 26.4L14.6 28.4M15.6 21.2L17.8 23.8" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="M33 30.5H35.6M33.4 27L35.4 28.4M33.4 34L35.4 32.6" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/>`,

  pocketMagnet: () =>
    slab(6, 3, 24, 11, VERMILION) +
    trail('M18 44V28') +
    arrow(18, 27, 18, 27, 18, 21, VERMILION, 2.4) +
    disc(18, 33, 1, 5.4) +
    coin(39, 22, 5.6),

  extraToken: () =>
    [5, 13, 21, 29]
      .map((x) => `<rect x="${x}" y="17" width="5.4" height="16" rx="1.4" fill="${INK}"/>`)
      .join('') +
    `<rect x="37" y="17" width="5.4" height="16" rx="1.4" fill="${MONEY}" stroke="${INK}" stroke-width="1.4"/>` +
    `<path d="M39.7 6V13M36.2 9.5H43.2" stroke="${MONEY}" stroke-width="2.6" stroke-linecap="round"/>`,

  steadyHand: () =>
    meter(24) +
    `<rect x="33" y="25.4" width="6" height="6.2" fill="${GOLD}"/>` +
    disc(15, 28.5, 0, 5) +
    `<path d="M6 17Q15 11 24 17" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-dasharray="0.1 5"/>` +
    head(26, 18.4, 1.4, 1),

  gildedNotch: () =>
    meter(24) +
    `<rect x="15" y="25.4" width="18" height="6.2" fill="${GOLD}"/>` +
    `<path d="M15 25.4V31.6M33 25.4V31.6" stroke="${INK}" stroke-width="1.2"/>` +
    label(24, 31.8, '+1', INK, 8) +
    straight(22, 15, 10, 15, INK, 2) +
    straight(26, 15, 38, 15, INK, 2),

  groundingStrap: () =>
    rail(21) +
    disc(9, 24, HOLE, 6) +
    `<circle cx="9" cy="24" r="6" fill="none" stroke="#8b262f" stroke-width="1.6"/>` +
    straight(4, 36, 18, 36, INK, 2) +
    disc(38, 22, 0, 6) +
    `<path d="M33 31.5L35 30.5L35.6 33ZM39.6 33.4L42 32.4L41.6 35ZM36.6 38L38.8 37.4L38 39.8Z" fill="${HOLE}" stroke="${HOLE}" stroke-width="1" stroke-linejoin="round"/>`,

  lookingGlass: () =>
    `<path d="M24 3V45" stroke="${INK}" stroke-width="1.4" stroke-dasharray="3 2.4"/>` +
    [3, 10, 17, 25, 32, 39]
      .map((x, i) => slab(x, 31, 6.4, 11, i === 4 ? GOLD : BRASS, i === 4))
      .join('') +
    `<circle cx="13.2" cy="23" r="4.4" fill="none" stroke="${INK}" stroke-width="1.4" stroke-dasharray="2 1.8"/>` +
    disc(35.2, 23, 0, 4.4) +
    arrow(15, 14, 24, 6, 33, 14),

  fullHouse: () =>
    [3, 10, 17, 25, 32, 39]
      .map((x, i) => slab(x, 28, 6.4, 12, i === 2 || i === 4 ? BRASS : GOLD, i !== 2 && i !== 4))
      .join('') +
    [6.2, 13.2, 35.2, 42.2]
      .map(
        (x) =>
          `<path d="M${x - 2} 34.4L${x - 0.4} 36.2L${x + 2.4} 32.6" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
      )
      .join('') +
    coin(24, 13, 6.4),

  bookends: () =>
    [4, 18, 32].map((x) => slab(x, 2, 12, 8, VERMILION)).join('') +
    [4, 18, 32].map((x) => slab(x, 38, 12, 8, COBALT)).join('') +
    peg(24, 24) +
    trail('M20 22L15 19') +
    trail('M28 26L33 29') +
    disc(12, 17, 1, 4.8) +
    disc(36, 31, 0, 4.8),

  // Discs: loaded into the next drop.
  seamTwin: () =>
    trail('M24 35V25L12 12M24 25L36 12') +
    disc(24, 38, 0, 6) +
    disc(12, 10, 1, 7) +
    disc(36, 10, 1, 7),
  switchback: () => trail('M36 6L10 23L37 40') + disc(11, 23, 0, 7) + disc(37, 40, 1, 5),
  honeycomb: () =>
    [
      [16, 15],
      [31, 15],
      [9, 28],
      [24, 28],
      [39, 28],
      [16, 41],
    ]
      .map(([x, y]) => peg(x!, y!, 5))
      .join(''),
  deadeye: () =>
    disc(24, 24, 0, 16) +
    `<circle cx="24" cy="24" r="9" fill="none" stroke="${PAPER}" stroke-width="2"/><circle cx="24" cy="24" r="3" fill="${PAPER}"/>`,
  carbonCopy: () =>
    peg(10, 10, 4.4) +
    `<path d="M16.4 8.6L19 7.4M16 12.6L18.8 13.6M13.4 4.6L14.8 2.4" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>` +
    trail('M14 15L19 20') +
    `<circle cx="30" cy="30" r="7" fill="none" stroke="${INK}" stroke-width="1.5" stroke-dasharray="2.4 2"/>` +
    disc(25, 25, 0, 7) +
    slab(30, 40, 16, 7, GOLD),

  flywheel: () =>
    [
      [7, 9, 7],
      [7, 22, 12],
      [7, 35, 18],
    ]
      .map(
        ([x, y, length]) =>
          peg(x!, y!, 3.6) + straight(x! + 6, y!, x! + 6 + length!, y!, COBALT, 2.4),
      )
      .join('') +
    `<circle cx="38" cy="36" r="8.4" fill="${COBALT}" stroke="${INK}" stroke-width="1.5"/>` +
    [30, 150, 270]
      .map((a) => {
        const r = (a * Math.PI) / 180;
        return `<path d="M38 36L${n(38 + Math.cos(r) * 6.4)} ${n(36 + Math.sin(r) * 6.4)}" stroke="${PAPER}" stroke-width="2" stroke-linecap="round"/>`;
      })
      .join('') +
    `<circle cx="38" cy="36" r="1.9" fill="${PAPER}"/>`,

  washer: () =>
    trail('M24 2V12') +
    trail('M24 36V46') +
    `<circle cx="24" cy="24" r="10.5" fill="${COBALT}" stroke="${INK}" stroke-width="1.5"/>` +
    `<circle cx="24" cy="24" r="5.4" fill="${ENAMEL}" stroke="${INK}" stroke-width="1.5"/>` +
    peg(24, 24, 3.2),

  loadedDie: () =>
    peg(14, 16) +
    peg(30, 26) +
    trail('M5 3L11 12M18 17L26 22M33 30L36 34') +
    `<rect x="30" y="33" width="15" height="13" rx="3" fill="${COBALT}" stroke="${INK}" stroke-width="1.5"/>` +
    [
      [34, 37],
      [41, 37],
      [37.5, 39.5],
      [34, 42],
      [41, 42],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="${PAPER}"/>`)
      .join('') +
    `<rect x="2" y="23" width="9" height="9" rx="2" fill="${COBALT}" stroke="${INK}" stroke-width="1.4"/><circle cx="6.5" cy="27.5" r="1.4" fill="${PAPER}"/>`,

  // Stamps: a washer struck round a pin's foot, in its metal, and what it adds.
  foil: () => stamped('#c8d6e8') + label(24, 44, '+30', COBALT, 11),
  lacquer: () => stamped('#a95448') + label(24, 44, '+0.4', VERMILION, 11),
  gilt: () => stamped('#e5c37b') + label(24, 44, '×1.25', INK, 10),
  goldLeaf: () => stamped('#cda966') + label(24, 44, '+$1', MONEY, 11),
  echoSeal: () =>
    stamped('#887cd3') +
    arc(24, 20, 17, 200, 250, '#887cd3', 1.8) +
    arc(24, 20, 17, 290, 340, '#887cd3', 1.8) +
    label(24, 44, '×2', INK, 11),
  // Steel pays when nothing touches it: a disc's path passing it by.
  steel: () => stamped('#7c8590') + trail('M6 2L10 36') + label(24, 44, '×1.2', INK, 10),

  // Savant Master Portraits (48×48 stylized surrealist Joker-card portraits).
  savantMagritte: () =>
    `<ellipse cx="11" cy="18" rx="9" ry="4" fill="${PAPER}" opacity="0.72"/>` +
    `<ellipse cx="38" cy="15" rx="8" ry="3.5" fill="${PAPER}" opacity="0.66"/>` +
    `<path d="M7 48 L11 33 Q24 29 37 33 L41 48 Z" fill="#17181c" stroke="${BRASS}" stroke-width="1"/>` +
    `<polygon points="19,32 24,44 29,32" fill="${PAPER}"/>` +
    `<polygon points="22.8,34 25.2,34 26,44 24,47 22,44" fill="#9c2d24"/>` +
    `<ellipse cx="24" cy="24" rx="8.5" ry="10" fill="#d9b492"/>` +
    `<path d="M13 17 C13 4, 35 4, 35 17 Z" fill="#141312" stroke="${BRASS}" stroke-width="1"/>` +
    `<ellipse cx="24" cy="17" rx="16" ry="3.4" fill="#100f0e" stroke="#6a5c44" stroke-width="0.9"/>` +
    `<circle cx="24" cy="25.5" r="7.5" fill="${GOLD}" stroke="${PAPER}" stroke-width="1.2"/>` +
    `<circle cx="24" cy="25.5" r="5" fill="${COBALT}" stroke="#f3d68b" stroke-width="0.9"/>` +
    `<circle cx="24" cy="25.5" r="1.8" fill="${PAPER}"/>`,

  savantDali: () =>
    `<circle cx="24" cy="18" r="14" fill="${GOLD}" opacity="0.22"/>` +
    `<path d="M8 48 L12 34 Q24 30 36 34 L40 48 Z" fill="#2a1612" stroke="${BRASS}" stroke-width="1"/>` +
    `<path d="M21 33 L24 42 L27 33 Z" fill="${GOLD}"/>` +
    `<path d="M14 18 C13 7, 35 7, 34 18 C34 29, 30 34, 24 34 C18 34, 14 29, 14 18 Z" fill="#e0b68e"/>` +
    `<path d="M13.5 18 C12.5 5, 35.5 5, 34.5 18 C33 12, 29 10.5, 24 11.5 C19 10.5, 15 12, 13.5 18 Z" fill="#14110f"/>` +
    `<ellipse cx="19.2" cy="20.5" rx="2.6" ry="2" fill="${PAPER}"/><circle cx="19.2" cy="20.5" r="1.2" fill="#14110f"/>` +
    `<ellipse cx="28.8" cy="20.5" rx="2.6" ry="2" fill="${PAPER}"/><circle cx="28.8" cy="20.5" r="1.2" fill="#14110f"/>` +
    `<path d="M24 27 C19 27, 13 26, 8 21 C5.5 18.5, 4 15.5, 3.5 12" fill="none" stroke="#14110f" stroke-width="1.7" stroke-linecap="round"/>` +
    `<path d="M24 27 C29 27, 35 26, 40 21 C42.5 18.5, 44 15.5, 44.5 12" fill="none" stroke="#14110f" stroke-width="1.7" stroke-linecap="round"/>` +
    `<circle cx="3.5" cy="12" r="1" fill="${GOLD}"/><circle cx="44.5" cy="12" r="1" fill="${GOLD}"/>`,

  savantEscher: () =>
    `<polygon points="24,4 38,18 24,32 10,18" fill="none" stroke="#9dc4e4" stroke-width="0.7" opacity="0.4"/>` +
    `<path d="M8 48 L12 34 Q24 30 36 34 L40 48 Z" fill="#2c333b" stroke="#c8d8e8" stroke-width="1"/>` +
    `<path d="M15 16 C15 6, 33 6, 33 16 C33 25, 30 31, 24 33 C18 31, 15 25, 15 16 Z" fill="#dce2e8"/>` +
    `<path d="M16 23 C17 31, 21 35, 24 37 C27 35, 31 31, 32 23 C29 27, 26 28, 24 28 C22 28, 19 27, 16 23 Z" fill="#8d99a6"/>` +
    `<circle cx="20" cy="19" r="1.2" fill="#182028"/><circle cx="28" cy="19" r="1.2" fill="#182028"/>` +
    `<path d="M17 16.5 L22.5 17.5 M25.5 17.5 L31 16.5" stroke="#36424e" stroke-width="1.1"/>` +
    `<circle cx="34" cy="36" r="8.2" fill="${COBALT}" stroke="${PAPER}" stroke-width="1.2"/>` +
    `<path d="M34 27.8 A8.2 8.2 0 0 1 34 44.2 Z" fill="${VERMILION}" opacity="0.82"/>` +
    `<path d="M30 34 Q34 30.5 38 34" fill="none" stroke="${PAPER}" stroke-width="1" opacity="0.8"/>`,

  savantChirico: () =>
    `<path d="M6 40 L6 21 A5.5 5.5 0 0 1 17 21 L17 40" fill="none" stroke="#d5c6ad" stroke-width="1.2" opacity="0.48"/>` +
    `<path d="M31 40 L31 21 A5.5 5.5 0 0 1 42 21 L42 40" fill="none" stroke="#d5c6ad" stroke-width="1.2" opacity="0.48"/>` +
    `<path d="M9 48 L14 34 Q24 30 34 34 L39 48 Z" fill="#d9cbb4" stroke="#85755c" stroke-width="1"/>` +
    `<path d="M24 31 Q30 31.5 34 34 L39 48 L24 48 Z" fill="#2c241e" opacity="0.62"/>` +
    `<ellipse cx="24" cy="21" rx="8.8" ry="11" fill="#efe3ce"/>` +
    `<path d="M24 10 A8.8 11 0 0 1 24 32 Z" fill="#3a2f26" opacity="0.58"/>` +
    `<path d="M14.5 18 C13.5 7, 34.5 7, 33.5 18 C31 12, 27 11, 24 12 C20 11, 16.5 12.5, 14.5 18 Z" fill="#2a221c"/>` +
    `<circle cx="19.6" cy="21" r="1.1" fill="#1e1712"/><circle cx="28.4" cy="21" r="1.1" fill="#1e1712"/>`,

  // Joan Miró with a black-and-white tuxedo cat featuring geometric triangle patterns + white & yellow eyes!
  savantMiro: () =>
    `<circle cx="8" cy="10" r="3" fill="${VERMILION}"/>` +
    `<circle cx="40" cy="9" r="2.6" fill="${COBALT}"/>` +
    `<path d="M10 16 Q24 3 38 14" fill="none" stroke="${GOLD}" stroke-width="0.9" opacity="0.72"/>` +
    `<path d="M6 48 L11 32 Q24 28 37 32 L42 48 Z" fill="#2c3e54" stroke="${GOLD}" stroke-width="1"/>` +
    `<polygon points="20.5,31 24,40 27.5,31" fill="${VERMILION}"/>` +
    `<ellipse cx="22" cy="19" rx="8.8" ry="10" fill="#e6be98"/>` +
    `<path d="M13.6 15 C14 7, 30 7, 30.4 15 C28.4 11.5, 25.2 10.5, 22 10.5 C18.8 10.5, 15.6 11.5, 13.6 15 Z" fill="#d8d4cc"/>` +
    `<circle cx="18.5" cy="18.5" r="1.2" fill="#171412"/><circle cx="25.5" cy="18.5" r="1.2" fill="#171412"/>` +
    `<path d="M19.5 23.5 Q22 25.2 24.5 23.5" fill="none" stroke="#7c4c34" stroke-width="1" stroke-linecap="round"/>` +
    // Tuxedo triangle-patterned cat perched on shoulder with white & yellow eyes
    `<g transform="translate(24,22)">` +
    `<ellipse cx="10" cy="16" rx="7.5" ry="6.5" fill="#111112" stroke="${PAPER}" stroke-width="0.9"/>` +
    `<polygon points="6.5,14 13.5,14 10,22" fill="${PAPER}"/>` +
    `<polygon points="3.5,16.5 6.5,14 7,19" fill="${PAPER}" opacity="0.9"/>` +
    `<circle cx="10" cy="9.5" r="5.4" fill="#111112" stroke="${PAPER}" stroke-width="0.9"/>` +
    `<polygon points="10,6.5 7.4,13 12.6,13" fill="${PAPER}"/>` +
    `<polygon points="5,7.5 5.4,1.8 9,5.5" fill="#111112" stroke="${PAPER}" stroke-width="0.8"/>` +
    `<polygon points="6,6.5 6.2,3.6 8,5.5" fill="${PAPER}"/>` +
    `<polygon points="15,7.5 14.6,1.8 11,5.5" fill="#111112" stroke="${PAPER}" stroke-width="0.8"/>` +
    `<polygon points="14,6.5 13.8,3.6 12,5.5" fill="${PAPER}"/>` +
    `<circle cx="7.7" cy="9.5" r="1.5" fill="#ffffff"/><circle cx="7.7" cy="9.5" r="0.6" fill="#111112"/>` +
    `<circle cx="12.3" cy="9.5" r="1.5" fill="#f7d348"/><circle cx="12.3" cy="9.5" r="0.6" fill="#111112"/>` +
    `</g>`,

  savantMobius: () =>
    `<path d="M6 18 C6 10, 18 10, 24 18 C30 26, 42 26, 42 18 C42 10, 30 10, 24 18" fill="none" stroke="#7cbcf2" stroke-width="2" opacity="0.6"/>` +
    `<path d="M7 48 L12 34 Q24 30 36 34 L41 48 Z" fill="#1e1b18" stroke="${BRASS}" stroke-width="1"/>` +
    `<polygon points="18.5,32.5 24,43 29.5,32.5" fill="${ENAMEL}"/>` +
    `<path d="M21.5 35.5 L26.5 35.5 L24 42 Z" fill="${VERMILION}"/>` +
    `<ellipse cx="24" cy="21" rx="8.4" ry="10.4" fill="#dfd0b8"/>` +
    `<path d="M14.4 18.5 C13.6 6, 34.4 6, 33.6 18.5 C32 12.5, 28.8 11, 24 12 C19.2 11, 16 12.5, 14.4 18.5 Z" fill="#b4aea4"/>` +
    `<circle cx="20" cy="20.5" r="2.8" fill="none" stroke="${GOLD}" stroke-width="1"/>` +
    `<circle cx="28" cy="20.5" r="2.8" fill="none" stroke="${GOLD}" stroke-width="1"/>` +
    `<line x1="22.8" y1="20.5" x2="25.2" y2="20.5" stroke="${GOLD}" stroke-width="0.9"/>` +
    `<circle cx="20" cy="20.5" r="1" fill="#1b1712"/><circle cx="28" cy="20.5" r="1" fill="#1b1712"/>`,
};

/** The reverse of each master card carries an object rather than the artist's portrait. */
const SAVANT_BACKS = {
  savantMagritte: `<path class="savant-art-ground" fill="#7aafcc" d="M0 0h48v48H0z"/><path fill="#b6d3db" d="M0 30q12-5 24-1t24-2v9H0z"/>
    <path fill="#757c79" d="M0 37h48v11H0z"/><ellipse cx="24" cy="40" rx="10" ry="1.5" fill="#505d62"/>
    <path d="M24 16q-3-7 1-11" fill="none" stroke="#58452b" stroke-width="2"/>
    <path fill="#405e34" d="M24 12q1-9 12-8-3 9-12 8z"/>
    <path fill="#83a941" stroke="#495c30" stroke-width="1" d="M24 16c-10-7-17 0-14 10 2 8 7 13 13 10 7 4 13-2 15-12 2-9-7-14-14-8z"/>
    <path fill="#b6ce71" d="M14 21q1-5 6-4-4 3-5 8z"/>`,
  savantDali: `<path class="savant-art-ground" fill="#c79660" d="M0 0h48v48H0z"/><path fill="#7395a1" d="M0 0h48v13H0z"/>
    <path fill="#483826" d="m0 26 29-6 19 2-20 3-6 23H0z"/>
    <path fill="#dfc784" stroke="#534531" stroke-width="1.2" d="M10 16c5-6 17-4 20 1 3 7-5 9-1 17 4 9-5 11-9 4-3-5 1-12-4-13-9-1-11-4-6-9z"/>
    <path fill="none" stroke="#635849" stroke-width="1.3" d="m13 17 2 2m5-5v3m6 0-2 2m-4 1 5 3m-5-3-4 1m8 11 1 5"/><circle cx="20" cy="20" r="1.5" fill="#554835"/>`,
  savantEscher: `<path class="savant-art-ground" fill="#273849" d="M0 0h48v48H0z"/>
    <path fill="#e0d9bc" d="m6 36 14-27h9L15 36z"/><path fill="#9aa8a5" d="m20 9 5 8 11 20h9L29 9z"/>
    <path fill="#69808b" d="m6 36 5 7h30l4-6H18l4-8h-8z"/>
    <path stroke="#4d5a5d" d="m11 29 7 1m-5-6 7 1m-4-6 7 1m-4-6 7 1" fill="none"/>`,
  savantChirico: `<path class="savant-art-ground" fill="#849a89" d="M0 0h48v48H0z"/><path fill="#d7a665" d="M0 27h48v21H0z"/>
    <path fill="#443b31" d="m0 41 31-12 17 2-29 17H0z"/><path fill="#d9bd84" d="M0 8 37 20v11L0 42z"/>
    <path fill="#493e34" d="M4 40V24q3-10 7-2v16zm12-4V25q2-7 5-2v11zm8-3v-8q2-6 4-2v9zm7-2v-6q1-4 3-1v6z"/>`,
  savantMiro: `<path class="savant-art-ground" fill="#e4cca3" d="M0 0h48v48H0z"/><path d="M5 35q16-30 30-18t-13 15l8 12M12 9l5 7m-7-2 9-3" stroke="#22252b" stroke-width="1.7" fill="none"/>
    <ellipse cx="15" cy="30" rx="7" ry="5" fill="#bc3d32" transform="rotate(-32 15 30)"/><circle cx="34" cy="17" r="5.5" fill="#3c6788"/><circle cx="27" cy="7" r="3" fill="#daa632"/><circle cx="32" cy="36" r="2" fill="#24252a"/>`,
  savantMobius: `<path class="savant-art-ground" fill="#27333c" d="M0 0h48v48H0z"/>
    <path d="M6 27c0-17 13-17 21-4s15 10 15-1" stroke="#d6b873" stroke-width="6" fill="none"/>
    <path d="M42 22c0-15-12-13-21 2S6 40 6 27" stroke="#8ebac7" stroke-width="6" fill="none"/>
    <path d="M7 28c0-13 8-17 16-8m3 7c5 7 12 8 15 0" stroke="#f2dca2" fill="none"/>`,
} satisfies Record<Extract<WorkshopItem, `savant${string}`>, string>;

export function savantBackArt(id: WorkshopItem): SVGSVGElement | null {
  if (!Object.hasOwn(SAVANT_BACKS, id)) return null;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('class', 'item-art savant-back-art');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = SAVANT_BACKS[id as keyof typeof SAVANT_BACKS];
  return svg;
}

/** A pin with a stamp's washer round its foot (STAMP_COLORS in render/palette.ts). */
function stamped(metal: string): string {
  return (
    `<circle cx="24" cy="20" r="12" fill="${metal}" stroke="${INK}" stroke-width="1.5"/>` +
    `<circle cx="24" cy="20" r="7.4" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>` +
    peg(24, 20, 5)
  );
}

const SVG = 'http://www.w3.org/2000/svg';
const cache = new Map<WorkshopItem, SVGSVGElement>();

/** The picture for an item, as an inline SVG sized by CSS (`.item-art`). */
export function itemArt(id: WorkshopItem): SVGSVGElement {
  let template = cache.get(id);
  if (!template) {
    template = document.createElementNS(SVG, 'svg');
    template.setAttribute('viewBox', '0 0 48 48');
    template.setAttribute('class', 'item-art');
    template.setAttribute('aria-hidden', 'true');
    template.setAttribute('focusable', 'false');
    template.setAttribute('font-family', "'Alegreya Sans', 'Trebuchet MS', sans-serif");
    template.innerHTML = ART[id]();
    cache.set(id, template);
  }
  return template.cloneNode(true) as SVGSVGElement;
}

/** Every item's picture as markup, for checks and contact sheets. */
export function itemArtMarkup(id: WorkshopItem): string {
  return ART[id]();
}
