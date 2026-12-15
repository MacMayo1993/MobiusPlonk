import {
  PARTS,
  PART_TABLES,
  PART_TUNING,
  PLONK_RANK,
  type PartId,
  type Peg,
} from '../core/index.ts';
import { button, el } from './dom.ts';

/** The two stats affected by this peg's level purchases, at its actual rank. */
export function pegStats(part: PartId, rank: number): string[] {
  const [first, , finish] = PART_TUNING[part];
  const values: Readonly<Record<string, number>> = PART_TABLES[rank]![part].params;
  return [...new Set<string>([first, finish])].map((key) => {
    const value = values[key]!;
    if (key === 'landingMilli') return 'Landing bonus · +' + value / 10 + '%';
    if (key === 'orbitHalfTan')
      return (
        'Orbit speed · ' + Math.round((100 * value) / PARTS.blackHole.params.orbitHalfTan) + '%'
      );
    if (key === 'sides' && part === 'glassPeg')
      return rank === PLONK_RANK ? 'Shatter chance · 0%' : `Shatter chance · 1 in ${value}`;
    const label = key
      .replace(/Milli$/, '')
      .replace(/([A-Z])/g, ' $1')
      .toLowerCase()
      .replace('cobalt', 'blue')
      .replace('vermilion', 'red')
      .replace('accel', 'acceleration');
    const shown = key.endsWith('Milli') ? (value / 1000).toFixed(2) : value.toLocaleString('en-US');
    return label[0]!.toUpperCase() + label.slice(1) + ' · ' + shown;
  });
}

export function pegDetails(
  art: Element,
  position: string,
  summary: string,
  stats: readonly string[],
) {
  const body = el('div', 'modal-body peg-details');
  const head = el('div', 'peg-details-head');
  const plate = el('div', 'peg-details-art');
  plate.append(art);
  const text = el('div');
  text.append(el('small', '', position), el('p', 'item-description', summary));
  head.append(plate, text);
  const facts = el('div', 'peg-details-stats');
  for (const stat of stats) facts.append(el('span', 'item-description', stat));
  body.append(head, facts);
  return body;
}

export function pegDestinations(
  pegs: readonly Peg[],
  source: readonly number[],
  valid: ReadonlySet<number>,
  move: (id: number) => void,
) {
  const body = el('div', 'modal-body peg-destinations');
  body.append(el('p', '', 'Tap an open socket.'));
  const rows = new Map<number, HTMLElement>();
  for (const p of pegs) {
    let row = rows.get(p.row);
    if (!row) {
      row = el('div', 'peg-destination-row');
      rows.set(p.row, row);
      body.append(row);
    }
    const here = source.includes(p.id);
    const key = button(String(p.col + 1), 'peg-destination', () => move(p.id));
    key.dataset.pegId = String(p.id);
    key.disabled = !valid.has(p.id);
    key.classList.toggle('is-source', here);
    key.setAttribute(
      'aria-label',
      `Row ${p.row + 1}, peg ${p.col + 1}${here ? ', current position' : ''}`,
    );
    row.append(key);
  }
  return body;
}
