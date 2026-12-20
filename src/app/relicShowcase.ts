import {
  AIM,
  EMPTY_BOARD,
  PHYSICS,
  PLONK_RANK,
  activeChoices,
  deriveSeed,
  facingMap,
  hazardMap,
  isExhibit,
  isMotionRelic,
  meterX,
  openPack,
  placementMap,
  simulateDrop,
  stampMap,
  step,
  type Cabinet,
  type DropInput,
  type DropResult,
  type LedgerEvent,
  type RelicId,
  type RunState,
  type ScoreOp,
} from '../core/index.ts';
import { sliceAround, type ShowcaseExample, type ShowcaseSearch } from './pegShowcase.ts';

/**
 * The card did something on this event: its own turn, a pulse or a chip it sent, or its share of
 * a hit or a landing. A card stamp's echo is the stamp's, not the card's.
 */
export function relicCue(id: RelicId, e: LedgerEvent): boolean {
  if (e.kind === 'relic') return e.relic === id && !e.cardStamp;
  if (e.kind === 'pulse' && e.pulseRelic === id) return true;
  if ('sourceRelic' in e && e.sourceRelic === id) return true;
  return 'credits' in e && !!e.credits?.some((c) => c.relic === id);
}

/** Cards that only show with two chips in flight: they answer bumps, pairs and fusions. */
const PAIRED: readonly RelicId[] = [
  'tradingPlaces',
  'binaryStar',
  'hotPotato',
  'quantumEntanglement',
  'billiardResonance',
  'chorusEffect',
  'violetFusion',
  'kingmaker',
  'bookends',
];
/** Cards that answer the cards beside them: their example hangs the player's whole gallery. */
const GALLERY_CARDS: readonly RelicId[] = ['hinge', 'dittoMark'];
/** Cards that act on the house's hazards: their example keeps the next level's. */
const HAZARD_CARDS: readonly RelicId[] = [
  'turnabout',
  'groundingStrap',
  'safetyPin',
  'forbiddenFruit',
];
/**
 * Cards that change how a chip launches or moves, often with nothing in the ledger to point at:
 * a plain stretch of the drop shows them when they never answer an event.
 */
const MOVES: readonly RelicId[] = [
  'heavyCoin',
  'lodestone',
  'solarInversion',
  'ghostReel',
  'antipodeLauncher',
  'twinHopper',
  'goldNotchMitosis',
];

/** What the example sets up beyond a plain drop, so the card has its moment. */
export interface RelicStage {
  readonly discs: number;
  readonly crit: boolean;
  readonly lastDrop: boolean;
  readonly hazards: boolean;
  /** The player's gallery as it hangs, not this card alone. */
  readonly gallery: boolean;
  /** Said on the placard when the example is not a plain drop. */
  readonly note: string | null;
}

export function relicStage(id: RelicId, rank = 0): RelicStage {
  const plain = {
    discs: 1,
    crit: false,
    lastDrop: false,
    hazards: false,
    gallery: false,
    note: null,
  };
  if (id === 'twinHopper')
    return {
      ...plain,
      discs: rank === PLONK_RANK ? 3 : 2,
      lastDrop: true,
      note: "On a level's last drop",
    };
  if (id === 'goldNotchMitosis') return { ...plain, crit: true, note: 'A gold-notch drop' };
  if (PAIRED.includes(id)) return { ...plain, discs: 2, note: 'Two PLONKS in flight' };
  if (GALLERY_CARDS.includes(id)) return { ...plain, gallery: true, note: 'With your gallery' };
  if (HAZARD_CARDS.includes(id))
    return { ...plain, hazards: true, note: "With the next level's hazards" };
  return plain;
}

/** A card the example can show by its motion alone when it never answers an event. */
export function showsInMotion(id: RelicId): boolean {
  return isMotionRelic(id) || MOVES.includes(id);
}

/**
 * The run as its next drop would find it: an open pack set aside and the Workshop left. The
 * board memory, the last path and the settings the card reads all come from here. The run itself
 * is never touched.
 */
export function nextDropState(run: RunState): RunState {
  if (run.phase !== 'workshop' || !run.workshop) return run;
  const pack = openPack(run.workshop);
  const source = pack ? step(run, { type: 'skipPack', pack }).state : run;
  const next = step(source, { type: 'leaveWorkshop' });
  return next.rejected ? run : next.state;
}

/**
 * The drop a new card's showcase plays: plain PLONKS on the player's pegs (ranks, stamps and
 * facings), as the next level opens, with this card alone in the gallery, at its rank. The card
 * keeps what it reads from the run: the board memory, the last drop's path, its own setting, the
 * chord and launch end. Nothing else answers: no other cards or Savants, no card stamps, no special
 * chip, no boss or round rule, and no hazards. The exceptions are the card's own (`relicStage`):
 * hazards for a card that acts on them, the whole gallery for one that answers its neighbours.
 * From the `card-preview` stream, never a real drop's, and with tracks, so the chips are drawn.
 */
export function relicShowcaseDrop(
  next: RunState,
  cab: Cabinet,
  id: RelicId,
  at: number,
  sample: number,
): DropResult {
  const rank = next.relicRanks?.[id] ?? 0;
  const stage = relicStage(id, rank);
  const pawn = next.exhibits?.pawn;
  const choice = isExhibit(id) ? activeChoices(next, cab)[id] : undefined;
  const input: DropInput = {
    cabinet: cab,
    placements: placementMap(next.placements.filter((p) => p.pegId !== pawn)),
    facing: facingMap(next.placements),
    ranks: next.placements,
    stamps: stampMap(next.stamps),
    stampRanks: next.stamps ?? [],
    ...(stage.hazards && { hazards: hazardMap(next.hazards) }),
    ...(stage.gallery
      ? {
          relics: next.relics,
          relicRanks: next.relicRanks ?? {},
          ...(next.cardStamps && { cardStamps: next.cardStamps }),
        }
      : { relics: [id], relicRanks: rank ? { [id]: rank } : {} }),
    ...(isExhibit(id) && {
      exhibits: {
        ...(next.exhibits?.trace && { trace: next.exhibits.trace }),
        ...(choice && { choices: { [id]: choice } }),
      },
    }),
    ...(id === 'euclidsChord' && next.chord && { chord: next.chord }),
    ...(id === 'antipodeLauncher' && next.launchTop && { launchTop: true }),
    ...(id === 'savantGalton' && {
      // The level has not started: no centre chips yet, and no drop clears it.
      galtonRound: { centerChips: 0, pointsToClear: Number.MAX_SAFE_INTEGER },
    }),
    memory: next.boardMemory ?? EMPTY_BOARD,
    discs: stage.discs,
    crit: stage.crit,
    lastDrop: stage.lastDrop,
    stageOpener: true,
    wallet: next.cash,
    roundsCleared: next.roundsCleared,
    x: meterX(cab, at),
    seed: deriveSeed(next.seed, 'card-preview', next.round, sample),
  };
  return simulateDrop(input);
}

/** Presentation budget for a new card's showcase. */
export const RELIC_SHOWCASE = {
  /** Preview drops tried at most: a card answers less often than a peg is hit. */
  samples: 12,
  /** Preview stream samples start here. */
  firstSample: 200,
  /** The plain stretch shown for a card that moves chips, in seconds from launch. */
  motion: 1.6,
} as const;

/**
 * Look for a `relicShowcaseDrop` in which the card does something. Launch points spread over the
 * meter from its middle out; the first drop with the card's turn wins. A card that moves chips
 * and never answers an event falls back to a plain stretch from launch; any other card with no
 * turn in the budget gets no example (null), and the placard stands alone.
 *
 * One preview drop per `advance`, like the peg showcase: the caller runs one a frame. `next` is
 * `nextDropState` of the run that took the card.
 */
export function relicShowcaseSearch(next: RunState, cab: Cabinet, id: RelicId): ShowcaseSearch {
  let stops: number[] | null = null;
  let index = 0;
  let found: ShowcaseExample | null = null;
  let fallback: ShowcaseExample | null = null;
  let done = false;
  const moves = showsInMotion(id);
  return {
    advance() {
      if (done) return true;
      if (!stops) {
        const n = RELIC_SHOWCASE.samples;
        stops = Array.from({ length: n }, (_, i) => Math.round(((i + 0.5) * AIM.span) / n));
        stops.sort((a, b) => Math.abs(a - AIM.span / 2) - Math.abs(b - AIM.span / 2) || a - b);
        return false;
      }
      const at = stops[index];
      if (at === undefined) {
        done = true;
        return true;
      }
      const sample = RELIC_SHOWCASE.firstSample + index;
      const drop = relicShowcaseDrop(next, cab, id, at, sample);
      index++;
      // Prefer the turn where the card pays (Hot Potato's ×1.5 landing, not the token changing hands).
      const turns = drop.ledger.filter((e) => relicCue(id, e));
      const cue = turns.find(pays) ?? turns[0];
      if (cue) {
        found = sliceAround(drop, cue, true, at, sample);
        done = true;
        return true;
      }
      if (moves && !fallback) fallback = motionSlice(drop, at, sample);
      if (index >= stops.length) done = true;
      return done;
    },
    result: () => found ?? fallback,
  };
}

/** A card's turn that changes the score or the cash, not only the state of play. */
function pays(e: LedgerEvent): boolean {
  if (e.kind !== 'relic') return true;
  return e.ops.length > 0 || e.cash !== 0 || !!e.landingBonus;
}

/**
 * The opening stretch of a drop, from launch to a little after its first hit and short of its
 * first crossing: a card that moves chips, shown at work.
 */
function motionSlice(drop: DropResult, at: number, sample: number): ShowcaseExample | null {
  const hit = drop.ledger.find((e) => e.kind === 'contact');
  if (!hit) return null;
  let untilTick = Math.min(
    drop.ticks,
    Math.max(hit.tick, Math.round(RELIC_SHOWCASE.motion * PHYSICS.tickHz)),
  );
  const cross = drop.ledger.find((e) => e.kind === 'cross');
  if (cross) untilTick = Math.min(untilTick, cross.tick - 1);
  if (untilTick < hit.tick) return null;
  return { drop, cue: hit, fromTick: 0, untilTick, special: false, at, sample };
}

/** The whole search at once (tests and tools). */
export function findRelicExample(run: RunState, cab: Cabinet, id: RelicId): ShowcaseExample | null {
  const search = relicShowcaseSearch(nextDropState(run), cab, id);
  while (!search.advance());
  return search.result();
}

/** One line naming what the card did on `e`, for the showcase's placard. */
export function relicLine(id: RelicId, e: LedgerEvent): string {
  const terms: string[] = [];
  const say = (op: ScoreOp): void => {
    if (op.kind === 'addChips') terms.push(`${op.chips >= 0 ? '+' : ''}${op.chips} PLONKS`);
    else if (op.kind === 'addMult')
      terms.push(`${op.milli >= 0 ? '+' : ''}${(op.milli / 1000).toFixed(2)} mult`);
    else terms.push(`×${(op.factorMilli / 1000).toFixed(2)} mult`);
  };
  if (e.kind === 'relic') {
    e.ops.forEach(say);
    if (e.cash > 0) terms.push(`+$${e.cash}`);
    else if (e.cash < 0) terms.push(`−$${-e.cash}`);
    if (e.landingBonus) terms.push(`+${e.landingBonus / 10}% at landing`);
    return [e.fusion ? 'Fusion' : e.note, ...terms].filter(Boolean).join(' · ') || 'It answered';
  }
  if (e.kind === 'pulse') return 'Pulsed a special';
  if (e.kind === 'split') return 'Split off a twin';
  if (e.kind === 'launch') return 'Launched an extra PLONK';
  if ('credits' in e) for (const c of e.credits ?? []) if (c.relic === id) say(c.op);
  const where =
    e.kind === 'bin'
      ? 'On a landing'
      : e.kind === 'contact'
        ? 'On a hit'
        : e.kind === 'cross'
          ? 'On a crossing'
          : e.kind === 'gateFlip'
            ? 'On a flip'
            : null;
  return [where, ...terms].filter(Boolean).join(' · ') || 'It answered';
}
