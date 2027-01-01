import {
  mirrorSocket,
  splitStampReward,
  type Cabinet,
  type DiscTrack,
  type Face,
  type LedgerEvent,
  type Peg,
} from '../core/index.ts';
import type { CabinetView } from './cabinetView.ts';
import { pegSignal } from './fx/pegFlares.ts';
import { FACE_GLOW, GUARD_COLOR, HAZARD_COLORS, PART_COLORS, STAMP_COLORS } from './palette.ts';
import { scoreInk } from './scoreTrace.ts';

type Lights = Pick<CabinetView, 'pegPosition' | 'flashPeg' | 'glowFilament'>;

/** The live cabinet and the replay use the same paid operations and strike direction.
 * Only plain sockets have a stored rim. Read the incoming sample for fitted pegs. */
export function contactLight(
  event: Extract<LedgerEvent, { kind: 'contact' }>,
  peg: Peg,
  track?: DiscTrack,
) {
  const i = event.tick - (track?.startTick ?? 0);
  const beforeX = track?.xs[i - 1] ?? peg.x;
  const beforeY = track?.ys[i - 1] ?? peg.y - 1;
  const rim = event.passed ? undefined : (event.rim ?? { x: beforeX - peg.x, y: beforeY - peg.y });
  const split = event.stamp ? splitStampReward(event.stamp, event.ops, event.cash) : null;
  const stamp = split && (split.reward.ops.length || split.reward.cash) ? event.stamp : undefined;
  const signal =
    event.guarded || event.reversed || (event.quotientLinks && event.hazard === 'rift')
      ? 'refund'
      : pegSignal(event);
  const special = event.part !== 'blackHole' && !event.passed ? event.part : null;
  let hitColour = FACE_GLOW[event.face];
  if (event.hazard) hitColour = HAZARD_COLORS[event.hazard];
  if (event.part) hitColour = PART_COLORS[event.part];
  if (stamp) hitColour = STAMP_COLORS[stamp];
  hitColour = scoreInk(event) ?? hitColour;
  if (signal === 'drain') hitColour = 0xe54840;
  if (signal === 'refund') hitColour = GUARD_COLOR;

  return { rim, split, stamp, signal, special, colour: hitColour };
}

export function lightMirror(view: Lights, cabinet: Cabinet, peg: Peg) {
  const target = mirrorSocket(cabinet, peg).id;
  view.flashPeg(target, 1.25, 0xe8b468);
  view.glowFilament(target, 0xe8b468, 0.75);
  return { from: view.pegPosition(peg.id).clone(), to: view.pegPosition(target).clone() };
}

export function lightProof(view: Lights, ids: readonly number[], face: Face = 0) {
  const colour = FACE_GLOW[face];
  const points = ids.map((id) => {
    view.flashPeg(id, 1.35, colour);
    view.glowFilament(id, colour, 0.9);
    return view.pegPosition(id).clone();
  });
  return { points, colour };
}
