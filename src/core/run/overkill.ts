import { OVERKILL, levelQuota, stageQuota } from '../content/contract.ts';
import { PARTS, PART_IDS } from '../content/parts.ts';
import { soldOn } from '../content/boards.ts';
import { itemRarity } from '../content/rarity.ts';
import { createRng, deriveSeed } from '../rng.ts';
import type { RunState } from './state.ts';

export type Prizes = {
  readonly upgrade?: boolean;
  readonly pack?: boolean;
  readonly savant?: boolean;
};

/** Only a completed Closing earns rewards. The same quota is used after a win enters Endless. */
export function overkill(run: RunState) {
  const quota = stageQuota(levelQuota(run.round), run.round, run.stage, run.extraSockets, run.rung);
  const multiple = run.stage === 1 || run.stage === 2 ? 0 : Math.floor(run.roundScore / quota);
  const seals = Number(multiple >= OVERKILL.first) + 2 * Number(multiple >= OVERKILL.second);
  return {
    multiple,
    seals,
    prizes: {
      upgrade: multiple >= OVERKILL.upgrade,
      pack: multiple >= OVERKILL.pack,
      savant: multiple >= OVERKILL.savant,
    },
  };
}
export function prizePegs(run: RunState) {
  return createRng(deriveSeed(run.seed, 'overkill', run.round))
    .shuffle(
      PART_IDS.filter(
        (id) =>
          PARTS[id].rarity === 'rare' &&
          soldOn(run.cabinetId, id) &&
          ['rare', 'epic', 'legendary'].includes(itemRarity('part', id)),
      ),
    )
    .slice(0, OVERKILL.cards);
}
