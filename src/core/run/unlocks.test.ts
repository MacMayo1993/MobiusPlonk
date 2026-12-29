import { describe, expect, it } from 'vitest';
import { cabinetById } from '../cabinet.ts';
import { BOARD_IDS, BOARDS, canDeal } from '../content/boards.ts';
import { DISC_IDS } from '../content/discs.ts';
import { TOP_RUNG } from '../content/ladder.ts';
import { PART_IDS } from '../content/parts.ts';
import { itemRarity } from '../content/rarity.ts';
import { ALL_RELIC_IDS, SAVANT_IDS } from '../content/relics.ts';
import {
  CARD_UNLOCKS,
  EARNED_CARDS,
  lockedCards,
  stepCard,
  type CollectibleId,
} from '../content/unlocks.ts';
import { decodeRun, encodeRun } from '../save/save.ts';
import { draftOffers, packCards, shopOffers, shopStock } from './offers.ts';
import { prizePegs } from './overkill.ts';
import { startContract, type RunState } from './state.ts';
import { step } from './step.ts';

const NEW = lockedCards({ cleared: 0, ladder: {} });
const begin = (seed: number, id: string, locked: readonly CollectibleId[]): RunState => ({
  ...startContract(seed, cabinetById(id)),
  ...(locked.length && { locked }),
});

/** Every card the packs, shelf, free draft and prize dealt over many seeds. */
function dealt(id: string, locked: readonly CollectibleId[]): Set<string> {
  const cabinet = cabinetById(id)!;
  const seen = new Set<string>();
  for (let seed = 1; seed <= 200; seed++) {
    const run = begin(seed, id, locked);
    for (const round of [2, 5, 9]) {
      for (const pack of ['relic', 'plonk'] as const)
        for (const card of packCards(seed, pack, round, 0, [], run)) seen.add(card);
      for (const offer of shopOffers(seed, round, 0, [], run)) {
        seen.add(
          offer.kind === 'part'
            ? offer.part
            : offer.kind === 'relic'
              ? offer.relic
              : offer.kind === 'disc'
                ? offer.disc
                : offer.stamp,
        );
        if (offer.kind === 'part' && offer.stamp) seen.add(offer.stamp);
      }
      const stock = shopStock(seed, round, 0, [], run);
      for (const card of [...stock.relics, stock.part, ...stock.stamps]) seen.add(card);
      for (const part of draftOffers(seed, round, run.placements, 0, cabinet, run)) seen.add(part);
      for (const part of prizePegs({ ...run, round })) seen.add(part);
    }
  }
  return seen;
}

describe('earned cards', () => {
  it('gives every ladder step one card and levels 2 to 7 the rest', () => {
    const steps = BOARD_IDS.flatMap((board) =>
      Array.from({ length: TOP_RUNG }, (_, i) => stepCard(board, i + 1)),
    );
    expect(steps).not.toContain(undefined);
    expect(new Set(steps).size).toBe(18);
    const levels = EARNED_CARDS.filter((id) => 'level' in CARD_UNLOCKS[id].earn!);
    expect(levels).toHaveLength(12);
    expect(EARNED_CARDS).toHaveLength(30);
    // A board never hands out a card it does not sell itself.
    for (const board of BOARD_IDS)
      for (let rung = 1; rung <= TOP_RUNG; rung++)
        expect(BOARDS[board].unsold as readonly string[]).not.toContain(stepCard(board, rung));
  });

  it('opens cards by level on any board and by step on one', () => {
    expect(NEW).toEqual(EARNED_CARDS);
    const four = lockedCards({ cleared: 4, ladder: {} });
    expect(four).not.toContain('vaneMagnet');
    expect(four).toContain('twinHopper');
    const klein = lockedCards({ cleared: 10, ladder: { klein: 2 } });
    expect(klein).not.toContain('kleinLoop');
    expect(klein).not.toContain('binEcho');
    expect(klein).toContain('seamTwin');
    expect(klein).toContain('wormholePair');
    const all = Object.fromEntries(BOARD_IDS.map((id) => [id, TOP_RUNG]));
    expect(lockedCards({ cleared: 10, ladder: all })).toEqual([]);
  });

  it('never deals a locked card, and still deals every open one', () => {
    for (const id of BOARD_IDS) {
      const all = dealt(id, []);
      const some = dealt(id, NEW);
      for (const card of NEW) expect(some).not.toContain(card);
      const open = [...all].filter((card) => !NEW.includes(card as CollectibleId));
      expect(open.filter((card) => !some.has(card))).toEqual([]);
    }
  });

  it('leaves a new player several cards of every rarity', () => {
    const kinds = [
      ['part', PART_IDS],
      ['relic', ALL_RELIC_IDS],
      ['disc', DISC_IDS],
    ] as const;
    for (const id of BOARD_IDS) {
      const run = begin(1, id, NEW);
      for (const [kind, ids] of kinds) {
        const left = new Map<string, number>();
        for (const card of ids as readonly CollectibleId[])
          if (canDeal(run, card)) {
            const rarity = itemRarity(kind, card as never);
            left.set(rarity, (left.get(rarity) ?? 0) + 1);
          }
        if (kind !== 'disc') expect(Math.min(...left.values())).toBeGreaterThanOrEqual(3);
        // A PLONK Pack shows three.
        else expect([...left.values()].reduce((a, b) => a + b)).toBeGreaterThanOrEqual(3);
      }
      expect(SAVANT_IDS.filter((card) => canDeal(run, card)).length).toBeGreaterThanOrEqual(4);
    }
  });

  it('keeps the list for the whole run and refuses a locked Savant prize', () => {
    const start = begin(13, 'starter', NEW);
    const won = step(
      {
        ...start,
        round: 2,
        roundsCleared: 1,
        stage: 3,
        dropsLeft: 1,
        dropIndex: 3,
        roundScore: 1e6,
      },
      { type: 'launch', at: 40 },
    ).state;
    expect(won.phase).toBe('workshop');
    expect(won.locked).toEqual(NEW);
    const prize = {
      ...won,
      workshop: { ...won.workshop!, prizes: { upgrade: false, pack: false, savant: true } },
    };
    const take = (relic: 'savantMobius' | 'savantDali') =>
      step(prize, { type: 'claimSavant', relic });
    expect(take('savantMobius').rejected).toBe('No Savant selection');
    expect(take('savantDali').rejected).toBeUndefined();
  });

  it('saves and loads the list, and refuses one with unknown cards', () => {
    const run = begin(13, 'klein', NEW);
    expect(decodeRun(encodeRun(run))).toEqual(run);
    expect(decodeRun(encodeRun(begin(13, 'klein', [])))!.locked).toBeUndefined();
    for (const locked of [['moonCheese'], [3], 'turnstile'])
      expect(decodeRun(encodeRun({ ...run, locked } as never))).toBeNull();
  });
});
