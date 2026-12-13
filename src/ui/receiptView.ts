import { formatMilli, type DropResult } from '../core/index.ts';
import { button, el, score } from './dom.ts';
import { sourceMark } from './pegMark.ts';

/** One source on the live line or the receipt: a swatch, its name and what it added. */
export interface SourceChip {
  readonly label: string;
  readonly colour: string;
  readonly text: string;
  /** The source's id (part:mint), for the peg symbol a part or hazard shows. */
  readonly id?: string;
}

export interface ReceiptRow extends SourceChip {
  readonly hits: number;
  readonly structuralOnly?: boolean;
  /** A gallery card's frame and reading directions ("Frame 2 · Blue → 3 · ← Red 1"). */
  readonly reads?: string;
  /** How much less the drop pays without it. */
  readonly worth: number;
}

export interface ReceiptModel {
  readonly rows: readonly ReceiptRow[];
  readonly onHistory?: (id: number) => void;
  readonly discScores?: DropResult['discScores'];
  readonly activity?: readonly string[];
  readonly chips: number;
  /** "2.45" */
  readonly mult: string;
  readonly payout: number;
  readonly mirror?: number;
  readonly tax: number;
  readonly cash: number;
  readonly applied: number;
  readonly downloadTrace: () => void;
}

export const signedScore = (n: number): string =>
  n === 0 ? '0' : `${n < 0 ? '−' : '+'}${score(Math.abs(n))}`;

export function sourceChip(chip: SourceChip, extra?: string): HTMLElement {
  const node = el('span', 'source-chip');
  // The swatch, or the peg symbol in its place, sits on the source's colour.
  node.style.setProperty('--swatch', chip.colour);
  const swatch = el('i', 'source-swatch');
  // A part or hazard shows its peg's symbol, the same one it wears on the cabinet.
  node.append(
    sourceMark(chip.id) ?? swatch,
    el('b', 'source-name', chip.label),
    el('span', 'source-text', chip.text),
  );
  if (extra) node.append(el('span', 'source-worth', extra));
  return node;
}

/** Each source is removed independently. Worth is its effect on the applied round delta. */
export function pointsWithout(
  applied: number,
  row: Pick<ReceiptRow, 'worth' | 'structuralOnly'>,
): string | null {
  if (row.structuralOnly) return null;
  const change = applied - row.worth;
  return change < 0 ? signedScore(change) : score(change);
}

/** The full receipt, for a dialog: every source, ranked by what it was worth. */
export function receiptBody(model: ReceiptModel): HTMLElement {
  const body = el('div', 'modal-body receipt');
  const total = el('p', 'receipt-total');
  const showSum =
    (model.discScores?.length ?? 0) > 1 &&
    model.mult === '1.00' &&
    !model.mirror &&
    model.tax === 1000 &&
    model.discScores?.reduce((n, chip) => n + chip.points, 0) === model.payout;
  if (showSum) total.append(el('span', 'receipt-op', 'Combined score'));
  else
    total.append(
      el('span', 'receipt-chips', score(model.chips)),
      el('span', 'receipt-op', '×'),
      el('span', 'receipt-mult', model.mult),
    );
  if (model.mirror) total.append(el('span', 'receipt-op', `× ${model.mirror / 1000} mirror`));
  if (model.tax !== 1000) total.append(el('span', 'receipt-op', `× ${model.tax / 1000} audit`));
  total.append(el('span', 'receipt-op', '→'), el('b', 'receipt-payout', score(model.payout)));
  if (model.cash > 0) total.append(el('span', 'receipt-cash', `+$${model.cash}`));
  const heading = el('div', 'receipt-headrow');
  heading.append(el('span', '', 'Scoring source'), el('span', '', 'Points without it'));
  const list = el('ol', 'receipt-list');
  for (const row of model.rows) {
    const item = el('li', 'receipt-row');
    item.append(sourceChip(row));
    const without = pointsWithout(model.applied, row);
    if (without === null) item.classList.add('is-trigger');
    else
      item.append(
        el('span', 'receipt-hits', row.hits === 1 ? '1 hit' : `${row.hits} hits`),
        el('span', 'receipt-worth', without),
      );
    if (row.reads) item.append(el('span', 'receipt-reads', row.reads));
    list.append(item);
  }
  if (model.discScores?.length) {
    const ranked = el('ol', 'receipt-discs');
    for (const chip of [...model.discScores].sort(
      (a, b) => b.points - a.points || a.discId - b.discId,
    )) {
      const row = el('li', '');
      row.append(
        model.onHistory
          ? button('PLONK ' + (chip.discId + 1) + ' ›', 'history-link', () =>
              model.onHistory?.(chip.discId),
            )
          : el('span', '', 'PLONK ' + (chip.discId + 1)),
        el(
          'span',
          '',
          score(chip.chips) + ' × ' + formatMilli(chip.multMilli, chip.multMilli % 10 ? 3 : 2),
        ),
        el('b', '', score(chip.points)),
      );
      ranked.append(row);
    }
    body.append(el('h3', '', 'Individual scores'), ranked);
  }
  body.append(
    total,
    ...(model.applied !== model.payout
      ? [el('p', 'receipt-note', `${signedScore(model.applied)} applied to the round`)]
      : []),
    el('p', 'receipt-note', 'Each row excludes one source. Rows overlap.'),
    heading,
    list,
    ...(model.activity?.length
      ? [el('h3', '', 'Card activity'), ...model.activity.map((s) => el('p', 'card-insight', s))]
      : []),
    button('Download scoring trace', 'btn', model.downloadTrace),
    ...(model.rows.some((row) => row.reads)
      ? [el('p', 'receipt-note', 'Blue reads right, red reads left.')]
      : []),
  );
  return body;
}
