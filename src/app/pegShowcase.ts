import {
  AIM,
  PHYSICS,
  buildPegs,
  deriveSeed,
  facingMap,
  isGuardPeg,
  meterX,
  placementMap,
  simulateDrop,
  stampMap,
  type Cabinet,
  type DropResult,
  type LedgerEvent,
  type PartId,
  type RunState,
} from '../core/index.ts';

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
  /** Preview stream samples start here, clear of the Workshop's matched releases. */
  firstSample: 100,
  /** Launch points tried are at least this far apart, in cabinet units. */
  spacing: 9,
} as const;

/**
 * The drop the showcase plays: one plain PLONK on the board as it stands in the Workshop, with
 * the player's pegs (their ranks, stamps and facings) and nothing else. No gallery cards or
 * Savants, no card stamps, no special chip, no house (boss, round rule, hazards) and no board
 * memory: it shows what a hit on the new part does among its neighbours, not the whole kit.
 * From the `peg-preview` stream, never a real drop's, and with tracks, so the chip is drawn.
 */
export function showcaseDrop(run: RunState, cab: Cabinet, at: number, sample: number): DropResult {
  return simulateDrop({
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
): ShowcaseSearch {
  let chosen: number[] | null = null;
  let next = 0;
  let found: ShowcaseExample | null = null;
  let fallback: ShowcaseExample | null = null;
  let done = sockets.length === 0;
  function prepare(): void {
    const pegs = buildPegs(cab);
    let targetX = 0;
    for (const id of sockets) targetX += pegs[id]!.x;
    targetX /= sockets.length;
    // Every stop launches one plain chip here: no crit, no dive.
    const stops: number[] = [];
    for (let at = 0; at <= AIM.span; at++) stops.push(at);
    stops.sort(
      (a, b) => Math.abs(meterX(cab, a) - targetX) - Math.abs(meterX(cab, b) - targetX) || a - b,
    );
    chosen = [];
    for (const at of stops) {
      if (chosen.length === SHOWCASE.samples) break;
      const x = meterX(cab, at);
      if (chosen.every((c) => Math.abs(meterX(cab, c) - x) >= SHOWCASE.spacing)) chosen.push(at);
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
      const drop = showcaseDrop(run, cab, at, sample);
      next++;
      const own = drop.ledger.find((e) => abilityCue(part, e) && atSockets(e, sockets));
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
): ShowcaseExample | null {
  const search = showcaseSearch(run, cab, part, sockets);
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
      ? 'Blocked a hazard'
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

/** What the showcase timeline drives: the camera, the board's lights, the placard, the example. */
export interface ShowcaseHost {
  /** Camera and spotlight onto the part; the placard up. */
  open(): void;
  /** Light the pegs the part works with, its field, and flash it. */
  feature(): void;
  /** Start playing the example slice on the board; false if it cannot play here. */
  play(example: ShowcaseExample): boolean;
  /** Advance the example; true once it has played to its end. */
  step(dt: number): boolean;
  /** Name what the example showed without playing it (reduced motion, or no board to play on). */
  reveal(example: ShowcaseExample): void;
  /** Camera back out, spotlight off, placard away, example cleared. `now` skips the easing. */
  close(now: boolean): void;
}

/** Seconds each beat of the showcase holds. */
export const SHOWCASE_BEATS = {
  /** The camera moves in while the example is searched for. */
  focus: 0.8,
  /** The part's links and field light up before the example plays. */
  feature: 0.55,
  /** After the example, before the camera moves back out. */
  after: 0.75,
  /** An example named but not played. */
  told: 2.2,
  /** Nothing to show: the placard alone. */
  plain: 1.5,
} as const;

export type ShowcasePhase = 'focus' | 'feature' | 'example' | 'hold' | 'done';

/**
 * The beats of a placement showcase: focus, feature, the example, a hold, then back out. Driven
 * by `update` from the frame loop. The example search runs one drop per frame until it is done,
 * so no frame carries the whole search. Any press skips straight to the end.
 */
export function showcaseTimeline(
  host: ShowcaseHost,
  search: ShowcaseSearch | null,
  reducedMotion: () => boolean,
) {
  let phase: ShowcasePhase = 'focus';
  let clock = 0;
  let hold = 0;
  let searching = search !== null;
  host.open();
  const finish = (now: boolean) => {
    if (phase === 'done') return;
    phase = 'done';
    host.close(now);
  };
  return {
    phase: () => phase,
    /** Still on screen and taking presses. */
    active: () => phase !== 'done',
    update(dt: number): void {
      if (phase === 'done') return;
      clock += dt;
      if (searching && search!.advance()) searching = false;
      switch (phase) {
        case 'focus':
          if (clock >= SHOWCASE_BEATS.focus) {
            phase = 'feature';
            clock = 0;
            host.feature();
          }
          return;
        case 'feature': {
          if (clock < SHOWCASE_BEATS.feature || searching) return;
          const example = search?.result() ?? null;
          clock = 0;
          if (example && !reducedMotion() && host.play(example)) {
            phase = 'example';
            return;
          }
          if (example) host.reveal(example);
          phase = 'hold';
          hold = example ? SHOWCASE_BEATS.told : SHOWCASE_BEATS.plain;
          return;
        }
        case 'example':
          if (host.step(dt)) {
            phase = 'hold';
            clock = 0;
            hold = SHOWCASE_BEATS.after;
          }
          return;
        case 'hold':
          if (clock >= hold) finish(false);
          return;
      }
    },
    /** A press: move on now. */
    skip: () => finish(false),
    /** Leaving the screen: tear down at once. */
    cancel: () => finish(true),
  };
}

export type ShowcaseTimeline = ReturnType<typeof showcaseTimeline>;
