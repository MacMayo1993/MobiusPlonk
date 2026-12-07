import {
  applyOps,
  settle,
  START_TALLY,
  type AppliedDrop,
  type DropResult,
  type PartId,
  type RunState,
} from '../core/index.ts';
import { sharesOf, type Source } from './receipt.ts';

export interface Contribution extends Source {
  hits: number;
  chips: number;
  multMilli: number;
  cash: number;
  points: number;
  biggestBin?: { row: 'top' | 'bottom'; slot: number; before: number; after: number };
}
export interface RoundContributions {
  section: string;
  dropIndex: number;
  score: number;
  rows: Contribution[];
}

const sectionOf = (run: RunState) => [run.seed, run.round, run.stage ?? 1].join('/');
const adjustment = (id: string, label: string): Source => ({ id, label, colour: '#c5a067' });
function entry(source: Source): Contribution {
  return { ...source, hits: 0, chips: 0, multMilli: 0, cash: 0, points: 0 };
}

export function resumeContributions(saved: unknown, run: RunState): RoundContributions {
  const section = sectionOf(run);
  if (saved && typeof saved === 'object') {
    const s = saved as Partial<RoundContributions>;
    if (
      run.dropIndex > 0 &&
      s.section === section &&
      s.dropIndex === run.dropIndex &&
      s.score === run.roundScore &&
      Array.isArray(s.rows) &&
      s.rows.every(
        (r) =>
          r &&
          typeof r.id === 'string' &&
          typeof r.label === 'string' &&
          typeof r.colour === 'string' &&
          (r.biggestBin === undefined ||
            (r.biggestBin &&
              ['top', 'bottom'].includes(r.biggestBin.row) &&
              [r.biggestBin.slot, r.biggestBin.before, r.biggestBin.after].every(
                Number.isSafeInteger,
              ))) &&
          [r.hits, r.chips, r.multMilli, r.cash, r.points].every(Number.isFinite),
      ) &&
      s.rows.reduce((n, r) => n + r.points, 0) === s.score
    )
      return s as RoundContributions;
  }
  const rows = run.roundScore
    ? [{ ...entry(adjustment('prior', 'Earlier drops')), points: run.roundScore }]
    : [];
  return { section, score: run.roundScore, dropIndex: run.dropIndex, rows };
}

/** Credit the source that changed the live score. Each point appears in exactly one row. */
export function roundContributions(
  previous: RoundContributions,
  run: RunState,
  drop: DropResult,
  parts: ReadonlyMap<number, PartId>,
  negative: boolean,
  applied?: AppliedDrop,
): RoundContributions {
  const rows = new Map(previous.rows.map((r) => [r.id, { ...r }]));
  const rowFor = (source: Source) => {
    let row = rows.get(source.id);
    if (!row) {
      row = entry(source);
      rows.set(source.id, row);
    }
    return row;
  };
  let tally = START_TALLY;
  let raw = 0;
  const sign = negative ? -1 : 1;
  for (const event of drop.ledger) {
    for (const share of sharesOf(event, (id) => parts.get(id))) {
      if (!share.ops.length && !share.cash) continue;
      const row = rowFor(share.source);
      const next = applyOps(tally, share.ops);
      const points = settle(next).raw;
      if (
        event.kind === 'bin' &&
        share.source.id === 'bins' &&
        points !== raw &&
        (!row.biggestBin ||
          Math.abs(points - raw) > Math.abs(row.biggestBin.after - row.biggestBin.before))
      )
        row.biggestBin = { row: event.row, slot: event.bin + 1, before: raw, after: points };
      if (!share.continuation) row.hits++;
      row.chips += next.chips - tally.chips;
      row.multMilli += next.multMilli - tally.multMilli;
      row.cash += share.cash;
      row.points += sign * (points - raw);
      tally = next;
      raw = points;
    }
  }
  const { raw: finalRaw, payout } = drop.settlement;
  if (finalRaw !== raw)
    rowFor(adjustment('relic:lookingGlass', 'Looking Glass')).points += sign * (finalRaw - raw);
  if (payout !== finalRaw)
    rowFor(adjustment('audit', 'Round audit')).points += sign * (payout - finalRaw);
  const net = run.roundScore + sign * payout;
  const actual = applied?.after ?? Math.max(0, net);
  if (net !== actual) rowFor(adjustment('floor', 'Zero-score floor')).points += actual - net;
  return {
    section: previous.section,
    dropIndex: run.dropIndex + 1,
    score: actual,
    rows: [...rows.values()],
  };
}
