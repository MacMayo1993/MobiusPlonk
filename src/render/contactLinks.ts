import { DISC_START, settle, type LedgerEvent, type RelicId } from '../core/index.ts';

/** One physical strike and its answers, in ledger order. All amounts belong
 * to one PLONK. Credits are already inside the contact's settled balance. */
export interface ContactLinks {
  disc: number;
  peg: number;
  tick: number;
  before: number;
  gain: number;
  lost: number;
  linked: boolean;
  cards: RelicId[];
}

/** A pulse can be separated from its source by another PLONK's event. The
 * returned strike is filled in until its last answer at the same tick. */
export function contactReader() {
  const balances = new Map<number, number>();
  const active = new Map<number, ContactLinks>();
  const start = settle(DISC_START).raw;
  function clear() {
    balances.clear();
    active.clear();
  }
  function read(e: LedgerEvent) {
    if (!('discId' in e)) return;
    if (e.kind === 'launch') balances.set(e.discId, start);
    if ('twinId' in e && e.twinId !== undefined) balances.set(e.twinId, start);
    if (!('after' in e) || e.global) return;
    const disc = e.discId;
    const after = settle(e.after).raw;
    const before = balances.get(disc) ?? after;
    balances.set(disc, after);
    let link = active.get(disc);
    if (e.kind === 'contact' && !e.passed) {
      link = {
        disc,
        peg: e.pegId,
        tick: e.tick,
        before,
        gain: 0,
        lost: 0,
        linked: false,
        cards: [],
      };
      active.set(disc, link);
    } else if (
      !link ||
      e.tick !== link.tick ||
      (e.kind !== 'relic' && e.kind !== 'pulse' && e.kind !== 'stamp') ||
      (e.kind === 'pulse' && e.sourcePegId !== link.peg) ||
      (e.kind === 'stamp' && e.pegId !== link.peg) ||
      (e.kind === 'relic' && e.fusion)
    ) {
      active.delete(disc);
      return;
    }
    if (e.kind === 'pulse' && e.pulseRelic) link.cards.push(e.pulseRelic);
    if (e.kind === 'relic' && !e.cardStamp) link.cards.push(e.relic);
    for (const credit of e.credits ?? []) link.cards.push(credit.relic);
    link.linked ||= !!(
      e.synergy ||
      e.quotientLinks?.length ||
      e.kind === 'pulse' ||
      link.cards.length
    );
    link.gain = after - link.before;
    link.lost += Math.max(0, before - after);
    return link;
  }
  return { read, clear };
}
