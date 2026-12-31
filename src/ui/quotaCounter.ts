import { compactScore } from './dom.ts';

/** How long a wheel takes to turn, and the least time between turns. */
const ROLL_MS = 150;

/** Numeric wheels advance together. Keep the newest score in the DOM even
 * during a roll, and never queue animations behind a burst of peg hits. The figure it
 * replaces rides out on the same wheel (`data-was`), so the window is never empty. */
export function quotaCounter(total: HTMLElement, rail: HTMLElement) {
  let previous = '',
    nextRoll = 0;
  return (value: number, old: number, secured: boolean) => {
    rail.classList.toggle('is-secured', secured);
    const text = compactScore(value);
    if (text === previous) return;
    const now = performance.now();
    const rolling =
      Number.isFinite(old) &&
      now >= nextRoll &&
      document.documentElement.dataset.motion !== 'reduced';
    if (rolling) nextRoll = now + ROLL_MS;
    if (total.childElementCount !== text.length)
      total.replaceChildren(...Array.from(text, () => document.createElement('span')));
    for (let i = 0; i < text.length; i++) {
      const cell = total.children[i] as HTMLElement;
      const glyph = text[i]!;
      const before = previous.at(i - text.length);
      if (cell.textContent === glyph) continue;
      cell.textContent = glyph;
      if (rolling && /[0-9]/.test(glyph) && before !== glyph) {
        const up = value >= old;
        cell.dataset.was = before ?? '';
        cell.dataset.way = up ? 'up' : 'down';
        cell.animate(
          [{ transform: `translateY(${up ? 100 : -100}%)` }, { transform: 'translateY(0)' }],
          // A little past its stop and back, like a wheel dropping into a notch.
          { duration: ROLL_MS, easing: 'cubic-bezier(.2,.9,.3,1.18)' },
        );
      } else delete cell.dataset.was;
    }
    previous = text;
  };
}
