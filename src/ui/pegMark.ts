import { hasPegIcon, pegIconUrl } from '../render/fx/pegIcons.ts';
import { el } from './dom.ts';

/**
 * A part's or hazard's symbol, the same one its peg wears on the cabinet, as a small image. Null
 * for anything without one (plain pegs, relics, discs, stamps). Decorative: the name beside it
 * carries the meaning for assistive technology.
 */
export function pegMark(id: string, className = 'peg-mark'): HTMLElement | null {
  if (!hasPegIcon(id)) return null;
  const url = pegIconUrl(id);
  if (!url) return null;
  const img = el('img', className);
  img.src = url;
  img.alt = '';
  img.setAttribute('aria-hidden', 'true');
  img.draggable = false;
  return img;
}

/** The symbol for a receipt or live-line source id such as `part:mint` or `hazard:rift`. */
export function sourceMark(sourceId: string | undefined): HTMLElement | null {
  if (!sourceId) return null;
  const [kind, id] = sourceId.split(':');
  return (kind === 'part' || kind === 'hazard') && id ? pegMark(id, 'peg-mark source-mark') : null;
}
