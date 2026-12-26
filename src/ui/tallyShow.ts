import { el, score } from './dom.ts';
import { GOLD_INKS, middle, PLONK_INKS, rays, ripple, shower } from './sparkle.ts';
import { tallyLength, type TallyStep } from './tallySteps.ts';
import './tallyShow.css';

export interface TallyShow {
  /** Jump to the result. Safe to call at any time. */
  finish(): void;
}

/**
 * Counts a drop's score over the board. Each part slams in and moves the running total; the
 * last one lands hardest and hands the points to the sheet. It never holds up a button.
 */
export function playTally(
  host: HTMLElement,
  steps: readonly TallyStep[],
  options: {
    readonly weight: number;
    readonly fast: boolean;
    /** A dark-edge drop takes the score away. */
    readonly debit: boolean;
    onStep(index: number, last: boolean): void;
    /** 0 to 1 as the points pass to the sheet below. */
    onBank(progress: number): void;
  },
): TallyShow {
  const { weight, debit } = options;
  const node = el('div', 'tally-show');
  node.setAttribute('aria-hidden', 'true');
  node.classList.toggle('is-debit', debit);
  node.style.setProperty('--weight', weight.toFixed(2));
  const parts = el('div', 'tally-parts');
  const total = el('strong', 'tally-total');
  node.append(parts, total);
  host.append(node);
  const payout = steps.at(-1)!.running;
  const longest = (debit ? '−' : '') + score(payout);
  total.style.setProperty('--score-length', String(Math.max(5, longest.length)));

  const beat = tallyLength(weight, options.fast) / (steps.length + 1);
  const bank = Math.min(420, beat * 1.4);
  let landed = -1;
  let from = 0;
  let ms = 0;
  let previous = -1;
  let handle = 0;
  let done = false;

  function land(index: number): void {
    const step = steps[index]!;
    const last = index === steps.length - 1;
    from = index ? steps[index - 1]!.running : 0;
    landed = index;
    const part = el('span', `tally-part is-${step.kind}`);
    part.append(el('b', '', step.text), el('small', '', step.label));
    parts.append(part);
    const side = index % 2 ? 1 : -1;
    part.animate(
      [
        { transform: `translateX(${side * 90}px) scale(1.5)`, opacity: 0 },
        { transform: 'translateX(0) scale(0.92)', opacity: 1, offset: 0.7 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: Math.min(190, beat * 0.8), easing: 'cubic-bezier(.3,0,.7,1)' },
    );
    const punch = last ? 1.18 + weight * 0.34 : 1.08;
    total.classList.toggle('is-final', last);
    total.animate(
      [
        { transform: `scale(${punch}) rotate(${last ? side * weight * 4 : 0}deg)` },
        { transform: 'scale(0.97)', offset: 0.6 },
        { transform: 'none' },
      ],
      { duration: last ? 340 : 160, easing: 'ease-out' },
    );
    const at = middle(last ? total : part);
    if (at && !last)
      shower({ ...at, count: 7, colours: ['#fff3cf', '#ffd873'], speed: 230, wide: at.w / 3 });
    if (at && last) {
      ripple(at.x, at.y, debit ? '#ec674d' : '#ffd873', 110 + 150 * weight, 0.55);
      if (!debit) {
        // Light for the best drops only: a small one keeps its ring.
        if (weight > 0.35) rays(at.x, at.y, '#ffcf5c', 170 + 190 * weight, 1, true);
        shower({ ...at, count: Math.round(12 + 26 * weight), colours: GOLD_INKS, speed: 520 });
        shower({
          ...at,
          count: Math.round(40 * weight),
          colours: PLONK_INKS,
          shape: 'disc',
          speed: 560,
          wide: at.w / 3,
        });
      }
    }
    options.onStep(index, last);
  }
  function finish(): void {
    if (done) return;
    done = true;
    cancelAnimationFrame(handle);
    node.remove();
    options.onBank(1);
  }
  function frame(time: number): void {
    // Opening the sheet can hold up a frame. Count from what was actually shown.
    if (previous >= 0) ms += Math.max(0, Math.min(time - previous, 50));
    previous = time;
    const due = Math.min(steps.length - 1, Math.floor(ms / beat));
    while (landed < due) land(landed + 1);
    const step = steps[landed]!;
    // The running total races to each new figure inside its beat.
    const k = Math.min(1, (ms - landed * beat) / (beat * 0.7));
    const value = k === 1 ? step.running : Math.round(from + (step.running - from) * k);
    total.textContent = (debit ? '−' : '') + score(value);
    const over = ms - steps.length * beat;
    if (over > 0) options.onBank(Math.min(1, over / bank));
    if (over >= bank) {
      // Hold the figure a moment, then fade it off the board.
      node.classList.add('is-leaving');
      done = true;
      window.setTimeout(() => node.remove(), 520);
      return;
    }
    handle = requestAnimationFrame(frame);
  }
  options.onBank(0);
  handle = requestAnimationFrame(frame);
  return {
    finish() {
      if (done) node.remove();
      else finish();
    },
  };
}
