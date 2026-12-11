/**
 * The drop meter (content/aim.ts): where a Contract drop starts and what kind of drop it is.
 *
 * Each drop's meter is laid out from its own stream, ('aim', round, dropIndex), so the zones
 * are known before the player commits and never depend on the drop's physics stream. The
 * player's stop is part of the launch command as a whole number of thousandths, so a drop is
 * still decided by its seed and its inputs. The sweep is drawn and timed by the presentation;
 * `meterPosition` is the shared clock-to-position rule so the two always agree.
 */

import { cabinetById, playWidth, type Cabinet } from '../cabinet.ts';
import { encounter, visitorFor } from './visitors.ts';
import { AIM } from '../content/aim.ts';
import { PLONK_RANK } from '../content/upgrades.ts';
import { BOSSES } from '../content/bosses.ts';
import { ROUND_RULES } from '../content/contract.ts';
import { RELICS } from '../content/relics.ts';
import { MILLI, mulMilli, roundHalfUp } from '../fixed.ts';
import { createRng, deriveSeed } from '../rng.ts';
import { roundInfo, type RunState } from './state.ts';

/** Crit adds a disc to the drop; red and rail-edge void zones make it a negadisc. */
export type MeterZoneKind = 'crit' | 'red' | 'void';

export interface MeterZone {
  readonly kind: MeterZoneKind;
  /** First position inside the zone. */
  readonly from: number;
  /** First position past the zone. */
  readonly to: number;
}

export interface Meter {
  /** Ordered left to right; zones never overlap. */
  readonly zones: readonly MeterZone[];
  /** One pass from rail to rail, in milliseconds. */
  readonly sweepMs: number;
}

/** What a stop on the meter did. */
export interface Aim {
  readonly at: number;
  readonly zone: MeterZoneKind | null;
}

/** The meter for the Contract's next drop. */
export function meterFor(state: RunState): Meter {
  const covered =
    visitorFor(state.seed, state.round) === 'curator'
      ? encounter(state, cabinetById(state.cabinetId)!).covered
      : [];
  const owned = (id: keyof typeof RELICS): boolean =>
    state.relics.includes(id) && !covered.includes(state.relics.indexOf(id));
  const info = roundInfo(state.round, state.seed);
  let speed = MILLI;
  if (info.rule === 'highTension') speed = mulMilli(speed, ROUND_RULES.highTension.meterSpeedMilli);
  if (info.boss === 'tyrant') speed = mulMilli(speed, BOSSES.tyrant.params.meterSpeedMilli);
  if (owned('steadyHand'))
    speed = mulMilli(
      speed,
      state.relicRanks?.steadyHand === PLONK_RANK ? 500 : RELICS.steadyHand.params.meterSpeedMilli,
    );
  const critWidth = owned('gildedNotch')
    ? mulMilli(
        AIM.critWidth,
        state.relicRanks?.gildedNotch === PLONK_RANK
          ? 3000
          : RELICS.gildedNotch.params.critWidthMilli,
      )
    : AIM.critWidth;
  const red =
    (info.endless ? AIM.endlessRedZones : (AIM.redZones[state.round - 1] ?? 0)) +
    (info.boss === 'tyrant' ? BOSSES.tyrant.params.extraRedZones : 0);
  return {
    zones: meterLayout(deriveSeed(state.seed, 'aim', state.round, state.dropIndex), critWidth, red),
    sweepMs: roundHalfUp((AIM.sweepMs * MILLI) / speed),
  };
}

/**
 * Rail-edge black Non-Orientable Zones on both ends, plus one crit notch and `redZones` red zones
 * in a random order inside the safe interior, with `AIM.gap` always clear between two zones.
 */
export function meterLayout(seed: number, critWidth: number, redZones: number): MeterZone[] {
  const edge = AIM.nonOrientableWidth;
  const leftVoid: MeterZone = { kind: 'void', from: 0, to: edge };
  const rightVoid: MeterZone = { kind: 'void', from: AIM.span - edge, to: AIM.span };
  const innerStart = edge + AIM.gap;
  const innerSpan = AIM.span - 2 * innerStart;
  const rng = createRng(seed);
  const wanted: { kind: MeterZoneKind; width: number }[] = [{ kind: 'crit', width: critWidth }];
  for (let i = 0; i < redZones; i++) wanted.push({ kind: 'red', width: AIM.redWidth });
  const need = (): number =>
    wanted.reduce((sum, z) => sum + z.width, 0) + AIM.gap * (wanted.length - 1);
  while (wanted.length > 1 && need() > innerSpan) wanted.pop();
  if (need() > innerSpan) return [leftVoid, rightVoid];
  const order = rng.shuffle(wanted);
  const slack = innerSpan - need();
  const cuts = order.map(() => rng.int(slack + 1)).sort((a, b) => a - b);
  const zones: MeterZone[] = [leftVoid];
  let from = innerStart;
  order.forEach((zone, i) => {
    from += cuts[i]! - (cuts[i - 1] ?? 0);
    zones.push({ kind: zone.kind, from, to: from + zone.width });
    from += zone.width + AIM.gap;
  });
  zones.push(rightVoid);
  return zones;
}

/** The zone under a meter position, if any. */
export function zoneAt(meter: Meter, at: number): MeterZoneKind | null {
  for (const zone of meter.zones)
    if (at >= zone.from && (at < zone.to || (at === AIM.span && zone.to === AIM.span)))
      return zone.kind;
  return null;
}

/** A stop on the meter as a whole position on it: truncated and kept on the line. */
export function meterStop(at: number): number {
  return Math.max(0, Math.min(AIM.span, Math.trunc(at)));
}

/**
 * Where the marker is `elapsedMs` after it set off from the left rail: it sweeps to the right
 * rail in `sweepMs`, back in another `sweepMs`, and so on.
 */
export function meterPosition(elapsedMs: number, sweepMs: number): number {
  const period = 2 * sweepMs;
  const t = ((elapsedMs % period) + period) % period;
  const along = t <= sweepMs ? t / sweepMs : 2 - t / sweepMs;
  return meterStop(roundHalfUp(along * AIM.span));
}

/** The launch point, in cabinet units, for a meter position. */
export function meterX(cabinet: Cabinet, at: number): number {
  const line = playWidth(cabinet) - 2 * AIM.inset;
  return cabinet.railLeft + AIM.inset + (line * at) / AIM.span;
}
