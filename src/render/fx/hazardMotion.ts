import { hazardApplied, type HazardId, type LedgerEvent } from '../../core/index.ts';

/** Respond on the source post even when a rule acts on a distant rail, pan or bin. */
export function hazardStroke(event: LedgerEvent): number {
  if (event.kind === 'house') {
    if (event.action === 'release') return 0;
    if (event.action === 'load') return event.hazard === 'wetInk' ? 1 : 0.38;
    return 1;
  }
  return event.kind === 'contact' && hazardApplied(event) ? 1 : 0;
}

/** A keyed iron cap can turn or telescope along its spindle. The socket stays fixed.
 * t runs from impact to rest. Return a complete turn to the same register. */
export function hazardMotion(kind: HazardId, t: number, strength: number) {
  const p = Math.min(1, Math.max(0, t));
  const spring = Math.sin(Math.PI * p) * (1 - p) * strength;
  const click = Math.sin(4 * Math.PI * p) * (1 - p) ** 2 * strength;
  let turn = 0,
    radius = 1,
    height = 1;
  switch (kind) {
    case 'rustPeg': // corroded ratchet catches twice
      turn = -0.54 * spring + 0.23 * Math.sin(p * 34) * (1 - p) ** 3 * strength;
      height -= 0.15 * click;
      break;
    case 'leechPeg': // draw in, then let the piston spring back
      radius -= 0.46 * spring;
      height -= 0.68 * spring;
      break;
    case 'rift':
      turn = -2 * Math.PI * (1 - (1 - p) ** 3);
      radius -= 0.38 * spring;
      break;
    case 'toll':
      turn = 1.8 * spring - 0.17 * click;
      break;
    case 'wetInk': // press the seal into the plate
      height -= 0.72 * spring;
      radius += 0.1 * spring;
      break;
    case 'counterweight':
      turn = 0.84 * click;
      break;
    case 'crowdGate':
      height -= 0.32 * click;
      turn = -1.35 * spring;
      break;
    case 'shutter':
      radius -= 0.49 * spring;
      turn = 0.58 * spring;
      break;
  }
  return { turn, radius, height };
}
