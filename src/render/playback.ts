import { landingCues, type Landing } from './impacts.ts';
import {
  PHYSICS,
  RESOLUTION,
  type Cabinet,
  type DropResult,
  type DropFrame,
  type LedgerEvent,
  type Side,
  type Face,
} from '../core/index.ts';
import {
  fallsIn,
  offsetDiscIds,
  prepareTracks,
  sampleLanding,
  sampleTracks,
  type DisplayTrack,
  type LeadIn,
  type SettlingChip,
} from './dropTracks.ts';
import type { DiscState, DiscsView } from './discsView.ts';

/**
 * Each drop's discs are drawn as `drop × DROP_STRIDE + disc id`, so a round's drops never share
 * a disc id and the chips they land can rest on the board together. The counter restarts with
 * each round, which keeps the pool of chip objects bounded.
 */
const DROP_STRIDE = RESOLUTION.maxLiveDiscs + 2;

export interface RailTouch {
  readonly tick: number;
  readonly side: Side;
  readonly y: number;
  readonly face: Face;
}

/** A loop release can occur at a gate or on a crossing. Only the subsequent
 * same-face bounces snap the chip to the rail inset and turn it back inwards.
 * Read those samples once so fast playback cannot jump over a contact. */
export function railRebounds(drop: DropFrame, cabinet: Cabinet, after = -1): RailTouch[] {
  const touches: RailTouch[] = [];
  const left = Math.fround(cabinet.railLeft + PHYSICS.seamInset);
  const right = Math.fround(cabinet.railRight - PHYSICS.seamInset);
  for (const event of drop.ledger) {
    if (event.kind !== 'loopRelease') continue;
    const track = drop.tracks.find((t) => t.discId === event.discId);
    if (!track) continue;
    const { xs, ys, startTick } = track;
    for (let i = Math.max(event.tick, after) - startTick + 1; i < xs.length; i++) {
      const x = xs[i]!;
      if (x !== left && x !== right) continue;
      // Ignore a cut to the opposite side, for instance a Wormhole exit.
      if (Math.abs(xs[i - 1]! - x) > cabinet.discRadius * 2) continue;
      const side = x === left ? 'left' : 'right';
      if (i + 1 < xs.length && (side === 'left' ? xs[i + 1]! <= x : xs[i + 1]! >= x)) continue;
      touches.push({ tick: startTick + i, side, y: ys[i]!, face: event.face });
    }
  }
  return touches.sort((a, b) => a.tick - b.tick);
}

export interface PlaybackHandlers {
  /** A guide excerpt starts on the recorded track without firing any earlier effects. */
  readonly fromTick?: number;
  /** Keep the final flight on screen until every chip finishes its catcher bounce. */
  readonly waitForLanding?: boolean;
  /** A ledger event, with disc ids already moved onto the ids this drop's discs are drawn as. */
  onEvent(event: LedgerEvent): void;
  onBank?(landing: Landing): void;
  /**
   * A chip landed while a live drop is still being steered. Later chips can still change its
   * score, so its payout is banked only when the drop settles.
   */
  onPending?(row: Landing['row'], bin: number): void;
  /** The live drop settled: every pending landing is final, and banks now. */
  onSettle?(): void;
  onRebound?(touch: RailTouch): void;
  /** The exact display tracks, including pocket bounces, before the player releases them. */
  onRecord?(tracks: readonly DisplayTrack[]): void;
  onFinish(result: DropResult): void;
}

// At 4× the longest normal frame (100 ms) consumes 48 ticks. A small surplus
// builds a buffer during the fall and gets final payout cues ready before banking.
const AUTO_BATCH = 64;

export interface LivePlayback {
  /** Only neutral launches may simulate beyond the next visible sample. */
  readonly automatic?: boolean;
  readonly frame: DropFrame;
  advance(tick: number): DropResult | undefined;
}

export interface Playback {
  tick(): number;
  /** Restore the saved playhead after the Field Guide returns the cabinet. */
  redraw(): void;
  trackOf(id: number): DropResult['tracks'][number] | undefined;
  /**
   * Play a drop; `finish` dresses every disc in it (a negadisc). `leadUnits` lets top-launched
   * PLONKS fall that far (cabinet units) from the drop track before tick 0.
   */
  start(
    result: DropResult | LivePlayback,
    handlers: PlaybackHandlers,
    finish?: number,
    leadUnits?: number,
  ): void;
  /** Finish immediately. For a live drop the remaining ticks run with neutral steering. */
  skip(): void;
  /** Sweep the chips this round's earlier drops left resting, and restart the id counter. */
  clearResting(): void;
  /** Number of landed chips currently resting in the payout slots. */
  restingCount(): number;
  /** Convert the latest simulated ID to the renderer’s unique ID for this stage. */
  displayedId(discId: number): number;
  /** The inverse: the current drop's own disc id for an id its events and chips carry. */
  ledgerId(shownId: number): number;
  holdImpact(seconds: number): void;
  setSpeed(speed: number): void;
  isPlaying(): boolean;
  update(dt: number): void;
  /**
   * Seconds of the drop the last update played, measured from how far the playhead moved: more than
   * the frame at 2× or 4×, less when a hold or a crossing cut it short, and none while a ride plays.
   * Anything that reads speed off the picture needs this, not the frame.
   */
  played(): number;
}

/**
 * Plays a recorded or live drop. The playhead is in simulation ticks and advances with frame time
 * (slowed by the director during a band ride) × speed; this is the only place presentation
 * time meets simulation time.
 */
export function createPlayback(
  discs: Pick<DiscsView, 'sync'>,
  cabinet: Cabinet,
  isRiding: () => boolean = () => false,
): Playback {
  let result: DropFrame | null = null;
  let settled: DropResult | undefined;
  let live: LivePlayback | undefined;
  let finish: number | undefined;
  let handlers: PlaybackHandlers | null = null;
  let playhead = 0;
  let nextEvent = 0;
  let rebounds: RailTouch[] = [];
  let nextRebound = 0;
  let finishTick = 0;
  let speed = 1;
  let played = 0;
  let hold = 0,
    cooldown = 0,
    stops = 0;
  let deposits: ReturnType<typeof landingCues> | undefined;
  let lead: LeadIn | undefined;
  let tracks: ReturnType<typeof prepareTracks> = [];
  /** Chips landed by this round's earlier drops; they stay on the board until it is swept. */
  const resting: SettlingChip[] = [];
  let drop = 0;
  /** The current drop's `drop × DROP_STRIDE`: its tracks and its events both use it. */
  let base = 0;

  const emitUntil = (tick: number): boolean => {
    while (result && nextEvent < result.ledger.length && result.ledger[nextEvent]!.tick <= tick) {
      const event = result.ledger[nextEvent++]!;
      handlers?.onEvent(offsetDiscIds(event, base));
      if (event.kind === 'bin' && !settled) handlers?.onPending?.(event.row, event.bin);
      if (!Number.isFinite(tick)) continue;
      const deposit = deposits?.get(event);
      if (deposit) handlers?.onBank?.(deposit);
      if (speed === 0 || hold > 0 || (event.kind === 'cross' && isRiding())) {
        playhead = event.tick;
        return true;
      }
    }
    return false;
  };

  const updateFinish = (): void => {
    finishTick = settled?.ticks ?? Infinity;
    if (handlers?.waitForLanding && settled) {
      for (const { landing } of tracks) {
        if (landing) finishTick = Math.max(finishTick, landing.tick + landing.xs.length - 1);
      }
    }
  };

  const advance = (until: number): void => {
    if (!live || !result || until <= result.ticks) return;
    const previousTick = result.ticks;
    settled = live.advance(until);
    result = settled ?? live.frame;
    tracks = prepareTracks(cabinet, result, finish, base, tracks);
    if (handlers?.onRebound) rebounds.push(...railRebounds(result, cabinet, previousTick));
    if (!settled) return;
    live = undefined;
    updateFinish();
    handlers?.onSettle?.();
    if (handlers?.onBank && Number.isFinite(until)) {
      // An early catcher can still be affected by later operations. Bank the final
      // amount once, even if its last event has already played.
      deposits = landingCues(settled);
      for (let i = 0; i < nextEvent; i++) {
        const deposit = deposits.get(settled.ledger[i]!);
        if (deposit) handlers.onBank(deposit);
      }
    }
  };

  const end = (snap = false): void => {
    if (snap) advance(Infinity);
    if (!settled) return;
    emitUntil(Infinity);
    if (snap) {
      for (const chip of resting) chip.age = Infinity;
    }
    // Hand this drop's landed chips to the resting set before the tracks go, so they finish
    // their pocket bounce and keep their place in the bins while the next drop plays.
    for (const { landing } of tracks) {
      if (landing) {
        resting.push({ landing, age: snap ? Infinity : Math.max(0, playhead - landing.tick) });
      }
    }
    handlers?.onRecord?.(tracks);
    tracks = [];
    rebounds = [];
    draw(Infinity);
    const done = settled;
    settled = undefined;
    const h = handlers;
    result = null;
    handlers = null;
    deposits = undefined;
    hold = 0;
    h?.onFinish(done);
  };

  /** Move earlier drops' chips on through their pocket bounce; false once all are still. */
  const settle = (ticks: number): boolean => {
    let settling = false;
    for (const chip of resting) {
      if (chip.age >= chip.landing.xs.length - 1) continue;
      chip.age += ticks;
      settling = true;
    }
    return settling;
  };

  const draw = (tick = playhead): void => {
    const states: DiscState[] = [];
    sampleTracks(tracks, tick, states, undefined, lead);
    for (const chip of resting) states.push(sampleLanding(chip.landing, chip.age));
    discs.sync(states);
  };

  return {
    tick: () => playhead,
    redraw: () => draw(),
    trackOf: (id) => tracks.find((t) => t.id === id)?.track,
    start(source, nextHandlers, nextFinish, leadUnits = 0) {
      finish = nextFinish;
      live = 'advance' in source ? source : undefined;
      settled = 'advance' in source ? undefined : source;
      const next = 'advance' in source ? source.frame : source;
      result = next;
      handlers = nextHandlers;
      deposits = nextHandlers.onBank && settled ? landingCues(settled) : undefined;
      hold = cooldown = stops = 0;
      base = drop * DROP_STRIDE;
      tracks = prepareTracks(cabinet, next, nextFinish, base);
      updateFinish();
      drop++;
      nextEvent = 0;
      nextRebound = 0;
      rebounds = handlers.onRebound ? railRebounds(next, cabinet) : [];
      // Free-fall time for the distance, a little quickened so the drop never drags.
      // Only a drop with a top launch has a fall to show: an Antipode or Pendulum drop that
      // launches only from the bottom starts at once.
      const ticks =
        leadUnits > 0 && tracks.some(fallsIn)
          ? Math.round(0.75 * Math.sqrt((2 * leadUnits) / PHYSICS.gravity) * PHYSICS.tickHz)
          : 0;
      lead = ticks > 0 ? { units: leadUnits, ticks } : undefined;
      playhead = nextHandlers.fromTick ?? -ticks;
      while (nextEvent < next.ledger.length && next.ledger[nextEvent]!.tick < playhead) nextEvent++;
      while (nextRebound < rebounds.length && rebounds[nextRebound]!.tick < playhead) nextRebound++;
      if (playhead >= 0) emitUntil(playhead);
      draw();
    },
    skip: () => end(true),
    clearResting() {
      resting.length = 0;
      drop = 0;
      discs.sync([]);
    },
    restingCount: () => resting.length,
    displayedId: (id) => base + id,
    ledgerId: (id) => id - base,
    holdImpact(seconds) {
      // A fully equipped board can trigger hundreds of effects per drop.
      if (speed !== 1 || seconds <= 0 || cooldown > 0 || stops >= 3 || isRiding()) return;
      hold = Math.min(seconds, 0.055);
      cooldown = 0.9;
      stops++;
    },
    setSpeed(next) {
      if (next !== 1) hold = 0;
      speed = next;
    },
    isPlaying: () => result !== null,
    played: () => played,
    update(dt) {
      played = 0;
      cooldown = Math.max(0, cooldown - dt);
      if (hold > 0) {
        const paused = Math.min(dt, hold);
        hold -= paused;
        dt -= paused;
        if (dt <= 0) return;
      }
      const step = dt * speed * PHYSICS.tickHz;
      if (!result) {
        played = dt * speed;
        if (settle(step)) draw();
        return;
      }
      if (speed === 0 || isRiding()) return;
      const from = playhead;
      playhead += step;
      // The next integer sample brackets the visual interpolation point.
      const needed = Math.ceil(playhead);
      advance(live?.automatic ? Math.max(needed, result.ticks + AUTO_BATCH) : needed);
      const interrupted = emitUntil(Math.floor(playhead));
      // An event can pull the playhead back to its own tick. Everything on the board moves by what is
      // left, earlier drops' chips too, so one figure is true of every chip in the frame.
      const moved = Math.max(0, playhead - from);
      played = moved / PHYSICS.tickHz;
      settle(moved);
      // A ride can stop the playhead mid-frame. Never light a later bounce early or on Skip.
      while (nextRebound < rebounds.length && rebounds[nextRebound]!.tick <= playhead) {
        const rebound = rebounds[nextRebound++]!;
        handlers?.onRebound?.(rebound);
      }
      if (!interrupted && playhead >= finishTick) end(false);
      else draw();
    },
  };
}
