import { describe, it, expect } from 'vitest';
import {
  startContract,
  step,
  encodeRun,
  decodeRun,
  shopOfferPrice,
  buildPegs,
  STARTER_CABINET,
  neighbourSockets,
  shopOffers,
  packCards,
  type Exhibit,
  type RunState,
  type ShopOffer,
} from '../index.ts';

function cleared(state: RunState) {
  return step({ ...state, stage: 3, roundScore: 1000000 }, { type: 'launch', at: 400 }).state;
}
function workshop(offers: (ShopOffer | null)[] = []): RunState {
  const state = cleared({ ...startContract(33), relics: ['pawnShop', 'layaway'], cash: 60 });
  return offers.length ? { ...state, workshop: { ...state.workshop!, shopOffers: offers } } : state;
}
function choose(s: RunState, id: Exhibit, ...values: number[]) {
  return step(s, { type: 'configure', id, values });
}
function resume(s: RunState) {
  const restored = decodeRun(encodeRun(s));
  expect(restored).toEqual(s);
  return restored!;
}

describe('Workshop and drop choices', () => {
  it('pawns a single part once, preserves the original through reload and unlocks it at Closing', () => {
    const w = workshop(),
      p = w.placements[0]!;
    const pawned = resume(choose(w, 'pawnShop', p.pegId).state);
    expect(pawned.cash).toBe(w.cash + 4);
    expect(choose(pawned, 'pawnShop', w.placements[1]!.pegId).rejected).toBeTruthy();
    expect(step(pawned, { type: 'undo' }).state).toMatchObject(w);
    const next = step(pawned, { type: 'leaveWorkshop' }).state;
    expect(next.exhibits?.pawn).toBe(p.pegId);
    const done = cleared(next);
    expect(done.exhibits?.pawn).toBeUndefined();
    expect(done.placements).toContainEqual(p);
  });

  it('locks the price, keeps the deposit through reroll and handles cancel, payment, undo and expiry', () => {
    const offer = { kind: 'part', part: 'mint' } as const;
    const w = workshop([offer, null, null]);
    const held = resume(choose(w, 'layaway', 0).state);
    expect(held.cash).toBe(w.cash - 1);
    expect(held.exhibits?.hold?.price).toBe(Math.max(1, shopOfferPrice(offer, 0) - 3));
    expect(step(held, { type: 'collectHold' }).rejected).toBeTruthy();
    expect(step(held, { type: 'undo' }).state).toMatchObject(w);
    const rerolled = step(held, { type: 'reroll' }).state;
    const due = resume(cleared(step(rerolled, { type: 'leaveWorkshop' }).state));
    expect(due.exhibits?.hold).toEqual(held.exhibits?.hold);
    const placing = resume(step(due, { type: 'collectHold' }).state);
    expect(placing.phase).toBe('placing');
    expect(step(placing, { type: 'cancelPlacement' }).state.exhibits?.hold).toEqual(
      held.exhibits?.hold,
    );
    const bought = resume(step(placing, { type: 'place', pegId: 1 }).state);
    expect(bought.cash).toBe(due.cash - held.exhibits!.hold!.price);
    expect(bought.exhibits?.hold).toBeUndefined();
    expect(step(bought, { type: 'collectHold' }).rejected).toBeTruthy();
    expect(step(bought, { type: 'undo' }).state).toMatchObject(due);
    expect(step(due, { type: 'leaveWorkshop' }).state.exhibits?.hold).toBeUndefined();
  });

  it('keeps a held card out of packs and shelf stock and collects only once', () => {
    const held = choose(workshop([{ kind: 'relic', relic: 'savantDali' }]), 'layaway', 0).state;
    expect(held.exhibits?.hold?.price).toBe(shopOfferPrice(held.exhibits!.hold!.offer, 0) - 3);
    const due = cleared(step(held, { type: 'leaveWorkshop' }).state);
    for (let seed = 0; seed < 100; seed++) {
      expect(shopOffers(seed, 3, 0, due.relics, due)).not.toContainEqual(
        held.exhibits!.hold!.offer,
      );
      expect(packCards(seed, 'relic', 3, 0, due.relics, due)).not.toContain('savantDali');
    }
    const paid = step(due, { type: 'collectHold' }).state;
    expect(paid.relics).toContain('savantDali');
    expect(paid.exhibits?.hold).toBeUndefined();
    expect(step(paid, { type: 'undo' }).state).toMatchObject(due);
  });

  it('refunds a blocked reservation on exit without giving away the item', () => {
    const w = workshop([{ kind: 'relic', relic: 'savantDali' }]);
    const held = choose(w, 'layaway', 0).state;
    expect(held.exhibits?.hold?.price).toBe(shopOfferPrice(held.exhibits!.hold!.offer, 0) - 3);
    const due = cleared(step(held, { type: 'leaveWorkshop' }).state);
    const full = {
      ...due,
      relics: [
        'pawnShop',
        'layaway',
        'trapdoor',
        'glassCannon',
        'hotPotato',
        'binaryStar',
      ] as const,
    };
    expect(step(full, { type: 'collectHold' }).rejected).toBe('Gallery full');
    const next = step(full, { type: 'leaveWorkshop' }).state;
    expect(next.cash).toBe(full.cash + 1);
    expect(next.exhibits?.hold).toBeUndefined();
    expect(next.relics).not.toContain('savantDali');
  });

  it('charges the stake only at release, never twice or through a canceled choice', () => {
    const state = { ...startContract(2), round: 9, cash: 13, relics: ['allIn'] as const };
    const armed = resume(choose(state, 'allIn', 8).state);
    expect(armed.cash).toBe(13);
    expect(choose(state, 'allIn', 9).rejected).toBeTruthy();
    expect(choose(armed, 'allIn').state.exhibits?.choices?.allIn).toBeUndefined();
    const dark = step(armed, { type: 'launch', at: 0 });
    expect(dark.drop!.ledger.some((e) => e.kind === 'relic' && e.relic === 'allIn')).toBe(false);
    expect(dark.state.exhibits?.used?.allIn).toBeUndefined();
    expect(dark.state.exhibits?.choices?.allIn).toBeUndefined();
    const launch = step(armed, { type: 'launch', at: 400 });
    expect(
      launch
        .drop!.ledger.filter((e) => e.kind === 'relic' && e.relic === 'allIn')
        .map((e) => 'cash' in e && e.cash),
    ).toEqual([-8, 0]);
    expect(launch.drop!.ledger).toContainEqual(
      expect.objectContaining({
        kind: 'relic',
        relic: 'allIn',
        landingBonus: 1000,
        cash: 0,
      }),
    );
    expect(launch.state.cash).toBe(13 + launch.drop!.cashEarned);
    expect(choose(launch.state, 'allIn', launch.state.cash).rejected).toBeTruthy();
    const gala = step({ ...armed, roundScore: 1000000 }, { type: 'launch', at: 400 }).state;
    expect(gala.stage).toBe(2);
    expect(gala.exhibits?.used?.allIn).toBeUndefined();
  });

  it('pins one real drain before Preview and restores it before launch', () => {
    const peg = buildPegs(STARTER_CABINET)[22]!;
    const dest = neighbourSockets(STARTER_CABINET, peg.id)[0]!.id;
    const s = {
      ...startContract(2),
      placements: [{ pegId: peg.id, part: 'quotientPeg' as const }],
      relics: ['safetyPin', 'forbiddenFruit'] as const,
      hazards: [{ pegId: 60, hazard: 'rustPeg' as const }],
    };
    const moved = resume(choose(s, 'safetyPin', 60, dest).state);
    expect(moved.hazards[0]!.pegId).toBe(dest);
    expect(choose(moved, 'forbiddenFruit', dest).rejected).toBeTruthy();
    expect(choose(moved, 'safetyPin').state.hazards).toEqual(s.hazards);
    expect(choose({ ...moved, dropIndex: 1 }, 'safetyPin').rejected).toBeTruthy();
    expect(choose(s, 'safetyPin', 60, peg.id).rejected).toBeTruthy();
  });

  it('keeps band anchors solid, rejects invalid targets and consumes one-shot settings', () => {
    const s = {
      ...startContract(2),
      relics: ['rubberBand', 'vanishingPoint', 'calledShot', 'bookmark'] as const,
    };
    const armed = choose(s, 'rubberBand', 2, 3).state;
    expect(choose(s, 'rubberBand', 2, 4).rejected).toBeTruthy();
    expect(choose(s, 'calledShot', 6).rejected).toBeTruthy();
    expect(choose(armed, 'vanishingPoint', 2).rejected).toBeTruthy();
    expect(choose(armed, 'bookmark', 999).rejected).toBeTruthy();
    const ready = resume(choose(armed, 'vanishingPoint', 4, 5).state);
    const first = step(ready, { type: 'launch', at: 500 });
    expect(first.state.exhibits?.choices).toEqual({ rubberBand: [2, 3] });
    expect(first.drop!.ledger.some((e) => e.kind === 'contact' && [4, 5].includes(e.pegId))).toBe(
      false,
    );
    const next = resume(first.state);
    const hit = next.exhibits!.trace!.stops[0]!;
    const marked = choose(next, 'bookmark', hit.event).state;
    const result = step(marked, { type: 'launch', at: 500 });
    expect(
      result.drop!.ledger.some(
        (e) => e.kind === 'relic' && e.relic === 'bookmark' && e.targetPeg === hit.peg,
      ),
    ).toBe(true);
    expect(result.state.exhibits?.choices?.bookmark).toBeUndefined();
  });
});
