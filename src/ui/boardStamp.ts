import { el } from './dom.ts';
import { GOLD_INKS, middle, PLONK_INKS, rays, shower } from './sparkle.ts';

/** The plate lands this long after it appears (board-stamp-strike in showtime.css). */
const LAND_MS = 210;
const EMBERS: readonly string[] = ['#ffb09c', '#ec674d', '#ffd873'];

/** Big words struck across the cabinet: a boss's name, a cleared level or a peg combination. */
export function mountBoardStamp(parent: HTMLElement) {
  const root = el('div', 'board-stamp');
  const title = el('strong');
  const note = el('span');
  root.append(title, note);
  root.setAttribute('role', 'status');
  root.hidden = true;
  parent.append(root);
  return {
    show(kind: 'boss' | 'clear' | 'combo', name: string, detail = ''): void {
      root.dataset.kind = kind;
      title.textContent = name;
      note.textContent = detail;
      note.hidden = !detail;
      root.hidden = false;
      window.setTimeout(() => {
        const at = middle(root.hidden ? null : title);
        if (!at) return;
        const inks: readonly string[] = kind === 'boss' ? EMBERS : GOLD_INKS;
        rays(at.x, at.y, inks[1]!, at.w * 1.1, 0.8, true);
        // Struck metal throws its sparks off both ends, clear of the words.
        for (const side of [-1, 1])
          shower({
            x: at.x + (side * at.w) / 2,
            y: at.y,
            count: kind === 'combo' ? 9 : 20,
            colours: inks,
            angle: side > 0 ? 0 : Math.PI,
            spread: 1.1,
            speed: 560,
            tall: 14,
          });
        if (kind === 'clear')
          shower({
            x: at.x,
            y: at.y - 24,
            count: 44,
            colours: [...PLONK_INKS, ...GOLD_INKS],
            shape: 'foil',
            speed: 520,
            spread: 1.3,
            wide: at.w / 2,
          });
      }, LAND_MS);
    },
    hide(): void {
      root.hidden = true;
      title.textContent = note.textContent = '';
    },
  };
}
