import { describe, expect, it } from 'vitest';
import { buildPegs, LEGACY_STARTER_CABINET, STARTER_CABINET } from '../cabinet.ts';
import { HAZARD_PLAN } from '../content/hazards.ts';
import { decodeRun, encodeRun } from '../save/save.ts';
import { hazardCount, planHazards, plantHazards } from './hazards.ts';
import { startContract, type RunState } from './state.ts';
import { step, type Command } from './step.ts';

const run = (state: RunState, ...commands: Command[]): RunState =>
  commands.reduce((s, command) => {
    const result = step(s, command);
    if (result.rejected) throw new Error(`${command.type}: ${result.rejected}`);
    return result.state;
  }, state);

const pegs = buildPegs(STARTER_CABINET);

/** A run in the workshop before round `nextRound`, with a Vane Magnet waiting to be placed. */
function placingMagnet(seed: number, nextRound = 2): RunState {
  const s = startContract(seed);
  return {
    ...s,
    phase: 'placing',
    workshop: {
      nextRound,
      pay: 0,
      draft: ['mint', 'furnace', 'chainBell'],
      draftTaken: false,
      shopRelics: [],
      shopPart: null,
      rerolls: 0,
      pending: { source: 'draft', part: 'vaneMagnet', price: 0 },
      undo: [],
    },
  };
}

describe('hazards', () => {
  it('continues the Contract after a Rift shot, which can cost a drop but never go below zero', () => {
    const peg = pegs.find((p) => p.row === 2 && p.col === 2)!;
    const state: RunState = {
      ...startContract(1),
      round: 3,
      stage: 3,
      roundScore: 0,
      hazards: [{ pegId: peg.id, hazard: 'rift' }],
    };
    let shot = step(state, { type: 'launch', at: 411 });
    for (let at = 250; at <= 750 && !shot.drop!.ledger.some((e) => e.kind === 'eject'); at += 5) {
      shot = step(state, { type: 'launch', at });
    }
    expect(shot.drop!.ledger.some((e) => e.kind === 'eject')).toBe(true);
    const payout = shot.drop!.settlement.payout;
    expect(payout).toBeGreaterThanOrEqual(0);
    expect(shot.state.roundScore).toBe(state.roundScore + payout);
    // The run goes on: back to aiming, or to the workshop if this drop met the quota.
    expect(['aiming', 'workshop']).toContain(shot.state.phase);
    // At least what the drop earned (clearing a round adds its reward on top).
    expect(shot.state.cash).toBeGreaterThanOrEqual(state.cash + shot.drop!.cashEarned);
    expect(shot.state.stats.bestDrop).toBe(Math.max(state.stats.bestDrop, payout));
  });

  it('adds exactly one fixed penalty per level and keeps the same layout in Endless', () => {
    for (const cabinet of [STARTER_CABINET, LEGACY_STARTER_CABINET]) {
      const placements = cabinet.starterParts.map(({ row, col, part }) => ({
        pegId: buildPegs(cabinet).find((p) => p.row === row && p.col === col)!.id,
        part,
      }));
      let previous = planHazards(1, cabinet, placements);
      expect(previous).toEqual({ hazards: [], addition: null });
      for (let level = 2; level <= 10; level++) {
        const next = planHazards(level, cabinet, placements);
        expect(next.addition?.hazard).toBe(HAZARD_PLAN.sequence[level - 2]!.hazard);
        expect(next.hazards).toHaveLength(level - 1);
        expect(next.hazards.filter((h) => h !== next.addition)).toEqual(previous.hazards);
        previous = next;
      }
      expect(planHazards(25, cabinet, placements)).toEqual({
        hazards: previous.hazards,
        addition: null,
      });
    }
  });

  it('moves only the blocked penalty, never overwrites a part and honors paired sockets', () => {
    const board = startContract(1).placements;
    const original = planHazards(10, STARTER_CABINET, board).hazards;
    for (const blocked of original) {
      const placements = [...board, { pegId: blocked.pegId, part: 'mint' as const }];
      const moved = planHazards(10, STARTER_CABINET, placements).hazards;
      expect(moved).toHaveLength(original.length);
      expect(moved.some((h) => h.pegId === blocked.pegId)).toBe(false);
      for (const h of original) if (h !== blocked) expect(moved).toContainEqual(h);
      const pan = pegs[moved.find((h) => h.hazard === 'counterweight')!.pegId]!;
      const other = pan.id + STARTER_CABINET.rows[pan.row]!.count - 1 - 2 * pan.col;
      expect(moved.some((h) => h.pegId === other)).toBe(false);
      const rail = pegs[moved.find((h) => h.hazard === 'toll')!.pegId]!;
      expect([0, STARTER_CABINET.rows[rail.row]!.count - 1]).toContain(rail.col);
      const shutter = pegs[moved.find((h) => h.hazard === 'shutter')!.pegId]!;
      expect([1, STARTER_CABINET.rows.length - 1]).toContain(shutter.row);
    }
    const full = pegs.map(({ id }) => ({ pegId: id, part: 'mint' as const }));
    expect(planHazards(10, STARTER_CABINET, full)).toEqual({ hazards: [], addition: null });
  });

  it('matches the workshop preview after a placement and undo', () => {
    const start = placingMagnet(14, 5);
    const original = planHazards(5, STARTER_CABINET, start.placements);
    const placed = run(start, { type: 'place', pegId: original.addition!.pegId });
    const preview = planHazards(5, STARTER_CABINET, placed.placements);
    expect(preview.addition).not.toEqual(original.addition);
    expect(run(placed, { type: 'leaveWorkshop' }).hazards).toEqual(preview.hazards);
    expect(run(placed, { type: 'undo' }, { type: 'leaveWorkshop' }).hazards).toEqual(
      original.hazards,
    );
  });

  it('uses the same empty sockets below the first row on every seed', () => {
    const placements = startContract(1).placements;
    for (let round = 1; round <= 11; round++) {
      for (let seed = 0; seed < 40; seed++) {
        const hazards = plantHazards(seed, round, STARTER_CABINET, placements);
        expect(hazards).toEqual(plantHazards(0, round, STARTER_CABINET, placements));
        expect(hazards).toHaveLength(hazardCount(round));
        expect(hazards.filter((h) => h.hazard === 'rift').length).toBeLessThanOrEqual(1);
        const ids = hazards.map((h) => h.pegId);
        expect(new Set(ids).size).toBe(ids.length);
        expect([...ids].sort((a, b) => a - b)).toEqual(ids);
        for (const id of ids) {
          expect(pegs[id]!.row).toBeGreaterThanOrEqual(HAZARD_PLAN.firstRow);
          expect(placements.some((p) => p.pegId === id)).toBe(false);
        }
      }
    }
    expect(hazardCount(1)).toBe(0);
    expect(hazardCount(99)).toBe(HAZARD_PLAN.endless);
  });

  it('arrive when a round starts and go when it ends', () => {
    expect(startContract(3).hazards).toEqual([]);
    const s = placingMagnet(3, 4);
    const placed = run(s, { type: 'place', pegId: pegs.find((p) => p.row === 3)!.id });
    expect(placed.hazards).toEqual([]);
    const started = run(placed, { type: 'leaveWorkshop' });
    expect(started.round).toBe(4);
    expect(started.hazards).toEqual(plantHazards(3, 4, STARTER_CABINET, placed.placements));
    expect(started.hazards.length).toBe(hazardCount(4));
  });

  it('reach the drop: a hazard on the board is in its ledger when touched', () => {
    let touched = 0;
    for (let seed = 0; seed < 30; seed++) {
      let s: RunState = { ...startContract(seed), round: 4 };
      s = { ...s, hazards: plantHazards(seed, 4, STARTER_CABINET, s.placements) };
      for (let i = 0; i < 5 && s.phase === 'aiming'; i++) {
        const result = step(s, { type: 'launch', at: 100 + 200 * i });
        for (const e of result.drop!.ledger) {
          if (e.kind !== 'contact' || !e.hazard) continue;
          expect(s.hazards.find((h) => h.pegId === e.pegId)?.hazard).toBe(e.hazard);
          touched++;
        }
        s = result.state;
      }
    }
    expect(touched).toBeGreaterThan(0);
  });
});

describe('Vane Magnet', () => {
  it('points at the nearer rail when placed and turns 45° at a time', () => {
    const left = pegs.find((p) => p.row === 3 && p.col === 1)!;
    const right = pegs.find((p) => p.row === 3 && p.col === 5)!;
    const a = run(placingMagnet(5), { type: 'place', pegId: left.id });
    expect(a.placements.find((p) => p.pegId === left.id)).toEqual({
      pegId: left.id,
      part: 'vaneMagnet',
      facing: 6,
    });
    const b = run(placingMagnet(5), { type: 'place', pegId: right.id });
    expect(b.placements.find((p) => p.pegId === right.id)!.facing).toBe(2);
    // Free to turn in the workshop and between drops; the turn survives the round change.
    const turned = run(
      a,
      { type: 'turnMagnet', pegId: left.id },
      { type: 'turnMagnet', pegId: left.id },
    );
    expect(turned.placements.find((p) => p.pegId === left.id)!.facing).toBe(0);
    expect(turned.cash).toBe(a.cash);
    const aiming = run(turned, { type: 'leaveWorkshop' }, { type: 'turnMagnet', pegId: left.id });
    expect(aiming.placements.find((p) => p.pegId === left.id)!.facing).toBe(1);
    // Only magnets turn, and not once the Contract is over.
    const other = aiming.placements.find((p) => p.part !== 'vaneMagnet')!;
    expect(step(aiming, { type: 'turnMagnet', pegId: other.pegId }).rejected).toBeDefined();
    expect(
      step({ ...aiming, phase: 'lost' }, { type: 'turnMagnet', pegId: left.id }).rejected,
    ).toBeDefined();
  });

  it('changes the drop with its facing', () => {
    const peg = pegs.find((p) => p.row === 0 && p.col === 3)!;
    const placed = run(
      placingMagnet(8),
      { type: 'place', pegId: peg.id },
      { type: 'leaveWorkshop' },
    );
    const at = 500;
    const facings = new Set<string>();
    let s = placed;
    for (let i = 0; i < 8; i++) {
      const drop = step(s, { type: 'launch', at }).drop!;
      facings.add(JSON.stringify(Array.from(drop.tracks[0]!.xs.slice(0, 200))));
      s = run(s, { type: 'turnMagnet', pegId: peg.id });
    }
    expect(facings.size).toBeGreaterThan(4);
  });
});

describe('saves', () => {
  it('keep magnet facings and hazards, and load older saves without hazards', () => {
    const peg = pegs.find((p) => p.row === 2 && p.col === 3)!;
    const s = run(placingMagnet(4, 3), { type: 'place', pegId: peg.id }, { type: 'leaveWorkshop' });
    expect(s.hazards.length).toBeGreaterThan(0);
    expect(decodeRun(encodeRun(s))).toEqual(s);
    const file = JSON.parse(encodeRun(s));
    delete file.run.hazards;
    expect(decodeRun(JSON.stringify(file))!.hazards).toEqual([]);
    const badFacing = JSON.parse(encodeRun(s));
    badFacing.run.placements.find((p: { pegId: number }) => p.pegId === peg.id).facing = 8;
    expect(decodeRun(JSON.stringify(badFacing))).toBeNull();
    const badHazard = JSON.parse(encodeRun(s));
    badHazard.run.hazards[0].hazard = 'toString';
    expect(decodeRun(JSON.stringify(badHazard))).toBeNull();
  });
});
