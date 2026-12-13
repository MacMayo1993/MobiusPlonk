import { compactScore } from './dom.ts';

/** Numeric wheels advance together. Keep the newest score in the DOM even
 * during a roll, and never queue animations behind a burst of peg hits. */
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
    if (rolling) nextRoll = now + 125;
    if (total.childElementCount !== text.length)
      total.replaceChildren(...Array.from(text, () => document.createElement('span')));
    for (let i = 0; i < text.length; i++) {
      const cell = total.children[i] as HTMLElement;
      const glyph = text[i]!;
      const before = previous.at(i - text.length);
      if (cell.textContent === glyph) continue;
      cell.textContent = glyph;
      if (rolling && /[0-9]/.test(glyph) && before !== glyph) {
        const y = value >= old ? '90%' : '-90%';
        cell.animate(
          [
            { transform: 'translateY(' + y + ')', opacity: 0.42 },
            { transform: 'translateY(0)', opacity: 1 },
          ],
          { duration: 115, easing: 'ease-out' },
        );
      }
    }
    previous = text;
  };
}
