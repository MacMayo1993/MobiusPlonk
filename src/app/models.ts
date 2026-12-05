import {
  DISC_IDS,
  DISCS,
  buildPegs,
  dropsForRound,
  ECONOMY,
  edgeSockets,
  HAZARDS,
  PARTS,
  RELICS,
  roundInfo,
  ROUND_RULES,
  ROUNDS,
  type Cabinet,
  type HazardId,
  type HazardPlacement,
  type PartId,
  type RelicId,
  type RunState,
  type DropTally,
} from '../core/index.ts';
import {
  HAZARD_COLORS,
  HAZARD_LOOKS,
  HOLE_BLACK,
  PALETTE,
  PART_COLORS,
} from '../render/palette.ts';
import type { SocketMark } from '../render/cabinetView.ts';
import { money, score } from '../ui/dom.ts';
import type { HudModel, RelicChip, RuleBadge } from '../ui/hud.ts';
import type { EndModel, StatRow } from '../ui/screens.ts';
import type { CardModel, PlacingModel, SocketOption, WorkshopModel } from '../ui/workshop.ts';
import type { Records } from './records.ts';

/** Pure builders from run state to UI models. */

export const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

/**
 * A part's swatch on cards and in the codex: its colour, or the look that is its rule (the
 * Chiral Bumper's split jewel, the One-Sided Peg's ring, a Black Hole's dark core).
 */
export function partSwatch(part: PartId): string {
  const cobalt = css(PALETTE.cobalt);
  const vermilion = css(PALETTE.vermilion);
  if (part === 'chiralBumper') return `linear-gradient(90deg, ${cobalt} 50%, ${vermilion} 50%)`;
  if (part === 'oneSidedPeg') {
    return `radial-gradient(circle closest-side, transparent 50%, ${vermilion} 56%)`;
  }
  if (part === 'blackHole') return holeSwatch(PART_COLORS.blackHole);
  return css(PART_COLORS[part]);
}

const holeSwatch = (ring: number): string =>
  `radial-gradient(circle closest-side, ${css(HOLE_BLACK)} 52%, ${css(ring)} 60%)`;

/** A hazard's swatch in the codex and the round banner. */
export function hazardSwatch(hazard: HazardId): string {
  if (hazard === 'rift') return holeSwatch(HAZARD_COLORS.rift);
  return css(HAZARD_LOOKS[hazard].jewel);
}

/** The hazards on the board, in words: "a Rift and two Rust Pegs". */
export function hazardList(hazards: readonly HazardPlacement[]): string {
  const counts = new Map<HazardId, number>();
  for (const h of hazards) counts.set(h.hazard, (counts.get(h.hazard) ?? 0) + 1);
  const words = ['', 'a', 'two', 'three', 'four', 'five'];
  const parts = [...counts].map(([id, n]) => {
    const name = HAZARDS[id].name;
    return n === 1 ? `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}` : `${words[n] ?? n} ${name}s`;
  });
  return parts.length <= 1
    ? (parts[0] ?? '')
    : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

const RELIC_COLOUR = '#d4a94f';

export function roundTitle(round: number): string {
  const info = roundInfo(round);
  return info.endless ? info.name : `Round ${round} · ${info.name}`;
}

export function relicChips(relics: readonly RelicId[]): RelicChip[] {
  return relics.map((id) => ({ id, name: RELICS[id].name, summary: RELICS[id].summary }));
}

/** The round rule badge. `audited` is null outside a drop. */
export function ruleBadge(round: number, audited: boolean | null): RuleBadge | null {
  const rule = roundInfo(round).rule;
  if (rule === 'highTension') {
    const factor = ROUND_RULES.highTension.seamMultFactorMilli / 1000;
    return {
      label: `${factor}× seam Mult`,
      detail: `Rail crossings add ${factor}× the usual multiplier, and the drop meter runs fast.`,
      state: 'neutral',
    };
  }
  if (rule === 'parityAudit') {
    return {
      label: audited ? 'Audit passed' : 'Cross for full pay',
      detail: 'A drop where no disc crossed a rail pays half.',
      state: audited === null ? 'neutral' : audited ? 'ok' : 'warn',
    };
  }
  return null;
}

export interface HudInputs {
  readonly run: RunState;
  readonly tally: DropTally | null;
  /** The drop playing is a negadisc. */
  readonly nega?: boolean;
  readonly audited: boolean | null;
  readonly speed: number;
  readonly status: string;
}

export function hudModel({
  run,
  tally,
  nega = false,
  audited,
  speed,
  status,
}: HudInputs): HudModel {
  const workshop = run.workshop;
  if (workshop) {
    const next = roundInfo(workshop.nextRound);
    return {
      plate: 'WS',
      plateOf: '',
      plateLabel: 'Workshop',
      title: next.name,
      quota: next.quota,
      roundScore: 0,
      quotaLabel: 'Next quota',
      dropsLeft: null,
      dropsTotal: 0,
      cash: run.cash,
      tally: null,
      nega: false,
      rule: ruleBadge(workshop.nextRound, null),
      relics: relicChips(run.relics),
      speed,
      status,
    };
  }
  const info = roundInfo(run.round);
  return {
    plate: info.endless ? `E${run.round - ROUNDS.length}` : `R${run.round}`,
    plateOf: info.endless ? 'endless' : `of ${ROUNDS.length}`,
    plateLabel: info.endless
      ? `Endless round ${run.round - ROUNDS.length}`
      : `Round ${run.round} of ${ROUNDS.length}`,
    title: info.name,
    quota: info.quota,
    roundScore: run.roundScore,
    quotaLabel: 'Quota',
    dropsLeft: run.dropsLeft,
    dropsTotal: dropsForRound(run.relics),
    cash: run.cash,
    tally,
    nega,
    rule: ruleBadge(run.round, audited),
    relics: relicChips(run.relics),
    speed,
    status,
  };
}

function partCard(id: PartId, price: number, cash: number, note?: string): CardModel {
  const part = PARTS[id];
  const short = price > cash ? `Need ${money(price - cash)} more` : undefined;
  return {
    kind: 'part',
    name: part.name,
    summary: part.summary,
    price,
    colour: partSwatch(id),
    available: note === undefined && short === undefined,
    ...((note ?? short) !== undefined ? { note: (note ?? short)! } : {}),
  };
}

function relicCard(id: RelicId, cash: number): CardModel {
  const relic = RELICS[id];
  const short = relic.price > cash ? `Need ${money(relic.price - cash)} more` : undefined;
  return {
    kind: 'relic',
    name: relic.name,
    summary: relic.summary,
    price: relic.price,
    colour: RELIC_COLOUR,
    available: short === undefined,
    ...(short !== undefined ? { note: short } : {}),
  };
}

/** Sockets a pending part can go to, in peg order. */
export function candidateSockets(cabinet: Cabinet, part: PartId): number[] {
  if (part !== 'stitchPair') return buildPegs(cabinet).map((peg) => peg.id);
  const ids: number[] = [];
  cabinet.rows.forEach((_, row) => {
    const edges = edgeSockets(cabinet, row);
    if (edges) ids.push(edges[0].id, edges[1].id);
  });
  return ids;
}

export function socketMarks(
  cabinet: Cabinet,
  part: PartId,
  placements: ReadonlyMap<number, PartId>,
): SocketMark[] {
  return candidateSockets(cabinet, part).map((pegId) => ({
    pegId,
    occupied: placements.has(pegId),
  }));
}

function socketOptions(
  cabinet: Cabinet,
  part: PartId,
  placements: ReadonlyMap<number, PartId>,
): SocketOption[] {
  const pegs = buildPegs(cabinet);
  return candidateSockets(cabinet, part).map((pegId) => {
    const peg = pegs[pegId]!;
    const last = pegs.filter((p) => p.row === peg.row).length - 1;
    const where =
      part === 'stitchPair'
        ? `Row ${peg.row + 1}, ${peg.col === 0 ? 'left' : 'right'} edge`
        : `Row ${peg.row + 1}, peg ${peg.col + 1} of ${last + 1}`;
    const existing = placements.get(pegId);
    return { pegId, label: existing ? `${where}: replaces ${PARTS[existing].name}` : where };
  });
}

export function workshopModel(
  cabinet: Cabinet,
  run: RunState,
  placements: ReadonlyMap<number, PartId>,
  selected: number | null,
): WorkshopModel {
  const w = run.workshop!;
  const next = roundInfo(w.nextRound);
  const shopping = run.phase === 'workshop';
  const draft = w.draft.map((id) =>
    partCard(id, 0, run.cash, w.draftTaken ? 'Taken' : shopping ? undefined : 'Placing…'),
  );
  const shop: (CardModel | null)[] = [
    ...w.shopRelics.map((id) => relicCard(id, run.cash)),
    w.shopPart ? partCard(w.shopPart, PARTS[w.shopPart].price, run.cash) : null,
  ];
  let placing: PlacingModel | null = null;
  if (run.phase === 'placing' && w.pending) {
    const { part, price } = w.pending;
    placing = {
      name: PARTS[part].name,
      colour: partSwatch(part),
      priceLabel: price > 0 ? `${money(price)}, paid when placed` : 'Free draft pick',
      hint:
        part === 'stitchPair'
          ? 'Tap an outer peg: the pair takes both ends of that row.'
          : 'Tap a glowing peg. Gold rings replace the part there.',
      sockets: socketOptions(cabinet, part, placements),
      selected,
    };
  }
  return {
    heading: `Before ${roundTitle(w.nextRound)}`,
    brief: `Quota ${score(next.quota)}. ${next.brief}`,
    pay: w.pay,
    draft,
    draftTaken: w.draftTaken,
    discs: DISC_IDS.map((id) => {
      const d = DISCS[id];
      const note = run.loadedDisc
        ? run.loadedDisc === id
          ? 'Loaded'
          : 'Slot filled'
        : run.cash < d.price
          ? `Need ${money(d.price - run.cash)} more`
          : undefined;
      return {
        kind: 'disc',
        name: d.name,
        symbol: d.symbol,
        summary: d.summary,
        price: d.price,
        colour: '#c99a4d',
        available: !note && shopping,
        ...(note ? { note } : {}),
      };
    }),
    shop,
    rerollCost: ECONOMY.rerollCost,
    canReroll: shopping && run.cash >= ECONOMY.rerollCost,
    canUndo: shopping && w.undo.length > 0,
    startLabel: `${run.loadedDisc ? DISCS[run.loadedDisc].name + ' · ' : ''}Start ${next.endless ? next.name : `Round ${w.nextRound}`}`,
    placing,
  };
}

/** One tip for a lost Contract, chosen from how it went. */
export function hintFor(run: RunState): string {
  const info = roundInfo(run.round);
  const crossingRate = run.stats.drops > 0 ? run.stats.crossings / run.stats.drops : 0;
  if (info.rule === 'parityAudit' && crossingRate < 1) {
    return `The ${info.name} halves drops without a rail crossing. Aim near an edge or install a Seam Magnet.`;
  }
  if (crossingRate < 0.5) {
    return 'Crossings flip a disc and add chips and multiplier. Edge chutes and Seam Magnets send discs through the rails.';
  }
  if (run.relics.length === 0) {
    return 'Relics act on every drop for the rest of the Contract. A Twisted Ribbon makes each crossing worth far more.';
  }
  if (run.placements.length <= 3) {
    return 'Take the free draft part at every workshop: each part adds to every drop that touches it.';
  }
  return 'Multiplier wins late rounds: Furnace Pegs and vermilion hits build it, and Parity Amplifiers multiply it after a face change.';
}

export function endModel(run: RunState): EndModel {
  const info = roundInfo(run.round);
  const stats: StatRow[] = [
    { label: 'Total score', value: score(run.stats.totalScore) },
    { label: 'Best drop', value: score(run.stats.bestDrop) },
    { label: 'Rounds cleared', value: String(run.roundsCleared) },
    { label: 'Seam crossings', value: String(run.stats.crossings) },
    { label: 'Parts installed', value: String(run.stats.partsInstalled) },
    { label: 'Cash earned', value: money(run.stats.cashEarned) },
  ];
  if (run.phase === 'won') {
    return {
      won: true,
      headline: 'Contract complete',
      detail: `${run.roundsCleared} rounds cleared in ${run.stats.drops} drops. The board is yours to push further.`,
      stats,
      hint: null,
      canEndless: true,
    };
  }
  return {
    won: false,
    headline: info.endless ? 'Endless run over' : 'Contract lost',
    detail: `${roundTitle(run.round)}: ${score(run.roundScore)} of ${score(info.quota)}.`,
    stats,
    hint: hintFor(run),
    canEndless: false,
  };
}

export function recordRows(records: Records, fresh: readonly string[] = []): StatRow[] {
  const round =
    records.bestRound <= 0
      ? '—'
      : roundInfo(records.bestRound).endless
        ? roundInfo(records.bestRound).name
        : `Round ${records.bestRound}`;
  return [
    { label: 'Contracts started', value: String(records.contracts) },
    { label: 'Contracts won', value: String(records.wins) },
    { label: 'Best drop', value: score(records.bestDrop), fresh: fresh.includes('bestDrop') },
    { label: 'Furthest round', value: round, fresh: fresh.includes('bestRound') },
    {
      label: 'Best Contract total',
      value: score(records.bestTotal),
      fresh: fresh.includes('bestTotal'),
    },
    { label: 'Seam crossings', value: score(records.crossings) },
  ];
}

/** A one-line summary of a saved run for the Continue button. */
export function savedSummary(run: RunState): string {
  if (run.phase === 'won') return 'Contract complete · Endless awaits';
  const round = run.workshop ? run.workshop.nextRound : run.round;
  const where = run.workshop ? `Workshop before ${roundTitle(round)}` : roundTitle(round);
  return `${where} · ${money(run.cash)}`;
}
