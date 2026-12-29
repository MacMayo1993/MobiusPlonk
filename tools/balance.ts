// Opening-drop sweep (GDD §2) on the TypeScript core: N seeds per chute on a fresh board.
//
//   node tools/balance.ts [--cabinet starter|prototype|cylinder|klein] [--seeds 1000] [--span7 455]
//
// --span7 sets the distance between the outer pegs of the 7-peg rows (prototype: 455).
import {
  buildPegs,
  chuteX,
  deriveSeed,
  CYLINDER_CABINET,
  KLEIN_CABINET,
  PROTOTYPE_CABINET,
  simulateDrop,
  STARTER_CABINET,
  type Cabinet,
  type PartId,
} from '../src/core/index.ts';

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

const cabinets: Record<string, Cabinet> = {
  starter: STARTER_CABINET,
  prototype: PROTOTYPE_CABINET,
  cylinder: CYLINDER_CABINET,
  klein: KLEIN_CABINET,
};
const base = cabinets[arg('cabinet') ?? 'starter'];
if (!base) throw new Error(`Unknown cabinet. Use one of: ${Object.keys(cabinets).join(', ')}`);
const seeds = Number(arg('seeds') ?? 1000);
const span7 = arg('span7');
const cabinet: Cabinet = span7
  ? { ...base, rows: base.rows.map((r) => (r.count === 7 ? { ...r, span: Number(span7) } : r)) }
  : base;

const pegs = buildPegs(cabinet);
const placements = new Map<number, PartId>();
for (const { row, col, part } of cabinet.starterParts) {
  const peg = pegs.find((p) => p.row === row && p.col === col);
  if (peg) placements.set(peg.id, part);
}

const pct = (n: number): string => `${((100 * n) / seeds).toFixed(1)}%`.padStart(8);
const median = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length / 2;
  return s.length % 2 ? s[Math.floor(m)]! : (s[m - 1]! + s[m]!) / 2;
};

console.log(
  `cabinet ${cabinet.id}${span7 ? ` (7-peg span ${span7})` : ''}, ${seeds} seeds per chute`,
);
console.log('chute  >=1 cross  >=2 cross  lands top  median payout  mean contacts');
for (let chute = 0; chute < cabinet.chutes; chute++) {
  let one = 0;
  let two = 0;
  let top = 0;
  let contacts = 0;
  const payouts: number[] = [];
  for (let s = 1; s <= seeds; s++) {
    const result = simulateDrop({
      cabinet,
      placements,
      x: chuteX(cabinet, chute),
      seed: deriveSeed(s, 'drop', 1, 0),
    });
    if (result.stats.physicalCrossings >= 1) one++;
    if (result.stats.physicalCrossings >= 2) two++;
    top += result.stats.landedTop;
    contacts += result.stats.contacts;
    payouts.push(result.settlement.payout);
  }
  console.log(
    `${String(chute + 1).padStart(5)}  ${pct(one)}   ${pct(two)}   ${pct(top)}  ${String(median(payouts)).padStart(13)}  ${(contacts / seeds).toFixed(1).padStart(13)}`,
  );
}
