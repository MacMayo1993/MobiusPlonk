import type { RoundContributions } from './roundContributions.ts';
import { diagramFor } from '../ui/cardDiagram.ts';
import { galleryGuide } from './cardGuide.ts';
import { pegGuide } from './pegGuide.ts';
import { visitorFor, VISITORS, type DropResult } from '../core/index.ts';
import {
  BOSSES,
  clearRewards,
  endlessProgress,
  CATCHER_RULES,
  catcherRule,
  cabinetById,
  isHardClosing,
  HARD_CLOSING_COLUMNS,
  DISC_IDS,
  CAPSTONES,
  PLONK_RANK,
  DISC_RANK_BONUS,
  DISCS,
  rackOf,
  designRanks,
  RACK_SIZE,
  buildPegs,
  applyRoundPayout,
  settle,
  BOARDS,
  BOARD_IDS,
  boardIdOf,
  EARNED_CARDS,
  lockedCards,
  type Feats,
  LADDER,
  stageDrops,
  termsOf,
  ECONOMY,
  isPairedPart,
  PARTS,
  isUpgradeableCard,
  RELICS,
  relicPurchaseBlock,
  isLedger,
  CARD_STAMP_EFFECT,
  galleryCapacity,
  cardStampBlock,
  roundInfo,
  stageQuota,
  runQuota,
  STAGES,
  ROUND_RULES,
  ROUNDS,
  shopOfferPrice,
  socketsFor,
  stampMap,
  STAMPS,
  type AppliedDrop,
  type BossId,
  type Cabinet,
  type DiscId,
  type HazardId,
  type PartId,
  type RelicDef,
  type RelicId,
  type RunState,
  type ShopOffer,
  type StampId,
  type DropTally,
  PACKS,
  PAID_PACKS,
  RARITY_LABEL,
  itemRarity,
  openPack,
  packKeepBlock,
  packRarityWeights,
  RELIC_IDS,
  SAVANT_IDS,
  PART_IDS,
  formatMilli,
  type CardRarity,
  type PackKind,
} from '../core/index.ts';
import {
  HAZARD_COLORS,
  HAZARD_LOOKS,
  HOLE_BLACK,
  PALETTE,
  PART_COLORS,
  STAMP_COLORS,
} from '../render/palette.ts';
import type { SocketMark } from '../render/cabinetView.ts';
import { compactScore, money, score } from '../ui/dom.ts';
import type { HudModel, RelicChip, RuleBadge } from '../ui/hud.ts';
import type { EndModel, StatRow } from '../ui/screens.ts';
import type {
  CardModel,
  PackModel,
  PackOdds,
  PlacingModel,
  SocketOption,
  WorkshopModel,
} from '../ui/workshop.ts';
import type { UpgradeChoice } from '../ui/cardUpgrades.ts';
import { highestWon, runTag, stepAfter, stepName } from './ladder.ts';
import { cardName, nextCards, readyNext, rewardFor } from './unlocks.ts';
import type { Records } from './records.ts';

/** Pure builders from run state to UI models. */

export function runUpgradeChoices(cabinet: Cabinet, run: RunState): UpgradeChoice[] {
  const pegs = buildPegs(cabinet);
  const choices: UpgradeChoice[] = [];
  for (const part of run.placements) {
    const sockets = socketsFor(cabinet, part.part, part.pegId);
    if (!sockets || sockets[0] !== part.pegId) continue;
    const location = sockets
      .map((id) => {
        const peg = pegs[id]!;
        return `Row ${peg.row + 1}, peg ${peg.col + 1}`;
      })
      .join(' + ');
    choices.push({ ability: part.part, pegId: part.pegId, rank: part.rank ?? 0, location });
  }
  for (const relic of run.relics) {
    if (isUpgradeableCard(relic))
      choices.push({ ability: relic, rank: run.relicRanks?.[relic] ?? 0, location: 'Gallery' });
  }
  for (const id of new Set(rackOf(run)))
    choices.push({
      ability: id,
      rank: designRanks(run)[id] ?? 0,
      location: 'Rack · All copies this Contract',
    });
  return choices;
}

export const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

/**
 * A part's swatch on cards and in the codex: its colour, or the look that is its rule (the
 * Chiral Bumper's split jewel, the One-Sided Peg's ring, a Black Hole's dark core).
 */
export function partSwatch(part: PartId): string {
  const blue = css(PALETTE.cobalt);
  const red = css(PALETTE.vermilion);
  if (part === 'chiralBumper') return `linear-gradient(90deg, ${blue} 50%, ${red} 50%)`;
  if (part === 'oneSidedPeg') {
    return `radial-gradient(circle closest-side, transparent 50%, ${red} 56%)`;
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

export function roundTitle(round: number, seed: number): string {
  const info = roundInfo(round, seed);
  return info.endless ? info.name : `Level ${round} · ${info.name}`;
}

export function relicChips(relics: readonly RelicId[]): RelicChip[] {
  return relics.map((id) => ({ id, name: RELICS[id].name, summary: RELICS[id].summary }));
}

export function catcherRuleId(run: RunState) {
  if (run.workshop) return null;
  const boss = roundInfo(run.round, run.seed).boss;
  if (!boss) return null;
  const count = cabinetById(run.cabinetId)!.rows.reduce((n, row) => n + row.count, 0);
  return catcherRule(
    boss,
    run.placements.length === count,
    run.hazards.map((h) => h.hazard),
  );
}

export function activeCatcherRule(run: RunState) {
  const rule = catcherRuleId(run);
  return rule && CATCHER_RULES[rule];
}

/** The opening plate prints the final target once, with only the rule that affects play. */
export function roundIntroModel(run: RunState) {
  const info = roundInfo(run.round, run.seed);
  const visitor = visitorFor(run.seed, run.round);
  const boss = info.boss && BOSSES[info.boss];
  const title = visitor ? VISITORS[visitor].name : (boss?.name ?? info.name);
  const level = levelName(run.round);
  let detail = '';
  if (info.rule === 'parityAudit') detail = 'Cross a rail for full pay.';
  else if (boss) detail = activeCatcherRule(run)?.label ?? boss.label;
  else if (info.rule) detail = info.brief;
  return {
    ...(info.endless && { endless: endlessProgress(run.round) }),
    label: boss ? `${level} · Boss` : level === title ? '' : level,
    title,
    detail,
    round: run.stage ?? 1,
    target: runQuota(run),
    drops: run.dropsLeft,
    objective: isHardClosing(run) ? `Light ${HARD_CLOSING_COLUMNS} columns, either end` : null,
  };
}

export const dailyName = (day: number): string => `Daily board ${day}`;

function levelName(round: number): string {
  return round > ROUNDS.length ? `Endless ${round - ROUNDS.length}` : `Level ${round}`;
}

type BinLanding = Extract<DropResult['ledger'][number], { kind: 'bin' }>;

/**
 * A catcher as the board labels it ("×2.0", "+40", "$3"), read from what it paid. The labels on
 * the board can move (Carousel, a swapped row), so the payment is the reliable record. A dark
 * PLONK's catcher reads as it paid: "×0.5", "−40".
 */
export function catcherLabel(landing: BinLanding): string | null {
  if (landing.cash > 0) return money(landing.cash);
  const op = landing.binOps > 0 ? landing.ops[0] : undefined;
  if (op?.kind === 'mulMult')
    return '×' + formatMilli(op.factorMilli, op.factorMilli % 100 ? 2 : 1);
  if (op?.kind === 'addChips') return (op.chips < 0 ? '−' : '+') + Math.abs(op.chips);
  return null;
}

/** "a", "a and b", "a, b and c". */
const wordList = (items: readonly string[]): string =>
  items.length < 2 ? (items[0] ?? '') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1)!;

/**
 * Where a drop's PLONKS landed and the cash it earned: "Landed in $3 · +$3 cash". The HUD and
 * its cash counter are hidden behind the drop summary, so this is the player's one look at it.
 */
export function landingSummary(drop: DropResult): string | null {
  const bins: string[] = [];
  for (const event of drop.ledger) {
    if (event.kind !== 'bin') continue;
    const label = catcherLabel(event);
    if (label) bins.push(label);
  }
  const cash = drop.cashEarned;
  const parts = [];
  if (bins.length) {
    const shown = bins.length > 4 ? [...bins.slice(0, 3), `${bins.length - 3} more`] : bins;
    parts.push('Landed in ' + wordList(shown));
  }
  if (cash !== 0) parts.push(`${cash < 0 ? '−' : '+'}${money(Math.abs(cash))} cash`);
  return parts.length ? parts.join(' · ') : null;
}

/** Why a dark-edge drop cost points. A score never goes below zero, so a loss can stop short. */
export function darkEdgeNote(applied: AppliedDrop): string {
  const asked = -applied.requested;
  if (asked <= 0) return 'Dark edge: this drop scored nothing to subtract.';
  const taken = `Dark edge: ${score(asked)} ${asked === 1 ? 'point' : 'points'} subtracted`;
  return applied.delta > applied.requested ? `${taken}, but a score stops at 0.` : `${taken}.`;
}

/** Use the committed delta, including the zero floor on a diving PLÖNK. */
export function dropRecapModel(after: RunState, applied: AppliedDrop) {
  const level = levelName(after.round);
  const shortfall = Math.max(0, applied.quota - applied.after);
  const unlit = isHardClosing(after)
    ? Math.max(0, HARD_CLOSING_COLUMNS - (after.closingColumns?.length ?? 0))
    : 0;
  const columns = unlit ? `Light ${unlit} more ${unlit === 1 ? 'column' : 'columns'}` : null;
  const daily = after.daily;
  return {
    heading: daily
      ? dailyName(daily.day)
      : after.stage
        ? `${level} · ${STAGES[after.stage].name}`
        : level,
    points: applied.after,
    quota: applied.quota,
    delta: applied.delta,
    goal: shortfall
      ? daily && !after.dropsLeft
        ? `${score(shortfall)} short of the goal`
        : `${score(shortfall)} ${shortfall === 1 ? 'point' : 'points'} to go`
      : (columns ?? 'Goal reached'),
    objective: shortfall ? columns : null,
    left: after.dropsLeft,
    remaining: `${after.dropsLeft} ${after.dropsLeft === 1 ? 'drop' : 'drops'} left`,
    nextLabel:
      daily && !after.dropsLeft
        ? 'See result'
        : after.dropsLeft === 1
          ? 'Aim last drop'
          : 'Aim next drop',
  };
}

/** The settled board owns the score. Only the next action comes from the advanced save. */
export function roundClearModel(cleared: RunState, after: RunState, rewardLabel: string) {
  const level = levelName(cleared.round);
  const next = after.phase === 'aiming' && after.stage ? roundIntroModel(after) : null;
  const { earned, progress, exchange } = clearRewards(after);
  const tier = earned.prizes.savant
    ? 'Savant choice'
    : earned.prizes.pack
      ? 'Rare Peg Pack'
      : earned.prizes.upgrade
        ? 'Free upgrade'
        : '';
  const reward =
    rewardLabel +
    (!next && earned.seals
      ? ' · Overkill ' + compactScore(earned.multiple) + '×' + (tier ? ' · ' + tier : '')
      : '');
  return {
    heading: cleared.stage
      ? `${level} · ${STAGES[cleared.stage].name} cleared`
      : `${level} cleared`,
    stage: cleared.stage ?? 1,
    points: cleared.roundScore,
    nextLabel: next
      ? `Start ${STAGES[next.round].name}`
      : after.phase === 'won'
        ? 'Run results'
        : 'Open Workshop',
    detail: next
      ? `${score(next.target)} in ${next.drops} ${next.drops === 1 ? 'drop' : 'drops'}`
      : after.workshop
        ? `+${money(after.workshop.pay)} · ${reward}`
        : reward,
    objective: next?.objective ?? null,
    ...(!next &&
      progress?.label && {
        milestone: exchange
          ? `Duplicate prize · +${exchange} seals included`
          : `${progress.label} unlocked`,
      }),
  };
}

/**
 * The round rule badge. `audited` is null outside a drop; `dropIndex` is the drop the badge is
 * about (the Pendulum leans a different way each drop), absent in the workshop.
 */
export function ruleBadge(
  round: number,
  seed: number,
  audited: boolean | null,
  dropIndex?: number,
  run?: RunState,
): RuleBadge | null {
  const { rule, boss } = roundInfo(round, seed);
  if (boss && boss !== 'auditor') {
    const def = BOSSES[boss];
    const alternate = run && activeCatcherRule(run);
    if (alternate)
      return {
        label: alternate.label,
        detail: def.name + ' · ' + alternate.summary,
        state: 'warn',
      };
    // The lean's direction leads, so a narrow badge that truncates still says which way.
    const lean =
      dropIndex === undefined ? null : dropIndex % 2 === 0 ? '← Leans left' : 'Leans right →';
    return {
      label: boss === 'pendulum' && lean ? lean : def.label,
      detail: `${def.name}: ${def.summary}`,
      state: 'warn',
    };
  }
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
      detail: 'A drop where no PLONK crossed a rail pays half.',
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
  /** Current settlement factor during playback; null once the payout is banked. */
  readonly liveTaxMilli?: number | null;
  readonly audited: boolean | null;
  readonly speed: number;
  readonly status: string;
}

export function hudCounters(
  run: RunState,
  tally: DropTally | null,
  nega: boolean,
  liveTaxMilli: number | null,
) {
  const liveDrop = liveTaxMilli !== null && tally !== null;
  return {
    cash: run.cash,
    tally,
    liveDrop,
    bankedScore: run.roundScore,
    roundScore: liveDrop
      ? applyRoundPayout(run.roundScore, settle(tally, liveTaxMilli).payout, nega)
      : run.roundScore,
  };
}

export function hudModel({
  run,
  tally,
  nega = false,
  liveTaxMilli = null,
  audited,
  speed,
  status,
}: HudInputs): HudModel {
  const workshop = run.workshop;
  if (workshop) {
    const next = roundInfo(workshop.nextRound, run.seed);
    return {
      plate: 'WS',
      plateOf: '',
      plateLabel: 'Workshop',
      title: next.name,
      quota: stageQuota(next.quota, next.number, 1, run.extraSockets, run.rung),
      roundScore: 0,
      quotaLabel: 'Next quota',
      dropsLeft: null,
      dropsTotal: 0,
      cash: run.cash,
      tally: null,
      liveDrop: false,
      bankedScore: 0,
      rule: ruleBadge(workshop.nextRound, run.seed, null),
      relics: relicChips(run.relics),
      speed,
      status,
    };
  }
  const info = roundInfo(run.round, run.seed);
  return {
    plate: `${info.endless ? 'E' + (run.round - ROUNDS.length) : 'L' + run.round}${run.stage ? '.' + run.stage : ''}`,
    plateOf: info.endless ? 'endless' : `of ${ROUNDS.length}`,
    // A level has three rounds: Preview, Gala and Closing (design log, "Each round opens on a
    // Prop. I plate"). "Level" is the number; "round" is the step within it.
    plateLabel: `${info.endless ? 'Endless ' + (run.round - ROUNDS.length) : 'Level ' + run.round + ' of ' + ROUNDS.length}${run.stage ? `, ${STAGES[run.stage].name}, round ${run.stage} of 3` : ''}`,
    title: info.name,
    ...(run.stage && { stage: run.stage }),
    ...(run.daily && { daily: dailyName(run.daily.day) }),
    quota: runQuota(run),
    quotaLabel: 'Quota',
    dropsLeft: run.dropsLeft,
    dropsTotal: stageDrops(run),
    ...hudCounters(run, tally, nega, liveTaxMilli),
    rule: ruleBadge(run.round, run.seed, audited, run.dropIndex, run),
    ...(isHardClosing(run) && { closingColumns: run.closingColumns ?? [] }),
    relics: relicChips(run.relics),
    speed,
    status,
  };
}

function partCard(
  id: PartId,
  price: number,
  cash: number,
  note?: string,
  stamp?: StampId,
): CardModel {
  const part = PARTS[id];
  const short = price > cash ? `Need ${money(price - cash)} more` : undefined;
  const ed = stamp ? STAMPS[stamp] : undefined;
  return {
    kind: 'part',
    id,
    name: part.name,
    summary: ed ? `${part.summary} Includes the ${ed.name} motif: ${ed.summary}` : part.summary,
    price,
    available: note === undefined && short === undefined,
    ...((note ?? short) !== undefined ? { note: (note ?? short)! } : {}),
    ...(stamp && ed ? { edition: stamp, editionName: ed.name } : {}),
  };
}

function stampCard(
  id: StampId,
  cash: number,
  note?: string,
  price: number = STAMPS[id].price,
): CardModel {
  const stamp = STAMPS[id];
  const short = price > cash ? `Need ${money(price - cash)} more` : undefined;
  return {
    kind: 'stamp',
    id,
    name: stamp.name,
    summary:
      id === 'nonEuclidean'
        ? CARD_STAMP_EFFECT[id]
        : `Peg: ${stamp.summary} Card: ${CARD_STAMP_EFFECT[id]}`,
    price,
    available: note === undefined && short === undefined,
    ...((note ?? short) !== undefined ? { note: (note ?? short)! } : {}),
  };
}

function relicCard(
  id: RelicId,
  cash: number,
  note?: string,
  price: number = RELICS[id].price,
): CardModel {
  const relic = RELICS[id];
  const relicDef = relic as RelicDef;
  const short = price > cash ? `Need ${money(price - cash)} more` : undefined;
  return {
    kind: 'relic',
    id,
    name: isLedger(id) ? 'Ledger' : relic.name,
    summary: isLedger(id)
      ? 'Choose rows or columns. Direct hits grow their base score throughout the run.'
      : relic.summary,
    price,
    available: note === undefined && short === undefined,
    ...((note ?? short) !== undefined ? { note: (note ?? short)! } : {}),
    ...(relicDef.tier ? { tier: relicDef.tier } : {}),
    ...(relicDef.style ? { style: relicDef.style } : {}),
    ...(relicDef.shortPerk ? { shortPerk: relicDef.shortPerk } : {}),
  };
}

export function discSummary(id: DiscId, rank = 0): string {
  return rank === PLONK_RANK ? CAPSTONES[id] : DISCS[id].summary;
}

export function discRankHint(rank: number): string {
  return '+' + DISC_RANK_BONUS[rank]! / 10 + '% once on a paying landing.';
}

function discCard(
  id: DiscId,
  cash: number,
  run: RunState,
  shopping: boolean,
  price: number = DISCS[id].price,
): CardModel {
  const d = DISCS[id];
  const rank = designRanks(run)[id];
  const note =
    rackOf(run).length >= RACK_SIZE
      ? 'PLONK rack full'
      : !shopping
        ? 'Placing…'
        : cash < price
          ? `Need ${money(price - cash)} more`
          : undefined;
  return {
    kind: 'disc',
    id,
    name: d.name,
    summary: rank
      ? 'Rank ' + rank + ' · ' + discSummary(id, rank) + ' ' + discRankHint(rank)
      : d.summary,
    price,
    available: note === undefined,
    ...(note !== undefined ? { note } : {}),
  };
}

/** Sockets a pending part can go to, in peg order. */
export function candidateSockets(cabinet: Cabinet, part: PartId): number[] {
  const paired = isPairedPart(part);
  return buildPegs(cabinet)
    .filter((peg) => !paired || socketsFor(cabinet, part, peg.id))
    .map((peg) => peg.id);
}

/** Both ends of a paired installation contribute to its replacement warning. */
function replacedPartNames(
  cabinet: Cabinet,
  part: PartId,
  pegId: number,
  placements: ReadonlyMap<number, PartId>,
): string[] {
  const targets = isPairedPart(part) ? (socketsFor(cabinet, part, pegId) ?? []) : [pegId];
  const names = new Set<string>();
  for (const id of targets) {
    const existing = placements.get(id);
    if (existing) names.add(PARTS[existing].name);
  }
  return [...names];
}

export function socketMarks(
  cabinet: Cabinet,
  part: PartId,
  placements: ReadonlyMap<number, PartId>,
): SocketMark[] {
  return candidateSockets(cabinet, part).map((pegId) => ({
    pegId,
    occupied: replacedPartNames(cabinet, part, pegId, placements).length > 0,
  }));
}

/** Scale each ring by last level's direct hits, so a busy socket stands out while placing. */
export function withHeat(
  marks: readonly SocketMark[],
  hits: Readonly<Record<number, number>> | undefined,
): readonly SocketMark[] {
  const most = Math.max(0, ...marks.map((mark) => hits?.[mark.pegId] ?? 0));
  if (!hits || !most) return marks;
  return marks.map((mark) => ({ ...mark, heat: (hits[mark.pegId] ?? 0) / most }));
}

/** The open sockets that took the most hits last level, busiest first. */
export function busiestOpen(
  marks: readonly SocketMark[],
  hits: Readonly<Record<number, number>> | undefined,
  limit = 3,
): number[] {
  return marks
    .filter((mark) => !mark.occupied && (hits?.[mark.pegId] ?? 0) > 0)
    .map((mark) => mark.pegId)
    .sort((a, b) => hits![b]! - hits![a]! || a - b)
    .slice(0, limit);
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
      part === 'rubberBandPeg'
        ? `Row ${peg.row + 1}, pegs ${peg.col - (peg.col % 2) + 1} and ${peg.col - (peg.col % 2) + 2}`
        : part === 'stitchPair'
          ? `Row ${peg.row + 1}, ${peg.col === 0 ? 'left' : 'right'} edge`
          : part === 'wormholePair'
            ? `Row ${peg.row + 1}, pegs ${peg.col + 1} and ${last + 1 - peg.col} of ${last + 1}`
            : `Row ${peg.row + 1}, peg ${peg.col + 1} of ${last + 1}`;
    const names = replacedPartNames(cabinet, part, pegId, placements);
    return { pegId, label: names.length ? `${where}: replaces ${names.join(' + ')}` : where };
  });
}

/** Placement bar model when bolting a Peg Pack pull onto the Mint board (lasts 5 runs). */
export function mintPlacingModel(
  cabinet: Cabinet,
  part: PartId,
  runs: number,
  placements: ReadonlyMap<number, PartId>,
  selected: number | null,
): PlacingModel {
  return {
    id: part,
    name: PARTS[part].name,
    colour: partSwatch(part),
    priceLabel: `From Peg Pack · ${runs} runs`,
    hint:
      part === 'rubberBandPeg'
        ? 'Tap either highlighted anchor to link both neighbors.'
        : part === 'stitchPair'
          ? 'Tap an end peg to link both ends.'
          : 'Tap a glowing peg to bolt this onto your Mint board.',
    sockets: socketOptions(cabinet, part, placements),
    selected,
  };
}

/** A pack's printed odds: rarities with no card in its pool share out their weight. */
function packOdds(kind: PackKind): PackOdds[] {
  const weights = packRarityWeights(PACKS[kind].legendary);
  const rarities: CardRarity[] =
    kind === 'peg'
      ? PART_IDS.map((id) => itemRarity('part', id))
      : kind === 'plonk'
        ? DISC_IDS.map((id) => itemRarity('disc', id))
        : [...RELIC_IDS, ...SAVANT_IDS].map((id) => itemRarity('relic', id));
  const present = (Object.keys(weights) as CardRarity[]).filter(
    (r) => weights[r] > 0 && rarities.includes(r),
  );
  const total = present.reduce((sum, r) => sum + weights[r], 0);
  return present.map((rarity) => ({
    rarity,
    label: RARITY_LABEL[rarity],
    percent: Math.round((weights[rarity] * 100) / total),
  }));
}

function packModels(run: RunState, shopping: boolean): PackModel[] {
  const w = run.workshop!;
  const peg: PackModel = {
    kind: 'peg',
    name: PACKS.peg.name,
    price: 0,
    cards: PACKS.peg.cards,
    picks: PACKS.peg.picks,
    available: shopping && !w.draftTaken,
    opened: w.draftTaken,
    ...(w.draftTaken ? { note: 'Claimed' } : !shopping ? { note: 'Placing…' } : {}),
    odds: packOdds('peg'),
  };
  const paid = PAID_PACKS.map((kind): PackModel => {
    const def = PACKS[kind];
    const opened = w.packs?.[kind] !== undefined;
    const note = opened
      ? 'Opened'
      : !shopping
        ? 'Placing…'
        : (packKeepBlock(run, kind) ??
          (def.price > run.cash ? `Need ${money(def.price - run.cash)} more` : undefined));
    return {
      kind,
      name: def.name,
      price: def.price,
      cards: def.cards,
      picks: def.picks,
      available: note === undefined,
      opened,
      ...(note !== undefined ? { note } : {}),
      odds: packOdds(kind),
    };
  });
  return [peg, ...paid];
}

export function workshopModel(
  cabinet: Cabinet,
  run: RunState,
  placements: ReadonlyMap<number, PartId>,
  selected: number | null,
  last?: DropResult,
): WorkshopModel {
  const explain = (card: CardModel): CardModel => {
    if (card.kind === 'part') return { ...card, guide: pegGuide(card.id as PartId, run, last) };
    if (card.kind === 'relic') {
      const id = card.id as RelicId;
      const diagram = diagramFor(id, cabinet, run, last);
      return {
        ...card,
        guide: galleryGuide(id, cabinet, run, last),
        ...(diagram && { diagram }),
        canPreview: !relicPurchaseBlock(run.relics, id, run.cardStamps),
      };
    }
    if (card.id === 'fractal') {
      const eligible = run.relics
        .filter(
          (id) => !cardStampBlock(run.relics, run.cardStamps, id, 'fractal', run.relicRanks?.[id]),
        )
        .map((id) => RELICS[id].name);
      return {
        ...card,
        guide: eligible.length
          ? 'Eligible gallery cards · ' + eligible.join(', ')
          : 'No eligible gallery card. You can still stamp a peg.',
      };
    }
    return card;
  };
  const w = run.workshop!;
  const next = roundInfo(w.nextRound, run.seed);
  const visitor = visitorFor(run.seed, w.nextRound);
  const shopping = run.phase === 'workshop';
  const draft = w.draft.map((id) =>
    partCard(id, 0, run.cash, w.draftTaken ? 'Taken' : shopping ? undefined : 'Placing…'),
  );
  const busyNote = shopping ? undefined : 'Placing…';
  const offeredRelic = (id: RelicId, price: number = RELICS[id].price) =>
    relicCard(id, run.cash, busyNote ?? relicPurchaseBlock(run.relics, id, run.cardStamps), price);
  const offeredStamp = (id: StampId, price: number = STAMPS[id].price) =>
    stampCard(
      id,
      run.cash,
      busyNote ??
        (id === 'nonEuclidean' &&
        !run.relics.some(
          (relic) =>
            !cardStampBlock(run.relics, run.cardStamps, relic, id, run.relicRanks?.[relic]),
        )
          ? 'Needs an eligible card'
          : undefined),
      price,
    );
  const offerCard = (offer: ShopOffer | null): CardModel | null => {
    if (!offer) return null;
    const price = shopOfferPrice(offer, w.purchases);
    if (offer.kind === 'part') {
      return partCard(offer.part, price, run.cash, busyNote, offer.stamp);
    }
    if (offer.kind === 'relic') return offeredRelic(offer.relic, price);
    if (offer.kind === 'stamp') return offeredStamp(offer.stamp, price);
    return discCard(offer.disc, run.cash, run, shopping, price);
  };
  const shop: (CardModel | null)[] = w.shopOffers
    ? w.shopOffers.map(offerCard)
    : [
        ...w.shopRelics.map((id) => offeredRelic(id)),
        w.shopPart ? partCard(w.shopPart, PARTS[w.shopPart].price, run.cash, busyNote) : null,
        ...(w.shopStamps ?? []).map((id) => offeredStamp(id)),
        ...DISC_IDS.map((id) => discCard(id, run.cash, run, shopping)),
      ];
  let placing: PlacingModel | null = null;
  const pending = run.phase === 'placing' ? w.pending : null;
  if (pending?.source === 'stamp') {
    const { stamp, price } = pending;
    const stamps = stampMap(run.stamps);
    const pegs = stamp === 'nonEuclidean' ? [] : buildPegs(cabinet);
    placing = {
      id: stamp,
      name: STAMPS[stamp].name,
      colour: css(STAMP_COLORS[stamp]),
      priceLabel: `${money(price)}, paid when applied`,
      hint:
        stamp === 'nonEuclidean'
          ? 'Tap an owned gallery card.'
          : 'Tap a peg or an owned gallery card.',
      sockets: pegs.map((peg) => {
        const last = pegs.filter((p) => p.row === peg.row).length;
        const where = `Row ${peg.row + 1}, peg ${peg.col + 1} of ${last}`;
        const old = stamps.get(peg.id);
        return { pegId: peg.id, label: old ? `${where}: replaces ${STAMPS[old].name}` : where };
      }),
      selected,
    };
  } else if (pending) {
    const { part, price, stamp } = pending;
    const baseHint =
      part === 'rubberBandPeg'
        ? 'Tap either highlighted anchor to link both neighbors.'
        : part === 'stitchPair'
          ? 'Tap an outer peg: the pair takes both ends of that row.'
          : part === 'wormholePair'
            ? 'Tap a peg to link it to its mirror.'
            : 'Tap a peg. Bright rings were busiest last level. Colored paths complete a combo or block a hazard. A diamond replaces a part.';
    const stampHint = stamp
      ? ` Also gives the ${isPairedPart(part) ? 'pegs' : 'peg'} the ${STAMPS[stamp].name} motif.`
      : '';
    placing = {
      id: part,
      name: stamp ? `${PARTS[part].name} · ${STAMPS[stamp].name}` : PARTS[part].name,
      colour: partSwatch(part),
      priceLabel: price > 0 ? `${money(price)}, paid when placed` : 'Free from the Peg Pack',
      hint: baseHint + stampHint,
      sockets: socketOptions(cabinet, part, placements),
      selected,
    };
  }
  const rerollCost = ECONOMY.rerollCost + w.rerolls;
  const openKind = openPack(w);
  const opened = openKind ? w.packs![openKind]! : null;
  const packCard = (id: string): CardModel => {
    const card =
      openKind === 'plonk'
        ? discCard(id as DiscId, Number.MAX_SAFE_INTEGER, run, shopping)
        : relicCard(
            id as RelicId,
            Number.MAX_SAFE_INTEGER,
            relicPurchaseBlock(run.relics, id as RelicId, run.cardStamps),
          );
    return { ...card, price: 0 };
  };
  return {
    endlessRewards: run.round > ROUNDS.length,
    prizes: Object.values(w.prizes ?? {}).filter(Boolean).length,
    packs: packModels(run, shopping),
    openPack:
      openKind && opened
        ? {
            kind: openKind,
            name: PACKS[openKind].name,
            cards: opened.cards.map(packCard).map(explain),
          }
        : null,
    ownedCards: run.relics.length,
    gallerySlots: galleryCapacity(run.cardStamps),
    heading: visitor
      ? `Level ${w.nextRound} · ${VISITORS[visitor].name}`
      : next.endless
        ? next.name
        : `Level ${w.nextRound} · ${next.name}${termsOf(run.rung).columns && w.nextRound === ROUNDS.length ? ' · Hard Closing' : ''}`,
    brief: ([1, 2, 3] as const)
      .map(
        (stage) =>
          `${STAGES[stage].name} ${compactScore(stageQuota(next.quota, next.number, stage, run.extraSockets, run.rung))}`,
      )
      .join(' · '),
    pay: w.pay,
    cash: run.cash,
    draft: draft.map(explain),
    draftTaken: w.draftTaken,
    shop: shop.map((card) => (card ? explain(card) : null)),
    rerollCost,
    // Purchases are uncapped for now (design log 2026-12-09).
    picksLeft: null,
    risingPrices: !!w.shopOffers && w.purchases !== undefined,
    canReroll: shopping && !openKind && run.cash >= rerollCost,
    canUndo: shopping && w.undo.length > 0,
    startLabel: `${run.loadedDisc ? DISCS[run.loadedDisc].name + ' · ' : ''}Enter ${next.endless ? next.name : `Level ${w.nextRound}`}`,
    placing,
  };
}

/** What to try against each boss, for the loss screen. */
const BOSS_HINTS: Record<Exclude<BossId, 'auditor'>, string> = {
  customsHouse: 'Watch the toll notches. The opposite rail always pays.',
  seamstress:
    'Dead Seam zeroes crossings: build PLONKS and multiplier on parts and bins before level 5.',
  blank: 'Dull Steel halves plain pegs: more parts, and motifs on the pegs PLONKS hit most.',
  leechKing:
    'Double Drain doubles Rust and Leech losses. A Quotient Peg turns hazards beside it into gains.',
  tyrant: 'Red Sweep crowds the meter: a Steady Hand slows it and a Gilded Notch widens the gold.',
  pendulum:
    'Off Balance leans the board each drop: aim against the lean, and lean on a Vane Magnet.',
};

/** One tip for a lost Contract, chosen from how it went. */
export function hintFor(run: RunState): string {
  if (isHardClosing(run) && (run.closingColumns?.length ?? 0) < HARD_CLOSING_COLUMNS)
    return 'Land in different columns from either end. A crit launches extra chips.';
  const alternate = activeCatcherRule(run);
  const info = roundInfo(run.round, run.seed);
  if (alternate) return info.name + ' · ' + alternate.summary;
  if (info.boss && info.boss !== 'auditor') return BOSS_HINTS[info.boss];
  const crossingRate = run.stats.drops > 0 ? run.stats.crossings / run.stats.drops : 0;
  if (info.rule === 'parityAudit' && crossingRate < 1) {
    return `${BOSSES.auditor.name} halves drops without a rail crossing. Aim near an edge or install a Seam Magnet.`;
  }
  if (crossingRate < 0.5) {
    return 'Crossings flip a PLONK and add PLONKS and multiplier. Edge chutes and Seam Magnets send PLONKS through the rails.';
  }
  if (run.relics.length === 0) {
    return 'Relics act on every drop for the rest of the run. A Twisted Ribbon makes each crossing worth far more.';
  }
  if (run.placements.length <= 3) {
    return 'Open the free Peg Pack at every workshop: each peg adds to every drop that touches it.';
  }
  return 'Multiplier wins late levels: Furnace Pegs and red hits build it, and Parity Amplifiers multiply it after a face change.';
}

/** What the lost level's own drops say about the board, or null with no installed pegs to judge. */
export function runLesson(activity: RoundContributions['activity']): string | null {
  // Judge a peg by all its copies: one busy Mint Peg means Mint Pegs were hit.
  const parts = new Map<PartId, { points: number; hits: number }>();
  for (const { part, points, hits } of Object.values(activity?.sockets ?? {})) {
    const sum = parts.get(part) ?? { points: 0, hits: 0 };
    parts.set(part, { points: sum.points + points, hits: sum.hits + hits });
  }
  if (!parts.size) return null;
  const [best, { points: most }] = [...parts].reduce((x, y) => (y[1].points > x[1].points ? y : x));
  const idle = [...parts].filter(([, sum]) => sum.hits === 0).map(([part]) => PARTS[part].name);
  const lines: string[] = [];
  if (most > 0) lines.push(`Your ${PARTS[best].name} earned the most: ${score(most)} points.`);
  if (idle.length)
    lines.push(
      idle.length > 2
        ? `${idle.length} kinds of peg were never hit.`
        : `${wordList(idle)} ${idle.length > 1 ? 'were' : 'was'} never hit.`,
    );
  return lines.length ? lines.join(' ') : null;
}

/** Cards earned in a run stay out of it, so they are news for the next one. */
const READY = 'New for your next run';

/** `feats` is what the player has done so far, for the cards earned and the closest ones left. */
export function endModel(
  run: RunState,
  level: RoundContributions | null = null,
  lastDrop = '',
  feats?: Feats,
): EndModel {
  const ready = feats ? readyNext(run, feats) : [];
  const info = roundInfo(run.round, run.seed);
  const stats: StatRow[] = [
    { label: 'Total score', value: score(run.stats.totalScore) },
    { label: 'Best drop', value: score(run.stats.bestDrop) },
    { label: 'Levels cleared', value: String(run.roundsCleared) },
    { label: 'Seam crossings', value: String(run.stats.crossings) },
    { label: 'Parts installed', value: String(run.stats.partsInstalled) },
    { label: 'Cash earned', value: money(run.stats.cashEarned) },
  ];
  if (run.phase === 'won') {
    const next = stepAfter(run);
    const reward = next && feats ? rewardFor(feats, boardIdOf(run.cabinetId), next) : null;
    const earns = reward ? ` Earns ${cardName(reward)}.` : '';
    return {
      won: true,
      ...(ready.length && { cards: { label: READY, ids: ready } }),
      headline: 'Victory',
      detail: [
        runTag(run),
        `Contract cleared in ${run.stats.drops} ${run.stats.drops === 1 ? 'drop' : 'drops'}.`,
      ]
        .filter(Boolean)
        .join(' · '),
      ladder: next
        ? { rung: next, text: `${stepName(next)}. ${LADDER[next - 1]!.rule}${earns}` }
        : { rung: null, text: `Every step won on ${BOARDS[boardIdOf(run.cabinetId)].name}.` },
      stats,
      hint: null,
      canEndless: true,
    };
  }
  if (info.endless) {
    stats.push({
      label: 'Endless levels cleared',
      value: String(Math.max(0, run.round - ROUNDS.length - 1)),
    });
    stats.push({ label: 'Endless bonus seals', value: score(run.stats.endlessSeals ?? 0) });
  }
  const round = info.endless ? `Endless ${run.round - ROUNDS.length}` : `Level ${run.round}`;
  const quota = runQuota(run);
  const shortfall = quota - run.roundScore;
  stats.push({ label: 'Final quota', value: `${score(run.roundScore)} / ${score(quota)}` });
  const goal = feats && !ready.length ? nextCards(feats, run.cabinetId) : null;
  return {
    won: false,
    ...(ready.length && { cards: { label: READY, ids: ready } }),
    ...(goal && { cards: { label: `Next · ${goal.how}`, ids: goal.ids } }),
    headline: 'Run over',
    detail: [
      runTag(run),
      round,
      run.stage && STAGES[run.stage].name,
      isHardClosing(run) &&
        `${Math.min(run.closingColumns?.length ?? 0, HARD_CLOSING_COLUMNS)} of ${HARD_CLOSING_COLUMNS} columns lit`,
      shortfall > 0 && `${score(shortfall)} short of quota`,
    ]
      .filter(Boolean)
      .join(' · '),
    stats,
    lesson: [lastDrop, runLesson(level?.activity)].filter(Boolean).join(' ') || null,
    hint: hintFor(run),
    canEndless: false,
  };
}

export function recordRows(records: Records, fresh: readonly string[] = []): StatRow[] {
  const round =
    records.bestRound <= 0
      ? '—'
      : records.bestRound > ROUNDS.length
        ? `Endless ${records.bestRound - ROUNDS.length}`
        : `Level ${records.bestRound}`;
  return [
    { label: 'Runs started', value: String(records.contracts) },
    { label: 'Runs won', value: String(records.wins) },
    {
      label: 'Cards earned',
      value: `${EARNED_CARDS.length - lockedCards(records).length} of ${EARNED_CARDS.length}`,
    },
    ...BOARD_IDS.map((id) => ({
      label: `${BOARDS[id].name} steps won`,
      value: `${highestWon(records.ladder, id)} of ${LADDER.length}`,
    })),
    { label: 'Best drop', value: score(records.bestDrop), fresh: fresh.includes('bestDrop') },
    { label: 'Furthest level', value: round, fresh: fresh.includes('bestRound') },
    {
      label: 'Best run total',
      value: score(records.bestTotal),
      fresh: fresh.includes('bestTotal'),
    },
    { label: 'Seam crossings', value: score(records.crossings) },
  ];
}

/** A one-line summary of a saved run for the Continue button. */
export function savedSummary(run: RunState): string {
  if (run.phase === 'won') return 'Run complete · Endless awaits';
  const round = run.workshop ? run.workshop.nextRound : run.round;
  const title = roundTitle(round, run.seed);
  const where = run.workshop
    ? `Workshop before ${title}`
    : title + (run.stage ? ` · ${STAGES[run.stage].name}` : '');
  return `${where} · ${money(run.cash)}`;
}
