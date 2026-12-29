import { describe, expect, it } from 'vitest';
import { cabinetById } from '../cabinet.ts';
import { BOARD_IDS, BOARDS, type BoardId } from '../content/boards.ts';
import { decodeRun, encodeRun } from '../save/save.ts';
import { draftOffers, packCards, shopOffers } from './offers.ts';
import { startContract, type RunState, type Workshop } from './state.ts';
import { step } from './step.ts';

/** Every card id the packs, the shelf and the free draft deal over many seeds. */
function dealt(id: BoardId): Set<string> {
  const cabinet = cabinetById(id)!;
  const seen = new Set<string>();
  for (let seed = 1; seed <= 250; seed++) {
    const run = startContract(seed, cabinet);
    for (const pack of ['relic', 'plonk'] as const)
      for (const card of packCards(seed, pack, 4, 0, [], run)) seen.add(card);
    for (const offer of shopOffers(seed, 4, 0, [], run))
      seen.add(
        offer.kind === 'part'
          ? offer.part
          : offer.kind === 'relic'
            ? offer.relic
            : offer.kind === 'disc'
              ? offer.disc
              : offer.stamp,
      );
    for (const part of draftOffers(seed, 4, run.placements, 0, cabinet)) seen.add(part);
  }
  return seen;
}

describe('a Contract on each board', () => {
  it('drops, saves and loads', () => {
    for (const id of BOARD_IDS) {
      const { state, rejected } = step(startContract(5, cabinetById(id)), {
        type: 'launch',
        at: 40,
      });
      expect(rejected).toBeUndefined();
      expect(state.dropIndex).toBe(1);
      expect(decodeRun(encodeRun(state))).toEqual(state);
      expect(state.cabinetId).toBe(id);
    }
  });

  it('never deals a card the board cannot pay', () => {
    const cylinder = dealt('cylinder');
    const first = dealt('starter');
    for (const id of BOARDS.cylinder.unsold) {
      expect(first).toContain(id);
      expect(cylinder).not.toContain(id);
    }
    expect(cylinder).toContain('kleinBottle');
  });

  it('will not hand over a Savant the board cannot pay', () => {
    const claim = (id: BoardId) => {
      const base = startContract(5, cabinetById(id));
      const workshop: Workshop = {
        nextRound: 4,
        purchases: 0,
        pay: 0,
        draft: [],
        draftTaken: true,
        shopOffers: [],
        shopRelics: [],
        shopPart: null,
        shopStamps: [],
        rerolls: 0,
        pending: null,
        undo: [],
        prizes: { savant: true, pack: false },
      };
      const shop: RunState = { ...base, phase: 'workshop', workshop };
      return step(shop, { type: 'claimSavant', relic: 'savantEuclid' });
    };
    expect(claim('starter').state.relics).toEqual(['savantEuclid']);
    expect(claim('cylinder').rejected).toBe('No Savant selection');
  });
});
