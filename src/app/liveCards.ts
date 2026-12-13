import {
  FLIP_SAVANT_COOLDOWN_SECONDS,
  PHYSICS,
  PLONK_RANK,
  RELICS,
  type RelicId,
  type LedgerEvent,
  type RunState,
} from '../core/index.ts';

export function liveCards(
  set: (id: RelicId, value: string) => void,
  pulse: (id: RelicId, read?: 1 | -1) => void,
) {
  const cooldown = new Map<RelicId, number>();
  const flash = new Map<RelicId, number>();
  const wait = FLIP_SAVANT_COOLDOWN_SECONDS * PHYSICS.tickHz;
  const { firstSlot, lastSlot, maxClosingFactor } = RELICS.savantGalton.params;
  let hits = 0,
    notches = 0,
    centers = 0,
    goal = 4;
  const lit = new Set<number>();
  const marked = new Set<RelicId>();
  const show = (id: RelicId, text: string) => {
    marked.add(id);
    set(id, text);
  };
  const clear = () => {
    for (const id of marked) set(id, '');
    marked.clear();
    cooldown.clear();
    flash.clear();
  };
  return {
    clear,
    galtonCharge: () => centers,
    reset(run: RunState, active: readonly RelicId[] = run.relics) {
      clear();
      hits = 0;
      notches = run.boardMemory?.tallyNotches ?? 0;
      centers = active.includes('savantGalton')
        ? Math.min(run.galtonCenterChips ?? 0, maxClosingFactor)
        : 0;
      lit.clear();
      for (const bin of run.boardMemory?.lit ?? []) lit.add(bin);
      goal = run.relicRanks?.fullHouse === PLONK_RANK ? 3 : 4;
      for (const id of active) {
        if (id === 'brassResonance') show(id, '0/6');
        if (id === 'fullHouse') show(id, Math.min(lit.size, goal) + '/' + goal);
        if (id === 'tallyStick') show(id, String(notches));
        if (id === 'savantGalton') show(id, centers + '/' + maxClosingFactor);
      }
    },
    event(e: LedgerEvent, n: number, escherReturn = false) {
      const light = (id: RelicId, read?: 1 | -1) => {
        if (e.tick < (flash.get(id) ?? 0)) return;
        flash.set(id, e.tick + Math.round(PHYSICS.tickHz * 0.18));
        pulse(id, read);
      };
      if (e.kind === 'relic') {
        light(e.relic, e.read);
        if (
          e.relic === 'savantMagritte' ||
          e.relic === 'savantMobius' ||
          e.relic === 'savantEuclid'
        )
          cooldown.set(e.relic, e.tick + wait);
      }
      if ('credits' in e) for (const c of e.credits ?? []) light(c.relic);
      if ('sourceRelic' in e && e.sourceRelic) light(e.sourceRelic);
      if (e.kind === 'contact' && marked.has('brassResonance'))
        show('brassResonance', (++hits % 6 || 6) + '/6');
      if (e.kind === 'cross' && marked.has('tallyStick'))
        show('tallyStick', String(Math.min(++notches, RELICS.tallyStick.params.limit)));
      if (e.kind === 'bin') {
        if (marked.has('fullHouse')) {
          lit.add(e.bin + (e.row === 'top' ? n : 0));
          show('fullHouse', Math.min(lit.size, goal) + '/' + goal);
        }
        if (
          !escherReturn &&
          marked.has('savantGalton') &&
          centers < maxClosingFactor &&
          e.bin + 1 >= firstSlot &&
          e.bin + 1 <= lastSlot
        ) {
          centers++;
          show('savantGalton', centers + '/' + maxClosingFactor);
          light('savantGalton');
        }
      }
    },
    tick(tick: number) {
      for (const [id, until] of cooldown) {
        if (tick >= until) {
          set(id, '');
          cooldown.delete(id);
        } else show(id, Math.ceil((until - tick) / PHYSICS.tickHz) + 's');
      }
    },
  };
}
