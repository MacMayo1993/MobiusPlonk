import type { Prefs } from '../render/prefs.ts';
import type { Landing } from '../render/impacts.ts';
import { compactScore, el } from './dom.ts';

/** A copy of the personal score, never a second addition to the live tally. */
export function scoreFlight(
  target: HTMLElement,
  prefs: Prefs,
  origin: (landing: Landing) => { x: number; y: number },
) {
  const moving = new Set<HTMLElement>();
  function clear() {
    for (const node of moving) node.remove();
    moving.clear();
  }
  return {
    clear,
    send(landing: Landing, negative: boolean) {
      if (!prefs.popups || prefs.reducedMotion || moving.size >= 3) return;
      const { x, y } = origin(landing);
      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dx = rect.left + rect.width / 2 - x,
        dy = rect.top + rect.height / 2 - y;
      const bow = Math.min(60, Math.abs(dy) / 6) * (dx >= 0 ? 1 : -1);
      const amount = negative ? -landing.points : landing.points;
      const node = el('span', 'personal-flight', compactScore(amount));
      node.classList.toggle('debit', amount < 0);
      node.setAttribute('aria-hidden', 'true');
      node.style.left = x + 'px';
      node.style.top = y + 'px';
      moving.add(node);
      document.body.append(node);
      const path = (f: number, size: number) =>
        'translate(-50%, -50%) translate(' +
        (dx * f + Math.sin(f * Math.PI) * bow) +
        'px,' +
        dy * f +
        'px) scale(' +
        size +
        ')';
      const flight = node.animate(
        [
          { transform: path(0, 0.65), opacity: 0 },
          { transform: path(0.06, 1.08), opacity: 1, offset: 0.18 },
          { transform: path(0.34, 1), offset: 0.5 },
          { transform: path(0.82, 0.86), opacity: 1, offset: 0.85 },
          { transform: path(1, 0.38), opacity: 0 },
        ],
        { duration: 420, easing: 'ease-in-out' },
      );
      flight.onfinish = flight.oncancel = () => {
        moving.delete(node);
        node.remove();
      };
    },
  };
}
