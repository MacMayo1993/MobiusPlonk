import { PEG_STAMP_IDS } from '../core/index.ts';
import { itemArt } from './workshopArt.ts';
import { hasPegIcon, pegIconCanvas } from '../render/fx/pegIcons.ts';

/**
 * A part's or hazard's symbol, the same one its peg wears on the cabinet, as a small image. Null
 * for anything without one (plain pegs, relics, discs, stamps). Decorative: the name beside it
 * carries the meaning for assistive technology.
 */
export function pegMark(id: string, className = 'peg-mark'): HTMLElement | null {
  if (!hasPegIcon(id)) return null;
  const mark = pegIconCanvas(id);
  if (!mark) return null;
  mark.className = className;
  mark.setAttribute('aria-hidden', 'true');
  return mark;
}

/** The symbol for a receipt or live-line source id such as `part:mint` or `hazard:rift`. */
export function sourceMark(sourceId: string | undefined): HTMLElement | null {
  if (!sourceId) return null;
  const [kind, id] = sourceId.split(':');
  if (kind === 'stamp') {
    const motif = PEG_STAMP_IDS.find((stamp) => stamp === id);
    if (!motif) return null;
    const mark = document.createElement('span');
    mark.className = 'peg-mark';
    const icon = itemArt(motif);
    icon.removeAttribute('class');
    icon.setAttribute('width', '18');
    icon.setAttribute('height', '18');
    mark.append(icon);
    return mark;
  }
  return (kind === 'part' || kind === 'hazard') && id ? pegMark(id, 'peg-mark source-mark') : null;
}
