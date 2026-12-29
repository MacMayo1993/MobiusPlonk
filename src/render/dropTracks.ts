import {
  launchHeight,
  PHYSICS,
  playWidth,
  type Cabinet,
  type DiscTrack,
  type DropFrame,
  type LedgerEvent,
} from '../core/index.ts';
import { drawnDiscRadius } from './coords.ts';
import type { DiscState } from './discsView.ts';
import { trackFinish, type ChipFinish } from './finishes.ts';

/** Pocket-bounce duration after a chip crosses a bin entrance, in simulation ticks (120 Hz). */
export const SETTLE_TICKS = 84;
/** Entry slide ticks as a chip drops through the top (or rises through the bottom) launch slit. */
const ENTRY_TICKS = 16;
/** World depth a lead-in PLONK keeps in front of the gallery glass (past the case front). */
const LEAD_LIFT = 0.34;
/** Cabinet units above the case rim over which it sinks back to the board face. */
const LEAD_SINK = 24;

const POCKET_GRAVITY = 1550;
const FLOOR_RESTITUTION = 0.48;
const WALL_RESTITUTION = 0.62;
const FLOOR_FRICTION = 0.72;
const ROLL_DRAG = 0.96;
const AIR_DRAG_X = 0.994;
const STOP_VY = 45;

export interface LandingTrack {
  readonly tick: number;
  readonly xs: readonly number[];
  readonly ys: readonly number[];
  /** Final settled state at the bottom of a bottom slot, or the top of a top slot. */
  readonly state: DiscState;
}

export interface SettlingChip {
  readonly landing: LandingTrack;
  /** Simulation ticks elapsed since `landing.tick`. */
  age: number;
}

export interface DisplayTrack {
  readonly track: DiscTrack;
  readonly id: number;
  readonly finish: number | undefined;
  /** Offset added to `y` at t=0 so the chip plunges from the Drop bar outside the top rim. */
  readonly entryOffsetY: number;
  readonly braidUntil?: number;
  readonly landing: LandingTrack | undefined;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

function simulatePocketSettle(
  track: DiscTrack,
  id: number,
  left: number,
  width: number,
  top: number,
  bottom: number,
  inset: number,
  row: 'top' | 'bottom',
): { xs: number[]; ys: number[] } {
  const wallPad = inset + 2.5;
  const minX = left + wallPad;
  const maxX = left + width - wallPad;
  const minY = top + inset;
  const maxY = bottom - inset;
  const gDir = row === 'top' ? -1 : 1;
  const floorY = row === 'top' ? minY : maxY;

  const n = track.xs.length;
  let x = clamp(track.xs[n - 1]!, minX, maxX);
  let y =
    row === 'top' ? clamp(track.ys[n - 1]!, minY, bottom) : clamp(track.ys[n - 1]!, top, maxY);

  let vx = 0;
  let vy = 0;
  if (n >= 2) {
    const dx = track.xs[n - 1]! - track.xs[n - 2]!;
    const dy = track.ys[n - 1]! - track.ys[n - 2]!;
    if (Math.abs(dx) <= 100) vx = dx * PHYSICS.tickHz;
    vy = dy * PHYSICS.tickHz;
  }
  // Ensure every chip enters the glass pocket with crisp inward momentum and a subtle rattle.
  if (gDir * vy < 200) vy = gDir * 200;
  vy = clamp(vy, -620, 620);
  if (Math.abs(vx) < 40) vx = ((id + (row === 'top' ? 1 : 0)) % 2 === 0 ? 1 : -1) * 65;
  vx = clamp(vx, -260, 260);

  const dt = 1 / PHYSICS.tickHz;
  const xs = new Array<number>(SETTLE_TICKS + 1);
  const ys = new Array<number>(SETTLE_TICKS + 1);
  xs[0] = x;
  ys[0] = y;

  for (let step = 1; step <= SETTLE_TICKS; step++) {
    vy += POCKET_GRAVITY * gDir * dt;
    x += vx * dt;
    y += vy * dt;
    vx *= AIR_DRAG_X;

    if (x < minX) {
      x = minX;
      vx = Math.abs(vx) * WALL_RESTITUTION;
    } else if (x > maxX) {
      x = maxX;
      vx = -Math.abs(vx) * WALL_RESTITUTION;
    }

    if (gDir === 1) {
      if (y >= maxY) {
        y = maxY;
        if (vy > STOP_VY) {
          vy = -vy * FLOOR_RESTITUTION;
          vx *= FLOOR_FRICTION;
        } else {
          vy = 0;
          vx *= ROLL_DRAG;
        }
      } else if (y < top) {
        y = top;
        vy = Math.abs(vy) * 0.3;
      }
    } else {
      if (y <= minY) {
        y = minY;
        if (vy < -STOP_VY) {
          vy = -vy * FLOOR_RESTITUTION;
          vx *= FLOOR_FRICTION;
        } else {
          vy = 0;
          vx *= ROLL_DRAG;
        }
      } else if (y > bottom) {
        y = bottom;
        vy = -Math.abs(vy) * 0.3;
      }
    }

    xs[step] = x;
    ys[step] = step === SETTLE_TICKS ? floorY : y;
  }

  return { xs, ys };
}

export function prepareTracks(
  cabinet: Cabinet,
  result: DropFrame,
  finish?: number,
  base = 0,
  previous?: readonly DisplayTrack[],
): DisplayTrack[] {
  const bins = new Map<number, Extract<LedgerEvent, { kind: 'bin' }>>();
  for (const event of result.ledger) {
    if (event.kind === 'bin') bins.set(event.discId, event);
  }
  const width = playWidth(cabinet) / cabinet.bins.length;
  const inset = drawnDiscRadius(cabinet);
  const topLaunch = cabinet.launchY;
  const bottomLaunch = launchHeight(cabinet, 1);
  const topEntryY = (cabinet.topBins ? cabinet.topBins.bottom : 0) - 26;
  const bottomEntryY = cabinet.binTop + 26;
  return result.tracks.map((track, index) => {
    // Landed chips never move again in the simulation. Reuse the pocket animation.
    const prior = previous?.[index];
    if (prior?.landing) return { ...prior, track };
    const id = base + track.discId;
    const startY = track.ys[0] ?? 0;
    const isTopLaunch = track.startTick === 0 && Math.abs(startY - topLaunch) < 4;
    const isBottomLaunch =
      track.startTick === 0 && cabinet.topBins !== null && Math.abs(startY - bottomLaunch) < 4;
    const entryOffsetY = isTopLaunch
      ? topEntryY - topLaunch
      : isBottomLaunch
        ? bottomEntryY - bottomLaunch
        : 0;
    // Only fused tracks need a braid. End it at their third physical bounce.
    let bounces = 0;
    const braid =
      track.purpleAt === undefined
        ? {}
        : {
            braidUntil:
              result.ledger.find(
                (e) =>
                  e.kind === 'contact' &&
                  !e.passed &&
                  e.discId === track.discId &&
                  e.tick > track.purpleAt! &&
                  ++bounces === 3,
              )?.tick ?? Infinity,
          };
    const bin = bins.get(track.discId);
    if (!bin) return { track, id, finish, entryOffsetY, ...braid, landing: undefined };
    const left = cabinet.railLeft + bin.bin * width;
    const top = bin.row === 'top' ? cabinet.topBins!.top : cabinet.binTop;
    const bottom = bin.row === 'top' ? cabinet.topBins!.bottom : cabinet.binBottom;
    const { xs, ys } = simulatePocketSettle(track, id, left, width, top, bottom, inset, bin.row);
    const skin = trackFinish(track, bin.tick, finish);
    const state: DiscState = {
      id,
      x: xs[xs.length - 1]!,
      y: ys[ys.length - 1]!,
      face: bin.face,
      resting: true,
      ...(skin !== undefined ? { finish: skin } : {}),
    };
    return {
      track,
      id,
      finish,
      entryOffsetY,
      ...braid,
      landing: { tick: bin.tick, xs, ys, state },
    };
  });
}

/** Sample a landed chip along its pocket-bounce trajectory (`age` in ticks since landing). */
export function sampleLanding(landing: LandingTrack, age: number): DiscState {
  const last = landing.xs.length - 1;
  if (age >= last) return landing.state;
  const clamped = Math.max(0, age);
  const i = Math.floor(clamped);
  const j = Math.min(last, i + 1);
  const f = clamped - i;
  const x = landing.xs[i]! + (landing.xs[j]! - landing.xs[i]!) * f;
  const y = landing.ys[i]! + (landing.ys[j]! - landing.ys[i]!) * f;
  return { ...landing.state, x, y };
}

/**
 * A ledger event with its disc ids moved by the same `base` its tracks were prepared with, so
 * an effect that looks a disc up by id (its position, hiding it for a band ride) finds the chip
 * this drop is drawing, not one an earlier drop left resting under the raw id.
 */
export function offsetDiscIds(event: LedgerEvent, base: number): LedgerEvent {
  if (base === 0 || !('discId' in event)) return event;
  if (event.kind === 'transfer')
    return { ...event, discId: base + event.discId, fromId: base + event.fromId };
  if (event.kind === 'relic' && event.fusion)
    return {
      ...event,
      discId: base + event.discId,
      fusion: { ...event.fusion, otherId: base + event.fusion.otherId },
    };
  if (event.kind === 'relic' && event.partnerId !== undefined)
    return { ...event, discId: base + event.discId, partnerId: base + event.partnerId };
  if ('twinId' in event && event.twinId !== undefined)
    return { ...event, discId: base + event.discId, twinId: base + event.twinId };
  return { ...event, discId: base + event.discId };
}

/** Sample both live paths and the chips already resting in this drop's payout row. */
/**
 * A fall before the drop starts: top-launched PLONKS drop `units` from just under the drop track
 * to the top slit over `ticks` (negative playhead), then hand over to the plunge. Presentation
 * only: the simulation still starts at its launch point at tick 0.
 */
export interface LeadIn {
  readonly units: number;
  readonly ticks: number;
}

/** Where a lead-in fall is `before` ticks ahead of tick 0, relative to the entry point (≤ 0). */
export function leadInOffset(lead: LeadIn, before: number, entryOffsetY: number): number {
  const s = Math.max(0, Math.min(1, 1 - before / lead.ticks));
  // Hermite: at rest at the top, arriving at the plunge's own opening speed.
  const arrive = ((2 * -entryOffsetY) / ENTRY_TICKS) * lead.ticks;
  const reach = lead.units * (3 * s * s - 2 * s * s * s) + arrive * (s * s * s - s * s);
  return -(lead.units - reach);
}

/** A track that falls in from the drop track during a lead-in: a top launch at tick 0. */
export function fallsIn(display: DisplayTrack): boolean {
  return display.entryOffsetY < 0 && display.track.startTick === 0;
}

const withFinish = (skin: ChipFinish | undefined): { finish?: ChipFinish } =>
  skin !== undefined ? { finish: skin } : {};

export function sampleTracks(
  tracks: readonly DisplayTrack[],
  tick: number,
  out: DiscState[],
  ridingId?: number,
  lead?: LeadIn,
): void {
  for (const { track, id, finish, entryOffsetY, landing, braidUntil } of tracks) {
    if (id === ridingId) continue;
    if (tick < 0) {
      // Only a top launch falls in from the drop track; the rest appear at tick 0 as before.
      if (!lead || entryOffsetY >= 0 || track.startTick !== 0) continue; // see fallsIn
      const y = track.ys[0]! + entryOffsetY + leadInOffset(lead, -tick, entryOffsetY);
      out.push({
        id,
        x: track.xs[0]!,
        y,
        // Over the gallery it falls in front of the glass, then sinks into the case at its rim.
        lift: LEAD_LIFT * Math.max(0, Math.min(1, -y / LEAD_SINK)),
        face: track.faces[0] === 1 ? 1 : 0,
        // Dressed as it launches (a loaded Washer or Loaded Die, or the negadisc override), so
        // nothing changes at the slit.
        ...withFinish(trackFinish(track, track.startTick, finish)),
      });
      continue;
    }
    if (landing && tick >= landing.tick) {
      out.push(sampleLanding(landing, tick - landing.tick));
      continue;
    }
    const t = tick - track.startTick;
    const last = track.xs.length - 1;
    if (t < 0 || t > last) continue;
    const i = Math.floor(t);
    const j = Math.min(last, i + 1);
    const f = t - i;
    const x0 = track.xs[i]!,
      x1 = track.xs[j]!;
    const y0 = track.ys[i]!,
      y1 = track.ys[j]!;
    // A rail or an open column is a cut, never a sweep through the middle of the board.
    const cut = Math.abs(x1 - x0) > 100 || Math.abs(y1 - y0) > 100;
    const skin = trackFinish(track, tick, finish);
    const plunge =
      entryOffsetY !== 0 && t < ENTRY_TICKS ? entryOffsetY * (1 - t / ENTRY_TICKS) ** 2 : 0;
    out.push({
      id,
      x: cut ? (f < 0.5 ? x0 : x1) : x0 + (x1 - x0) * f,
      y: (cut ? (f < 0.5 ? y0 : y1) : y0 + (y1 - y0) * f) + plunge,
      ...(track.purpleAt !== undefined && tick >= track.purpleAt && tick < braidUntil!
        ? { braided: true }
        : {}),
      ...(track.bankChanges?.findLast((change) => change.tick <= tick)?.active
        ? { banked: true }
        : {}),
      face: track.faces[f < 0.5 ? i : j] === 1 ? 1 : 0,
      ...(skin !== undefined ? { finish: skin } : {}),
    });
  }
}
