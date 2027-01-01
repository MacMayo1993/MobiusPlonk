import {
  AIM,
  EMPTY_BOARD,
  PHYSICS,
  buildPegs,
  deriveSeed,
  facingMap,
  isGuardPeg,
  meterX,
  placementMap,
  simulateDrop,
  stampMap,
  hazardMap,
  HAZARDS,
  type Cabinet,
  type DropResult,
  type HazardId,
  type HazardPlacement,
  type LedgerEvent,
  type PartId,
  type RunState,
  type StampId,
} from '../core/index.ts';
import type { HazardLink } from './hazardLinks.ts';

/**
 * The ledger event that shows a part doing what it is for: what the Field Guide's demo cues on
 * and what the placement showcase plays. Most parts show themselves on a direct hit; the rest
 * on the turn that makes them different.
 */
export function abilityCue(part: PartId, e: LedgerEvent): boolean {
  if (isGuardPeg(part)) return e.kind === 'guard' && e.part === part;
  if (part === 'rubberBandPeg') return e.kind === 'bandBounce';
  if (part === 'compoundPeg') return e.kind === 'contact' && e.part === part && !!e.compounded;
  if (part === 'escrowPeg')
    return e.kind === 'contact' && e.part === part && e.face === 1 && e.pegMemory === 0;
  if (
    part === 'inheritancePeg' ||
    part === 'equalizerPeg' ||
    part === 'vampirePeg' ||
    part === 'conductorPeg'
  )
    return e.kind === 'transfer' && e.part === part;
  return e.kind === 'contact' && e.part === part;
}

/** A hazard the new part answers, and the board it will meet it on (app/hazardLinks.ts). */
export interface ShowcaseHazards {
  readonly hazards: readonly HazardPlacement[];
  readonly links: readonly HazardLink[];
}

/** The ledger event that shows one of these links at work: the hazard was hit, and answered. */
export function linkCue(links: readonly HazardLink[], e: LedgerEvent): boolean {
  if (e.kind === 'guard')
    return links.some((l) => l.socket === e.pegId && l.target === e.hazardId && l.part === e.part);
  return (
    e.kind === 'contact' &&
    !!e.quotientLinks?.some((q) =>
      links.some((l) => l.socket === q.source && l.target === q.target && l.target === e.pegId),
    )
  );
}

/** The event happened at one of these sockets (either end of a Rubber Band). */
export function atSockets(e: LedgerEvent, sockets: readonly number[]): boolean {
  if (e.kind === 'bandBounce') return sockets.includes(e.pegId) || sockets.includes(e.partnerPegId);
  return e.kind !== 'pulse' && 'pegId' in e && sockets.includes(e.pegId);
}

/** A slice of a preview drop that shows a newly placed part at work. */
export interface ShowcaseExample {
  readonly drop: DropResult;
  /** The event the slice is built round. */
  readonly cue: LedgerEvent;
  readonly fromTick: number;
  readonly untilTick: number;
  /** The cue is the part's own turn (`abilityCue`), not only a plain hit on it. */
  readonly special: boolean;
  /** The meter stop and preview sample the drop was launched with, to replay it. */
  readonly at: number;
  readonly sample: number;
}

/** Presentation timing and search budget for the placement showcase. */
export const SHOWCASE = {
  /** Seconds of the drop shown before the cue, and after it. */
  lead: 0.7,
  follow: 1.15,
  /** Preview drops tried at most: each costs a full simulation on the main thread. */
  samples: 8,
  /** And for a part that answers a hazard: the PLONK has to reach both pegs, or the right one. */
  hazardSamples: 24,
  /** Preview stream samples start here, clear of the Workshop's matched releases. */
  firstSample: 100,
  /** Launch points tried are at least this far apart, in cabinet units. */
  spacing: 9,
  hazardSpacing: 4,
} as const;

/**
 * The drop the showcase plays: one plain PLONK on the board as it stands in the Workshop, with
 * the player's pegs (their ranks, stamps and facings) and nothing else. No gallery cards or
 * Savants, no card stamps, no special chip, no house (boss, round rule, hazards) and no board
 * memory: it shows what a hit on the new part does among its neighbours, not the whole kit.
 * From the `peg-preview` stream, never a real drop's, and with tracks, so the chip is drawn.
 *
 * A part that answers a hazard is the exception: its turn needs the coming level's hazards. Each
 * one it answers starts one step short of its penalty, so a single PLONK can set it off.
 */
export function showcaseDrop(
  run: RunState,
  cab: Cabinet,
  at: number,
  sample: number,
  house?: ShowcaseHazards,
): DropResult {
  return simulateDrop({
    ...(house && {
      hazards: hazardMap(house.hazards),
      memory: {
        ...EMPTY_BOARD,
        hazardStacks: Object.fromEntries(house.links.map((l) => [l.target, PRIMED[l.hazard] ?? 0])),
      },
    }),
    cabinet: cab,
    placements: placementMap(run.placements),
    facing: facingMap(run.placements),
    ranks: run.placements,
    stamps: stampMap(run.stamps),
    stampRanks: run.stamps ?? [],
    // The player's cash, not a card: a Ledger Peg reads it.
    wallet: run.cash,
    roundsCleared: run.roundsCleared,
    x: meterX(cab, at),
    seed: deriveSeed(run.seed, 'peg-preview', run.round, sample),
  });
}

/** The count each stacking hazard holds just before it takes its penalty. */
const PRIMED: Partial<Record<HazardId, number>> = {
  toll: HAZARDS.toll.params.notches + 1,
  shutter: HAZARDS.shutter.params.slats,
  counterweight: HAZARDS.counterweight.params.weights - 1,
};

/** An example search spread over frames: one preview drop per `advance`. */
export interface ShowcaseSearch {
  /** Run one more preview drop; true once the search is over. */
  advance(): boolean;
  /** The example found, or null; meaningful once `advance` has returned true. */
  result(): ShowcaseExample | null;
}

/**
 * Look for a `showcaseDrop` that shows the part on `sockets` at work. The drops launch from the
 * meter stops nearest the part first, so the first or second usually hits it. Prefers the
 * part's own turn; falls back to a plain hit; null when nothing reaches it within the budget.
 *
 * Each drop is a full simulation, a few milliseconds on a phone, so the caller runs one per
 * frame while the camera moves in rather than all of them in one frame.
 */
export function showcaseSearch(
  run: RunState,
  cab: Cabinet,
  part: PartId,
  sockets: readonly number[],
  house?: ShowcaseHazards,
): ShowcaseSearch {
  const budget = house ? SHOWCASE.hazardSamples : SHOWCASE.samples;
  // Aegis has to be hit first. The others work from where they stand, so aim at the hazard.
  const aimed = house && part !== 'aegisPeg' ? house.links.map((l) => l.target) : sockets;
  let chosen: number[] | null = null;
  let next = 0;
  let found: ShowcaseExample | null = null;
  let fallback: ShowcaseExample | null = null;
  let done = sockets.length === 0;
  function prepare(): void {
    const pegs = buildPegs(cab);
    let targetX = 0;
    for (const id of aimed) targetX += pegs[id]!.x;
    targetX /= aimed.length;
    // Every stop launches one plain chip here: no crit, no dive.
    const stops: number[] = [];
    for (let at = 0; at <= AIM.span; at++) stops.push(at);
    stops.sort(
      (a, b) => Math.abs(meterX(cab, a) - targetX) - Math.abs(meterX(cab, b) - targetX) || a - b,
    );
    chosen = [];
    for (const at of stops) {
      if (chosen.length === budget) break;
      const x = meterX(cab, at);
      const gap = house ? SHOWCASE.hazardSpacing : SHOWCASE.spacing;
      if (chosen.every((c) => Math.abs(meterX(cab, c) - x) >= gap)) chosen.push(at);
    }
  }
  return {
    advance() {
      if (done) return true;
      if (!chosen) {
        prepare();
        return false;
      }
      const at = chosen[next];
      if (at === undefined) {
        done = true;
        return true;
      }
      const sample = SHOWCASE.firstSample + next;
      const drop = showcaseDrop(run, cab, at, sample, house);
      next++;
      const own = drop.ledger.find((e) =>
        house ? linkCue(house.links, e) : abilityCue(part, e) && atSockets(e, sockets),
      );
      if (own) {
        found = sliceAround(drop, own, true, at, sample);
        done = true;
        return true;
      }
      const plain = fallback
        ? undefined
        : drop.ledger.find(
            (e) => (e.kind === 'contact' || e.kind === 'bandBounce') && atSockets(e, sockets),
          );
      if (plain) fallback = sliceAround(drop, plain, false, at, sample);
      if (next >= chosen.length) done = true;
      return done;
    },
    result: () => found ?? fallback,
  };
}

/**
 * How far past the slice's last tick the playhead stops. Playback fires every event up to the
 * playhead's whole tick, so anything under a tick lets the slice's last events fire and never the
 * one after it (a seam crossing, which would start a band ride). It stays short of half a tick:
 * from the midpoint on, the track sampler draws a seam crossing's cut on the far rail, and the
 * chip would sit there, recoloured, with no crossing played (render/dropTracks.ts).
 */
export const SLICE_EDGE = 0.45;

/**
 * Seconds of the example to play this frame, at playback speed 1. A frame can carry the playhead
 * two ticks or more, so it stops `SLICE_EDGE` past the slice's end.
 */
export function slicePlayable(seconds: number, playhead: number, untilTick: number): number {
  return Math.max(0, Math.min(seconds, (untilTick + SLICE_EDGE - playhead) / PHYSICS.tickHz));
}

/** The whole search at once (tests and tools). */
export function findShowcaseExample(
  run: RunState,
  cab: Cabinet,
  part: PartId,
  sockets: readonly number[],
  house?: ShowcaseHazards,
): ShowcaseExample | null {
  const search = showcaseSearch(run, cab, part, sockets, house);
  while (!search.advance());
  return search.result();
}

/**
 * The stretch of `drop` round `cue`: a little before it, a little after, and clear of the band.
 * A crossing on the cue's own tick stays in (a card can answer it); the playback rides it.
 */
export function sliceAround(
  drop: DropResult,
  cue: LedgerEvent,
  special: boolean,
  at: number,
  sample: number,
): ShowcaseExample {
  let fromTick = Math.max(0, cue.tick - Math.round(SHOWCASE.lead * PHYSICS.tickHz));
  let untilTick = Math.min(drop.ticks, cue.tick + Math.round(SHOWCASE.follow * PHYSICS.tickHz));
  // Keep the band out of it: a crossing starts a ride round the band that swings the camera
  // and holds the playhead. Start after the last crossing before the cue; stop at the next.
  for (const e of drop.ledger) {
    if (e.kind !== 'cross') continue;
    if (e.tick < cue.tick) fromTick = Math.max(fromTick, e.tick + 1);
    else if (e.tick > cue.tick) {
      untilTick = Math.min(untilTick, e.tick - 1);
      break;
    }
  }
  return { drop, cue, fromTick, untilTick, special, at, sample };
}

/** One line naming what the cue paid, for the showcase's nameplate. */
export function exampleLine(e: LedgerEvent): string {
  const terms: string[] = [];
  if ('ops' in e)
    for (const op of e.ops) {
      if (op.kind === 'addChips') terms.push(`${op.chips >= 0 ? '+' : ''}${op.chips} PLONKS`);
      else if (op.kind === 'addMult')
        terms.push(`${op.milli >= 0 ? '+' : ''}${(op.milli / 1000).toFixed(2)} mult`);
      else terms.push(`×${(op.factorMilli / 1000).toFixed(2)} mult`);
    }
  if ('cash' in e && e.cash) terms.push(`+$${e.cash}`);
  if (e.kind === 'guard' && e.bonusMilli) terms.push(`+${e.bonusMilli / 10}% at landing`);
  const what =
    e.kind === 'guard'
      ? `${HAZARDS[e.hazard].name} blocked`
      : e.kind === 'contact' && e.quotientLinks
        ? e.quotientLinks
            .map((q) => `${HAZARDS[q.hazard].name} ${q.hazard === 'rift' ? 'calmed' : 'reversed'}`)
            .join(' + ')
        : e.kind === 'bandBounce'
          ? 'Band bounce'
          : e.kind === 'transfer'
            ? 'Passed on at landing'
            : e.kind === 'contact'
              ? e.face === 0
                ? 'Blue hit'
                : 'Red hit'
              : 'Hit';
  return [what, ...terms].join(' · ');
}

/** The command is already saved. Only the visible rims rewind, even on a paired part. */
export function motifFitting(
  view: {
    setStamps(stamps: ReadonlyMap<number, StampId>): void;
    fitMotif(id: number, progress: number): void;
  },
  sockets: readonly number[],
  before: ReadonlyMap<number, StampId>,
  after: ReadonlyMap<number, StampId>,
) {
  const removal = sockets.some((id) => before.has(id)) ? 0.24 : 0;
  let changed = false;
  const pose = (progress: number) => {
    for (const id of sockets) view.fitMotif(id, progress);
  };
  return {
    open() {
      changed = false;
      view.setStamps(before);
      pose(1);
    },
    fit(progress: number) {
      if (progress < removal) {
        pose(1 - progress / removal);
        return;
      }
      if (!changed) view.setStamps(after);
      changed = true;
      pose((progress - removal) / (1 - removal));
    },
    finish() {
      if (!changed) view.setStamps(after);
      pose(1);
    },
  };
}

/** The close-up can stand alone, as it does when fitting a motif. */
interface ShowcaseFocus {
  /** Set up the original view, including on Replonk. */
  open(): void;
  feature(): void;
  /** Progress through the fitting, from the previous finish to the new one. */
  fit?(progress: number): void;
  /** Camera back out, spotlight off, placard away, example cleared. */
  close(now: boolean): void;
}

export interface ShowcaseHost extends ShowcaseFocus {
  /** Start the example slice on the board. */
  play(example: ShowcaseExample): boolean;
  /** Advance by seconds of example time. True once the slice has finished. */
  step(dt: number): boolean;
  /** Name the example under reduced motion or when the board is busy. */
  reveal(example: ShowcaseExample): void;
}

export const SHOWCASE_BEATS = {
  focus: 1.2,
  feature: 1.4,
  /** Slow the clock before the host clamps it to the recorded slice. */
  speed: 0.5,
} as const;

export type ShowcasePhase = 'focus' | 'feature' | 'example' | 'hold' | 'done';

/** One search per purchase. Replonk rewinds the presentation, even during a pending search. */
export function showcaseTimeline(
  host: ShowcaseHost | ShowcaseFocus,
  search: ShowcaseSearch | null,
  reducedMotion: () => boolean,
) {
  const player = 'play' in host ? host : null;
  let phase: ShowcasePhase = 'focus';
  let clock = 0;
  let fitting = false;
  let example: ShowcaseExample | null | undefined = search ? undefined : null;
  host.open();
  const finish = (now: boolean) => {
    if (phase === 'done') return;
    phase = 'done';
    host.close(now);
  };
  return {
    phase: () => phase,
    active: () => phase !== 'done',
    update(dt: number): void {
      if (phase === 'done' || phase === 'hold') return;
      clock += dt;
      if (example === undefined && search?.advance()) example = search.result();
      switch (phase) {
        case 'focus':
          if (clock >= SHOWCASE_BEATS.focus) {
            phase = 'feature';
            clock = 0;
            host.feature();
            fitting = !!host.fit && !reducedMotion();
            host.fit?.(fitting ? 0 : 1);
          }
          return;
        case 'feature': {
          if (fitting) {
            const progress = reducedMotion() ? 1 : Math.min(1, clock / SHOWCASE_BEATS.feature);
            host.fit?.(progress);
            fitting = progress < 1;
          }
          if (clock < SHOWCASE_BEATS.feature || example === undefined) return;
          if (example && player) {
            if (!reducedMotion() && player.play(example)) {
              phase = 'example';
              return;
            }
            player.reveal(example);
          }
          phase = 'hold';
          return;
        }
        case 'example':
          if (player?.step(dt * SHOWCASE_BEATS.speed)) phase = 'hold';
          return;
      }
    },
    replonk() {
      if (phase === 'done') return;
      clock = 0;
      phase = 'focus';
      host.open();
    },
    next: () => finish(false),
    cancel: () => finish(true),
  };
}

export type ShowcaseTimeline = ReturnType<typeof showcaseTimeline>;
