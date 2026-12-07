import type { RoundContributions } from '../app/roundContributions.ts';
import { formatMilli } from '../core/index.ts';
import { el, score } from './dom.ts';
import { signedScore, sourceChip } from './receiptView.ts';

export function contributionsBody(round: RoundContributions): HTMLElement {
  const body = el('div', 'modal-body receipt');
  const total = el('p', 'receipt-total');
  total.append(el('span', '', 'Round score'), el('b', 'receipt-payout', score(round.score)));
  const list = el('ul', 'contribution-list');
  for (const r of [...round.rows].sort(
    (a, b) => b.points - a.points || b.cash - a.cash || a.label.localeCompare(b.label),
  )) {
    const item = el('li');
    const detail = [];
    if (r.hits) detail.push(r.hits === 1 ? '1 trigger' : score(r.hits) + ' triggers');
    if (r.chips) detail.push(signedScore(r.chips) + ' PLONKS');
    if (r.multMilli)
      detail.push((r.multMilli < 0 ? '−' : '+') + formatMilli(Math.abs(r.multMilli)) + ' mult');
    if (r.cash) detail.push((r.cash < 0 ? '−' : '+') + '$' + score(Math.abs(r.cash)));
    item.append(sourceChip({ ...r, text: '' }), el('strong', '', signedScore(r.points)));
    if (r.biggestBin) {
      const { row, slot, before, after } = r.biggestBin;
      detail.push(
        `Biggest hit · ${row} slot ${slot} · ${score(before)} → ${score(after)} drop PLONKS`,
      );
    }
    if (detail.length) item.append(el('small', '', detail.join(' · ')));
    list.append(item);
  }
  body.append(total, list);
  return body;
}
