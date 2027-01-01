import { describe, expect, it } from 'vitest';
import {
  HAZARDS,
  HAZARD_COUNTER,
  HAZARD_IDS,
  PARTS,
  STARTER_CABINET as cab,
  buildPegs,
  hazardMap,
  neighbourSockets,
  simulateDrop,
  startContract,
  type HazardId,
  type PartId,
  type Placement,
  type RunState,
} from '../core/index.ts';
import {
  comingHazards,
  hazardCalms,
  hazardLinks,
  linkWords,
  readyHazardLinks,
} from './hazardLinks.ts';
import { exampleLine, findShowcaseExample, linkCue } from './pegShowcase.ts';

const everySocket = new Set(buildPegs(cab).map((p) => p.id));

/** The Shoppe before `next`, with nothing but `placements` on the board. */
function shop(next: number, placements: readonly Placement[] = []): RunState {
  const run = startContract(7);
  return { ...run, phase: 'workshop', placements, workshop: { nextRound: next } } as RunState;
}
/** Level 12 has met every hazard. */
const LATE = 12;
const post = (run: RunState, hazard: HazardId) =>
  comingHazards(cab, run).find((h) => h.hazard === hazard)!.pegId;
const standing = (run: RunState, pegId: number, part: PartId): RunState => ({
  ...run,
  placements: [...run.placements, { pegId, part }].sort((a, b) => a.pegId - b.pegId),
});

describe('hazards a placed peg answers', () => {
  it('meets every hazard by level 12', () => {
    const met = new Set(comingHazards(cab, shop(LATE)).map((h) => h.hazard));
    expect([...met].sort()).toEqual([...HAZARD_IDS].sort());
  });

  it.each(HAZARD_IDS.filter((id) => HAZARD_COUNTER[id] !== 'aegisPeg'))(
    'links the guard to %s from every socket it marks, and nowhere else beside it',
    (hazard) => {
      const run = shop(LATE);
      const part = HAZARD_COUNTER[hazard];
      const target = post(run, hazard);
      const ready = readyHazardLinks(cab, run, part, everySocket);
      const marked = ready.filter((l) => l.target === target).map((l) => l.socket);
      expect(marked.length).toBeGreaterThan(0);
      for (const { id } of neighbourSockets(cab, target)) {
        const links = hazardLinks(cab, standing(run, id, part), part, [id]);
        expect(links.some((l) => l.target === target)).toBe(marked.includes(id));
      }
    },
  );

  it('does not claim a hazard that another peg already answered', () => {
    const run = shop(LATE);
    const target = post(run, 'rift');
    const [a, b, c] = neighbourSockets(cab, target).map((p) => p.id);
    const guarded = standing(run, a!, 'gyroscopePeg');
    for (const [socket, part] of [
      [b!, 'gyroscopePeg'],
      [c!, 'quotientPeg'],
    ] as const)
      expect(
        hazardLinks(cab, standing(guarded, socket, part), part, [socket]).some(
          (l) => l.target === target,
        ),
      ).toBe(false);
  });

  it('claims nothing for a pawned peg, under Turnabout, or for a peg that answers no hazard', () => {
    const run = shop(LATE);
    const socket = neighbourSockets(cab, post(run, 'rustPeg'))[0]!.id;
    const placed = standing(run, socket, 'quotientPeg');
    expect(hazardLinks(cab, placed, 'quotientPeg', [socket])).not.toEqual([]);
    expect(
      hazardLinks(cab, { ...placed, exhibits: { pawn: socket } } as RunState, 'quotientPeg', [
        socket,
      ]),
    ).toEqual([]);
    expect(hazardLinks(cab, { ...placed, relics: ['turnabout'] }, 'quotientPeg', [socket])).toEqual(
      [],
    );
    expect(hazardLinks(cab, standing(run, socket, 'mint'), 'mint', [socket])).toEqual([]);
  });

  it('sends Aegis to every drain that no Quotient Peg covers, from any socket', () => {
    const run = shop(4);
    const rust = post(run, 'rustPeg');
    const leech = post(run, 'leechPeg');
    const alone = standing(run, 0, 'aegisPeg');
    expect(
      hazardLinks(cab, alone, 'aegisPeg', [0])
        .map((l) => l.target)
        .sort((a, b) => a - b),
    ).toEqual([rust, leech].sort((a, b) => a - b));
    const beside = neighbourSockets(cab, rust)[0]!.id;
    const covered = standing(alone, beside, 'quotientPeg');
    expect(hazardLinks(cab, covered, 'aegisPeg', [0]).map((l) => l.target)).toEqual([leech]);
    // It works from anywhere, so no socket is marked over another.
    expect(readyHazardLinks(cab, run, 'aegisPeg', everySocket)).toEqual([]);
  });

  it('names the same Quotient Peg the simulation pays', () => {
    const run = shop(4);
    const rust = post(run, 'rustPeg');
    const placements = new Map<number, PartId>(
      neighbourSockets(cab, rust).map((p) => [p.id, 'quotientPeg']),
    );
    const hazards = hazardMap(comingHazards(cab, run));
    const source = hazardCalms(cab, placements, hazards).get(rust);
    expect(source).toBeDefined();
    const x = buildPegs(cab)[rust]!.x;
    const links = [-12, -6, 0, 6, 12].flatMap((dx) =>
      simulateDrop({ cabinet: cab, placements, hazards, x: x + dx, seed: 5 }).ledger.flatMap((e) =>
        e.kind === 'contact' && e.pegId === rust ? (e.quotientLinks ?? []) : [],
      ),
    );
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link.source).toBe(source);
  });
});

describe('showing it', () => {
  // Crowd Control needs three PLONKS and The Shutter needs repeat payouts: one plain PLONK
  // can't set either off, so their close-ups end on an ordinary hit.
  it.each([
    ['toll', 'fastPassPeg', 'Turnstile Toll blocked'],
    ['wetInk', 'skeletonKeyPeg', 'Wet Ink blocked'],
    ['counterweight', 'gyroscopePeg', 'Counterweight blocked'],
    ['rift', 'gyroscopePeg', 'Rift blocked'],
    ['rustPeg', 'quotientPeg', 'Rust Peg reversed'],
    ['leechPeg', 'quotientPeg', 'Leech Peg reversed'],
    ['rift', 'quotientPeg', 'Rift calmed'],
  ] as const)('plays a drop in which %s meets the new %s', (hazard, part, words) => {
    const run = shop(LATE);
    const target = post(run, hazard);
    const { socket } = readyHazardLinks(cab, run, part, everySocket).find(
      (l) => l.target === target,
    )!;
    const placed = standing(run, socket, part);
    const links = hazardLinks(cab, placed, part, [socket]);
    const house = { hazards: comingHazards(cab, placed), links };
    const example = findShowcaseExample(placed, cab, part, [socket], house)!;
    expect(example.special).toBe(true);
    expect(linkCue(links, example.cue)).toBe(true);
    expect(exampleLine(example.cue)).toContain(words);
  });

  it('says plainly what changed', () => {
    const link = (part: PartId, hazard: HazardId, target = 1) => ({
      part,
      hazard,
      target,
      socket: 0,
    });
    expect(linkWords([link('fastPassPeg', 'toll')])).toEqual({
      title: 'Hazard guarded',
      detail: HAZARDS.toll.name,
      line: 'Turnstile Toll guarded · Crossings skip the fee and keep their bonuses.',
    });
    const both = linkWords([link('quotientPeg', 'rustPeg'), link('quotientPeg', 'rift', 2)]);
    expect(both.title).toBe('2 hazards reversed');
    expect(both.detail).toBe('Rust Peg + Rift');
    expect(both.line).toContain(`+${PARTS.quotientPeg.params.rustCap} PLONKS`);
    expect(both.line).toContain('Rift calmed');
    expect(linkWords([link('aegisPeg', 'rustPeg'), link('aegisPeg', 'rustPeg', 2)])).toEqual({
      title: 'Shield ready',
      detail: 'Against Rust Peg',
      line: 'Hit Aegis first, and the next Rust Peg can’t drain that PLONK.',
    });
  });
});
