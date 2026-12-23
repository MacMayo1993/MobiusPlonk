import { afterEach, expect, it, vi } from 'vitest';
import {
  PAIR_IDS,
  PAIR_RULES,
  STARTER_CABINET as cab,
  neighbourSockets,
  pegPairs,
  socketsFor,
  type PartId,
} from '../core/index.ts';
import { comboHint, comboPath, createComboLog, openCombos, readyCombos } from './pegCombos.ts';

afterEach(() => vi.unstubAllGlobals());

const HOME = 30;
const place = (part: PartId, id = HOME) =>
  new Map((socketsFor(cab, part, id) ?? []).map((peg) => [peg, part]));

it('marks exactly the sockets that complete each combination, from either side', () => {
  for (const effect of PAIR_IDS)
    for (const [held, fitted] of [
      [PAIR_RULES[effect].a, PAIR_RULES[effect].b],
      [PAIR_RULES[effect].b, PAIR_RULES[effect].a],
    ] as const) {
      const board = place(fitted);
      expect(board.size).toBeGreaterThan(0);
      const ready = readyCombos(cab, board, held);
      expect(ready.length).toBeGreaterThan(0);
      for (const path of ready) {
        expect(path.effect).toBe(effect);
        expect(board.has(path.partner)).toBe(true);
        expect(neighbourSockets(cab, path.socket).map((p) => p.id)).toContain(path.partner);
      }
    }
});

it('shows a lone half where its partner fits, and the partner then pairs there', () => {
  const part = PAIR_RULES.quasar.a;
  const partner = PAIR_RULES.quasar.b;
  const open = openCombos(cab, new Map(), [HOME], part);
  expect(open.length).toBe(neighbourSockets(cab, HOME).length);
  for (const path of open)
    expect(
      pegPairs(
        cab,
        new Map<number, PartId>([
          [HOME, part],
          [path.partner, partner],
        ]),
      ),
    ).toHaveLength(1);
  expect(comboHint(part, open)).toBe('Add a Black Hole beside it for Quasar');
  expect(comboHint(part, [])).toBe('');
});

it('never offers a taken socket, and stops asking once the pair is made', () => {
  const { a, b } = PAIR_RULES.molten;
  const [first, ...rest] = neighbourSockets(cab, HOME).map((p) => p.id);
  const crowded = new Map(rest.map((id) => [id, 'mint' as PartId]));
  expect(openCombos(cab, crowded, [HOME], a).map((p) => p.partner)).toEqual([first]);
  const board = new Map([[first!, b as PartId]]);
  expect(comboPath(cab, board, [HOME], a)).toEqual({
    effect: 'molten',
    socket: HOME,
    partner: first,
  });
  expect(openCombos(cab, board, [HOME], a)).toEqual([]);
});

it('has nothing to say about a part with no combination', () => {
  expect(readyCombos(cab, place('blackHole'), 'mint')).toEqual([]);
  expect(openCombos(cab, new Map(), [HOME], 'mint')).toEqual([]);
});

it('counts each combination once across visits, and survives a damaged save', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, text: string) => void store.set(key, text),
    },
  });
  expect(createComboLog().find('quasar')).toEqual({ fresh: true, count: 1, total: 6 });
  const later = createComboLog();
  expect(later.find('quasar')).toEqual({ fresh: false, count: 1, total: 6 });
  expect(later.find('hall')).toEqual({ fresh: true, count: 2, total: 6 });
  for (const key of store.keys()) store.set(key, '{"found":7}');
  expect(createComboLog().find('hall').fresh).toBe(true);
});
