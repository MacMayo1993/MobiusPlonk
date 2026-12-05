import type { DiscId, PartId, RelicId } from '../core/index.ts';

export type WorkshopItem = PartId | RelicId | DiscId;

/**
 * Pictures of what each workshop item does, drawn from the board's own pieces: brass pegs (a
 * part's peg carries its jewel in the colour it has on the board), cobalt and vermilion discs,
 * the seam rails, the slabs and the drop meter. Dotted lines are a disc's path; solid arrows
 * are a kick, a pull or a payout. Flat colour and ink, no gradients or glows (the interface's
 * style guide), on a 48-unit square, and bold enough to read at 20 px in the relic tray.
 */

const INK = '#23211c';
const PAPER = '#fffdf8';
const BRASS = '#d4a94f';
const COBALT = '#1f5ae0';
const VERMILION = '#e8431f';
const MONEY = '#17865a';
const GOLD = '#f2b01e';
const HOLE = '#14131a';
const ENAMEL = '#efe7d6';

/** Part jewels, as on the board (render/palette.ts PART_COLORS; app/art.test.ts checks). */
export const PART_JEWELS: Readonly<Record<PartId, string>> = {
  mint: '#2fc98a',
  furnace: '#ff5a24',
  seamMagnet: '#b44dff',
  parityAmplifier: '#ffa514',
  splitterPrism: '#34c6f4',
  brassBumper: '#c9973a',
  chiralBumper: '#e0559b',
  inverterGate: '#13b3a2',
  oneSidedPeg: VERMILION,
  chainBell: '#f5d03b',
  ledgerPeg: '#7ccf3a',
  scalingCore: '#e0244f',
  stitchPair: '#4a6cff',
  vaneMagnet: '#f032c8',
  turnstile: '#13a48c',
  springCup: '#448dc5',
  escrowPeg: '#ecab43',
  bankShot: '#e55a8e',
  blackHole: '#7b4dff',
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
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="1.5" fill="${lit ? '#f8dc8c' : PAPER}" stroke="${INK}" stroke-width="1.4"/>` +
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
    `<circle cx="9" cy="24" r="6" fill="none" stroke="#d0122f" stroke-width="1.6"/>` +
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
};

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
