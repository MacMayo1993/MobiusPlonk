import { formatBoardChips, formatBoardMult } from '../render/fx/popups.ts';
import { scoreInk, SCORE_INKS } from '../render/scoreTrace.ts';
import {
  FLIP_SAVANT_COOLDOWN_SECONDS,
  isExhibit,
  PHYSICS,
  PLONK_RANK,
  RELICS,
  type RelicId,
  type LedgerEvent,
  type RunState,
  type ScoreOp,
} from '../core/index.ts';

/** What a card just gave, short enough to print on it. Drains and empty answers print nothing. */
export function payText(ops: readonly ScoreOp[], cash = 0): string | undefined {
  for (const op of ops) {
    if (op.kind === 'addChips' && op.chips > 0) return '+' + formatBoardChips(op.chips);
    if (op.kind === 'addMult' && op.milli > 0) return '+' + formatBoardMult(op.milli) + ' mult';
    if (op.kind === 'mulMult' && op.factorMilli > 1000)
      return '×' + Number((op.factorMilli / 1000).toFixed(2));
  }
  return cash > 0 ? '+$' + cash : undefined;
}

/**
 * `ledgerId` maps the disc ids `event` is given (a level's later drops are drawn, and their events
 * carry, shifted ids) back onto the drop's own, for a readout that names a chip.
 */
export function liveCards(
  set: (id: RelicId, value: string) => void,
  pulse: (id: RelicId, read?: 1 | -1, ink?: number, pay?: string) => void,
  ledgerId: (id: number) => number = (id) => id,
) {
  const cooldown = new Map<RelicId, number>();
  const flash = new Map<RelicId, number>();
  const wait = FLIP_SAVANT_COOLDOWN_SECONDS * PHYSICS.tickHz;
  const { firstSlot, lastSlot, maxClosingFactor } = RELICS.savantGalton.params;
  let hits = 0,
    twins = 0,
    notches = 0,
    centers = 0,
    goal = 4;
  const lit = new Set<number>();
  const marked = new Set<RelicId>();
  /**
   * Catching up on a drop's ledger before an excerpt: its events carry the ledger's own disc ids,
   * counters move, frames stay dark.
   */
  let quiet = false;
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
  const cards = {
    clear,
    galtonCharge: () => centers,
    reset(run: RunState, active: readonly RelicId[] = run.relics) {
      clear();
      hits = 0;
      twins = 0;
      notches = run.boardMemory?.tallyNotches ?? 0;
      centers = active.includes('savantGalton')
        ? Math.min(run.galtonCenterChips ?? 0, maxClosingFactor)
        : 0;
      lit.clear();
      for (const bin of run.boardMemory?.lit ?? []) lit.add(bin);
      goal = run.relicRanks?.fullHouse === PLONK_RANK ? 3 : 4;
      for (const id of active) {
        const choice = isExhibit(id) ? run.exhibits?.choices?.[id] : undefined;
        if (id === 'trapdoor' || id === 'stencil' || id === 'badPress') {
          if (
            id === 'trapdoor' ||
            (id === 'stencil'
              ? run.exhibits?.trace?.prints.length
              : run.exhibits?.trace?.refunds.length)
          )
            show(id, choice?.length ? 'Aim' : 'Auto');
        }
        if (
          id === 'rubberBand' ||
          id === 'vanishingPoint' ||
          id === 'forbiddenFruit' ||
          id === 'safetyPin'
        ) {
          if (id === 'safetyPin' && run.exhibits?.used?.safetyPin) show(id, 'Used');
          else show(id, choice?.length ? 'Aim' : 'Auto');
        }
        if (id === 'bookmark' && run.exhibits?.trace?.stops.length && !run.exhibits.used?.bookmark)
          show(id, choice?.length ? '+1' : 'Set');
        if (id === 'brassResonance') show(id, '0/6');
        if (id === 'fullHouse') show(id, Math.min(lit.size, goal) + '/' + goal);
        if (id === 'tallyStick') show(id, String(notches));
        if (id === 'savantMagritte') show(id, '0/' + RELICS.savantMagritte.params.maxTwins);
        if (id === 'savantGalton') show(id, centers + '/' + maxClosingFactor);
      }
    },
    event(e: LedgerEvent, n: number, escherReturn = false) {
      const light = (id: RelicId, read?: 1 | -1, ink?: number, pay?: string) => {
        if (quiet || e.tick < (flash.get(id) ?? 0)) return;
        flash.set(id, e.tick + Math.round(PHYSICS.tickHz * 0.18));
        pulse(id, read, id === 'turnabout' ? SCORE_INKS.growth : ink, pay);
      };
      if (e.kind === 'relic') {
        light(e.relic, e.read, scoreInk(e), payText(e.ops, e.cash));
        if (e.landingBonus && e.relic !== 'savantGalton' && e.relic !== 'savantMagritte')
          show(e.relic, '×' + (1000 + e.landingBonus) / 1000);
        else if (isExhibit(e.relic) && !e.cardStamp) {
          const op = e.ops[0];
          if (e.relic === 'hotPotato' && e.structural)
            show(e.relic, 'P' + ((quiet ? e.discId : ledgerId(e.discId)) + 1));
          if (e.relic === 'tradingPlaces' && e.note !== 'No bump')
            show(e.relic, e.note === 'Swapped' ? 'Swap' : 'Keep');
          else if (op?.kind === 'addChips' && op.chips > 0)
            show(e.relic, '+' + formatBoardChips(op.chips));
          else if (op?.kind === 'mulMult') show(e.relic, '×' + op.factorMilli / 1000);
          else if (op?.kind === 'addMult' && op.milli > 0)
            show(
              e.relic,
              '+' +
                (op.milli >= 100000
                  ? formatBoardMult(op.milli)
                  : Number((op.milli / 1000).toFixed(2))) +
                'm',
            );
          else if (e.relic === 'glassCannon' && e.structural) set(e.relic, '');
          else if (e.relic === 'supernova') show(e.relic, 'Nova');
        }
        if (!e.cardStamp && (e.relic === 'savantMobius' || e.relic === 'savantEuclid'))
          cooldown.set(e.relic, e.tick + wait);
      }
      if (e.kind === 'pulse' && e.pulseRelic)
        light(e.pulseRelic, undefined, scoreInk(e), payText(e.ops, e.cash));
      if ('credits' in e)
        for (const c of e.credits ?? [])
          light(c.relic, c.read, scoreInk({ ops: [c.op], cash: 0 }), payText([c.op]));
      if ('sourceRelic' in e && e.sourceRelic) light(e.sourceRelic);
      if (e.kind === 'split' && e.sourceRelic === 'savantMagritte' && marked.has(e.sourceRelic))
        show(e.sourceRelic, ++twins + '/' + RELICS.savantMagritte.params.maxTwins);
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
    /**
     * Bring the readouts to where a drop stands at `fromTick`, from its earlier events, without
     * lighting a frame: playback starts an excerpt there and skips everything before it.
     */
    catchUp(ledger: readonly LedgerEvent[], fromTick: number, n: number): void {
      quiet = true;
      try {
        for (const e of ledger) {
          if (e.tick >= fromTick) break;
          cards.event(e, n, escherReturned(ledger, e));
        }
      } finally {
        quiet = false;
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
  return cards;
}

/**
 * A landing that is a Savant Escher twin coming home: it does not charge Galton's centre.
 * `shown` maps the ledger's disc ids onto the ids `e` carries (playback's `displayedId`).
 */
export function escherReturned(
  ledger: readonly LedgerEvent[],
  e: LedgerEvent,
  shown: (id: number) => number = (id) => id,
): boolean {
  return (
    e.kind === 'bin' &&
    ledger.some(
      (x) =>
        x.tick === e.tick &&
        x.kind === 'split' &&
        x.sourceRelic === 'savantEscher' &&
        shown(x.discId) === e.discId,
    )
  );
}
