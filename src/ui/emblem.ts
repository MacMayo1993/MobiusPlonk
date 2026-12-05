import type { PartId, RelicId } from '../core/index.ts';

// Engraved marks for the cabinet keys and the faces of workshop tokens.
const marks = {
  mint: 'M12 2 21 7v10l-9 5-9-5V7z M8 14v-4l4 3 4-3v4',
  furnace: 'M13 2c1 6 8 8 7 14a8 8 0 0 1-16-1c0-4 3-6 4-8 0 4 2 5 3 5 2-3 2-6 2-10z',
  seamMagnet: 'M4 4h5v9a3 3 0 0 0 6 0V4h5v9a8 8 0 0 1-16 0z M4 8h5m6 0h5',
  parityAmplifier: 'm3 17 6-10 5 10zm8 0 6-10 5 10z',
  splitterPrism: 'm12 3 9 15H3z M2 10h8l7 6m-7-6 7 2',
  brassBumper: 'M3 18h18M5 14a7 7 0 0 1 14 0z M12 2v3m-8 1 2 2m14-2-2 2',
  chiralBumper: 'm3 8 4-4m-4 4 4 4M3 8h11m7 8-4-4m4 4-4 4m4-4H10',
  inverterGate: 'M5 19V7l7-4 7 4v12 M9 16l6-8m-8 4h3m4 0h3',
  oneSidedPeg: 'M12 3a9 9 0 1 0 0 18z M16 6l3 3m-3 3 4 4m-4 2 1 1',
  chainBell: 'M4 17c3-3 2-6 3-9a5 5 0 0 1 10 0c1 3 0 6 3 9z M10 20h4',
  ledgerPeg: 'M4 3h15v18H4z M8 3v18m3-13h5m-5 4h5m-5 4h3',
  scalingCore: 'M3 20h18M5 16v-4h3v4m3 0V9h3v7m3 0V5h3v11',
  stitchPair: 'm2 14 5-5 4 4 5-5 6 4 M5 16l4-4m4 1 5-5',
  vaneMagnet: 'M3 17 20 4l-6 16-3-7z M11 13l9-9',
  blackHole: 'M21 12c0 9-15 12-18 2C0 4 15 0 18 9c2 7-8 11-10 5-1-4 5-6 6-3',
  twistedRibbon: 'M2 12C2 3 8 4 12 12s10 9 10 0-6-8-10 0-10 8-10 0z',
  twinHopper: 'M2 4h9l-3 8H5zm11 0h9l-3 8h-3z M5 16h3m8 0h3m-13 4h1m10 0h1',
  brassResonance: 'M4 14v-4m4 7V7m4 14V3m4 14V7m4 7v-4',
  polarityPolish: 'm12 2 2 7 7 3-7 2-2 8-2-8-7-2 7-3z',
  pocketMagnet: 'M3 5h18v10l-9 6-9-6z M8 8v4a4 4 0 0 0 8 0V8',
  extraToken: 'M11 3a8 8 0 1 0 0 16 8 8 0 1 0 0-16z M7 11h8m-4-4v8m7 3 3-3',
  steadyHand: 'M3 15h5l2-5 3 9 2-6h6 M5 6h14',
  gildedNotch: 'M2 16h20M4 11l4-5 4 5 4-5 4 5 M4 19h16',
  groundingStrap: 'M12 3v11m-8 0h16m-13 4h10m-7 3h4',
  merge: 'M3 4v4l7 6v5m11-15v4l-7 6v5m-6-1 4 4 4-4',
  upgrades: 'm4 12 8-8 8 8m-16 7 8-8 8 8',
  contract: 'M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8m-8 4h6',
} satisfies Record<PartId | RelicId | 'merge' | 'upgrades' | 'contract', string>;

export function emblem(id: keyof typeof marks): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const node = document.createElementNS(ns, 'svg');
  node.setAttribute('viewBox', '0 0 24 24');
  node.setAttribute('class', 'emblem');
  node.setAttribute('aria-hidden', 'true');
  const engraving = document.createElementNS(ns, 'path');
  engraving.setAttribute('d', marks[id]);
  node.append(engraving);
  return node;
}
