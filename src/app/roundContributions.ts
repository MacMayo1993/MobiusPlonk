import {
  ScoreReplay,
  PARTS,
  MILLI,
  payoutProduct,
  settle,
  type AppliedDrop,
  type DropResult,
  type PartId,
  type RunState,
} from '../core/index.ts';
import { readJson } from '../platform/storage.ts';
import { sharesOf, type Source } from './receipt.ts';

export interface Contribution extends Source {
  hits: number;
  chips: number;
  multMilli: number;
  cash: number;
  points: number;
  biggestBin?: { row: 'top' | 'bottom'; slot: number; before: number; after: number };
}
interface SocketActivity {
  part: PartId;
  hits: number;
  points: number;
  cash: number;
}
interface LevelActivity {
  total: number;
  sockets: Record<number, SocketActivity>;
}
function validActivity(data?: LevelActivity): data is LevelActivity {
  return (
    !!data &&
    Number.isFinite(data.total) &&
    !!data.sockets &&
    typeof data.sockets === 'object' &&
    !Array.isArray(data.sockets) &&
    Object.entries(data.sockets).every(
      ([id, s]) =>
        /^\d+$/.test(id) &&
        s &&
        typeof s.part === 'string' &&
        Object.hasOwn(PARTS, s.part) &&
        Number.isSafeInteger(s.hits) &&
        s.hits >= 0 &&
        Number.isFinite(s.cash) &&
        Number.isFinite(s.points),
    )
  );
}
export interface RoundContributions {
  activity?: LevelActivity;
  section: string;
  dropIndex: number;
  score: number;
  rows: Contribution[];
  /** Direct bounces across all stages, even when a peg paid nothing. */
  pegHits?: Record<number, number>;
  /** Net live-score movement at each socket across all stages of this round. */
  pegPoints?: Record<number, number>;
}

const sectionOf = (run: RunState) => [run.seed, run.round, run.stage ?? 1].join('/');
const adjustment = (id: string, label: string): Source => ({ id, label, colour: '#c5a067' });
function entry(source: Source): Contribution {
  return { ...source, hits: 0, chips: 0, multMilli: 0, cash: 0, points: 0 };
}

export function loadContributions(run: RunState): RoundContributions {
  // readJson only returns declared keys. A pre-0.77 save has no level history.
  return resumeContributions(
    readJson('round-contributions/v1', {
      section: '',
      dropIndex: 0,
      score: 0,
      rows: [],
      pegPoints: {},
      pegHits: {},
      activity: null,
    }),
    run,
  );
}

export function resumeContributions(saved: unknown, run: RunState): RoundContributions {
  const section = sectionOf(run);
  let activity: LevelActivity | undefined;
  let pegHits: Record<number, number> | undefined;
  let pegPoints: Record<number, number> | undefined;
  if (saved && typeof saved === 'object') {
    const s = saved as Partial<RoundContributions>;
    const validHits =
      s.pegHits &&
      typeof s.pegHits === 'object' &&
      !Array.isArray(s.pegHits) &&
      Object.entries(s.pegHits).every(
        ([id, hits]) => /^\d+$/.test(id) && Number.isSafeInteger(hits) && hits >= 0,
      );
    const validPegs =
      s.pegPoints &&
      typeof s.pegPoints === 'object' &&
      !Array.isArray(s.pegPoints) &&
      Object.entries(s.pegPoints).every(
        ([id, points]) => /^\d+$/.test(id) && Number.isFinite(points),
      );
    if (
      validPegs &&
      s.dropIndex === run.dropIndex &&
      run.roundScore === 0 &&
      s.section === [run.seed, run.round, (run.stage ?? 1) - 1].join('/')
    ) {
      pegPoints = s.pegPoints;
      if (validActivity(s.activity)) activity = s.activity;
      if (validHits) pegHits = s.pegHits;
    }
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
      return {
        section,
        score: s.score,
        dropIndex: s.dropIndex,
        rows: s.rows,
        ...(validActivity(s.activity) && { activity: s.activity }),
        ...(validHits && { pegHits: s.pegHits! }),
        ...(validPegs && { pegPoints: s.pegPoints! }),
      };
  }
  const rows = run.roundScore
    ? [{ ...entry(adjustment('prior', 'Earlier drops')), points: run.roundScore }]
    : [];
  return {
    section,
    score: run.roundScore,
    dropIndex: run.dropIndex,
    rows,
    ...(activity && { activity }),
    ...(pegHits && { pegHits }),
    ...(pegPoints && { pegPoints }),
  };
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
  const activity: LevelActivity = {
    total: previous.activity?.total ?? run.roundScore,
    sockets: {},
  };
  for (const [id, part] of parts) {
    const prior = previous.activity?.sockets[id];
    activity.sockets[id] =
      prior?.part === part ? { ...prior } : { part, hits: 0, points: 0, cash: 0 };
  }
  const pegPoints = { ...previous.pegPoints };
  const pegHits = { ...previous.pegHits };
  const payoutBonuses: { source: Source; factor: number }[] = [];
  const replay = new ScoreReplay();
  let raw = 0;
  const sign = negative ? -1 : 1;
  for (const event of drop.ledger) {
    if (event.kind === 'contact' && !event.passed)
      pegHits[event.pegId] = (pegHits[event.pegId] ?? 0) + 1;
    const id =
      event.kind === 'pulse'
        ? event.sourcePegId
        : event.kind === 'contact' || event.kind === 'transfer' || event.kind === 'bandBounce'
          ? event.pegId
          : undefined;
    const bursts = event.kind === 'transfer' ? event.novaBursts : undefined;
    const socketStats = id === undefined || bursts ? undefined : activity.sockets[id];
    if (
      socketStats &&
      ((event.kind === 'contact' && event.part === socketStats.part) || event.kind === 'bandBounce')
    )
      socketStats.hits++;
    let tally = replay.begin(event);
    const starting = settle(replay.total()).raw;
    if (starting !== raw) {
      const source = event.kind === 'relic' && event.fusion ? 'Fusion' : 'Starting PLONKS';
      const row = rowFor(adjustment(source === 'Fusion' ? 'fusion' : 'opening', source));
      row.points += sign * (starting - raw);
      row.hits++;
      raw = starting;
    }
    const before = raw;
    for (const share of sharesOf(event, (id) => parts.get(id))) {
      if (share.payoutFactor)
        payoutBonuses.push({ source: share.source, factor: share.payoutFactor });
      if (!share.ops.length && !share.cash) continue;
      const row = rowFor(share.source);
      const next = replay.apply(share.ops);
      const points = settle(replay.total()).raw;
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
      if (socketStats && share.source.id === 'part:' + socketStats.part) {
        socketStats.points += sign * (points - raw);
        socketStats.cash += share.cash;
      }
      row.points += sign * (points - raw);
      tally = next;
      raw = points;
    }
    const socket =
      event.kind === 'pulse'
        ? event.sourcePegId
        : event.kind === 'contact' || event.kind === 'stamp' || event.kind === 'transfer'
          ? event.pegId
          : undefined;
    if (bursts && raw !== before) {
      for (const { pegId, points } of bursts) {
        pegPoints[pegId] = (pegPoints[pegId] ?? 0) + sign * points;
        const stats = activity.sockets[pegId];
        if (stats?.part === 'supernovaPeg') stats.points += sign * points;
      }
    } else if (socket !== undefined && raw !== before)
      pegPoints[socket] = (pegPoints[socket] ?? 0) + sign * (raw - before);
  }
  const { raw: finalRaw, payout } = drop.settlement;
  // Payout factors apply to the completed tally. Preserve their grant order so a
  // repeat only gets credit for the extra change it made after the original.
  let multiplier = MILLI;
  for (const { source, factor } of payoutBonuses) {
    const row = rowFor(source);
    multiplier = payoutProduct(multiplier, factor);
    const total = settle({ ...replay.total(), mirrorFactor: multiplier }).raw;
    row.points += sign * (total - raw);
    row.hits++;
    raw = total;
  }
  if (payout !== finalRaw)
    rowFor(adjustment('audit', 'Round audit')).points += sign * (payout - finalRaw);
  const net = run.roundScore + sign * payout;
  const actual = applied?.after ?? Math.max(0, net);
  activity.total += actual - run.roundScore;
  if (net !== actual) rowFor(adjustment('floor', 'Zero-score floor')).points += actual - net;
  return {
    section: previous.section,
    dropIndex: run.dropIndex + 1,
    score: actual,
    activity,
    rows: [...rows.values()],
    pegPoints,
    pegHits,
  };
}
