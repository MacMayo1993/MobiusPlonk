import {
  cabinetById,
  socketsFor,
  openPack,
  sameSockets,
  soldOn,
  startContract,
  step,
  type Cabinet,
  type PartId,
  type Placement,
  type RunState,
} from '../core/index.ts';
import type { MintPlacement, MintState } from './mint.ts';

export interface InventionPick {
  source: number;
  part: PartId;
  target: number;
}

/** Show each installed invention once, even when it occupies a mirror pair. */
export function inventions(mint: MintState, excludeOpening = false): MintPlacement[] {
  const cabinet = cabinetById(mint.cabinetId)!;
  return mint.placements.filter((p) => {
    if ((excludeOpening && p.onLoan) || (p.starter && !p.rank)) return false;
    const ids = socketsFor(cabinet, p.part, p.pegId);
    return (
      ids?.[0] === p.pegId &&
      ids.every((id) =>
        mint.placements.some((other) => other.pegId === id && other.part === p.part),
      )
    );
  });
}

export function inventionSockets(
  cabinet: Cabinet,
  part: PartId,
  target: number,
  board: readonly Placement[],
) {
  const sockets = socketsFor(cabinet, part, target);
  return sockets && sockets.every((id) => !board.some((p) => p.pegId === id)) ? sockets : null;
}

/** What the Mint can send to `cabinetId`: the sockets must match, and the board must pay the part. */
export function inventionsFor(
  mint: MintState,
  cabinetId: string,
  excludeOpening = false,
): MintPlacement[] {
  if (!sameSockets(cabinetById(mint.cabinetId)!, cabinetById(cabinetId)!)) return [];
  return inventions(mint, excludeOpening).filter((p) => soldOn(cabinetId, p.part));
}

function transferred(mint: MintState, run: RunState, pick: InventionPick): Placement[] {
  const source = inventionsFor(mint, run.cabinetId, run.mintOpening).find(
    (p) => p.pegId === pick.source && p.part === pick.part,
  );
  if (!source) throw Error('The selected Mint invention has changed.');
  const sockets = inventionSockets(
    cabinetById(run.cabinetId)!,
    source.part,
    pick.target,
    run.placements,
  );
  if (!sockets) throw Error('Choose an empty socket that fits this invention.');
  return sockets.map((pegId) => ({
    pegId,
    part: source.part,
    ...(source.rank ? { rank: source.rank } : {}),
    ...(source.facing !== undefined ? { facing: source.facing } : {}),
  }));
}

export function startWithInvention(
  seed: number,
  mint: MintState,
  pick?: InventionPick,
  cabinetId = mint.cabinetId,
  rung = 1,
): RunState {
  const cabinet = cabinetById(cabinetId)!;
  const starter = startContract(seed, cabinet, undefined, rung);
  if (!pick) return { ...starter, mintOpening: false };
  const added = transferred(mint, starter, pick);
  const placements = [...starter.placements, ...added];
  return { ...startContract(seed, cabinet, placements, rung), mintOpening: true };
}

export function canTradeDraft(run: RunState): boolean {
  const shop = run.workshop;
  return (
    run.phase === 'workshop' &&
    run.mintOpening !== undefined &&
    !run.mintDelivered &&
    run.roundsCleared === 3 &&
    shop?.nextRound === 4 &&
    shop.rerolls === 0 &&
    openPack(shop) === null &&
    !shop.draftTaken
  );
}

export function tradeDraft(run: RunState, mint: MintState, pick: InventionPick): RunState {
  if (!canTradeDraft(run)) throw Error('The level-three free pack is no longer available.');
  const added = transferred(mint, run, pick);
  // Use normal draft placement so peg memory, stats and the spent free pick follow shop rules.
  const result = step(
    {
      ...run,
      phase: 'placing',
      workshop: { ...run.workshop!, pending: { source: 'draft', part: pick.part, price: 0 } },
    },
    { type: 'place', pegId: pick.target },
  );
  if (result.rejected) throw Error(result.rejected);
  const next = result.state;
  return {
    ...next,
    mintDelivered: true,
    placements: next.placements.map((p) => added.find((a) => a.pegId === p.pegId) ?? p),
    workshop: { ...next.workshop!, undo: [] },
  };
}
