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
    readonly destination: HTMLElement | null;
    readonly weight: number;
    readonly fast: boolean;
    /** A dark-edge drop takes the score away. */
    readonly debit: boolean;
    onStep(index: number, last: boolean): void;
    /** 0 to 1 as the points pass to the sheet below. */
    onBank(progress: number): void;
  },
): TallyShow {
  const { weight, debit, destination } = options;
  const node = el('div', 'tally-show');
  node.setAttribute('aria-hidden', 'true');
  node.classList.toggle('is-debit', debit);
  node.classList.toggle('is-plain', steps.length === 1);
  node.style.setProperty('--weight', weight.toFixed(2));
  const parts = el('div', 'tally-parts');
  const total = el('strong', 'tally-total');
  node.append(parts, total);
  host.append(node);
  const payout = steps.at(-1)!.running;
  const longest = (debit ? '−' : '') + score(payout);
  total.style.setProperty('--score-length', String(Math.max(5, longest.length)));

  const beat = tallyLength(weight, options.fast) / (steps.length + 1);
  // Reserve enough of the original fade for a legible handoff even with six small steps.
  const bank = Math.max(options.fast ? 170 : 270, Math.min(420, beat * 1.4));
  let passing = false;
  let flight: Animation | undefined;
  function passToSheet() {
    if (!destination?.isConnected || !total.isConnected) return;
    const source = total.getBoundingClientRect();
    const target = destination.getBoundingClientRect();
    if (!target.width || !source.width) return;
    const x = target.left + target.width / 2 - source.left - source.width / 2;
    const y = target.top + target.height / 2 - source.top - source.height / 2;
    const scale = Math.max(0.1, Math.min(0.5, target.height / source.height));
    // The same numeral travels to the printed score. In landscape it crosses to the side.
    node.classList.add('is-banking');
    flight = total.animate(
      [
        { transform: 'none', opacity: 1 },
        {
          transform: `translate(${x * 0.44}px,${y * 0.44 - 18}px) scale(.72)`,
          opacity: 1,
          offset: 0.52,
        },
        { transform: `translate(${x}px,${y}px) scale(${scale})`, opacity: 0 },
      ],
      { duration: bank, easing: 'cubic-bezier(.46,.02,.48,1)', fill: 'both' },
    );
    flight.pause();
  }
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
      { duration: Math.min(beat, last ? 340 : 160), easing: 'ease-out' },
    );
    const at = middle(last ? total : part);
    if (at && !last)
      shower({ ...at, count: 7, colours: ['#fff3cf', '#ffd873'], speed: 230, wide: at.w / 3 });
    if (at && last) {
      ripple(at.x, at.y, debit ? '#ec674d' : '#ffd873', 110 + 150 * weight, 0.55);
      if (!debit) {
        // Light for the best drops only: a small one keeps its ring.
        if (weight > 0.35) rays(at.x, at.y, '#ffcf5c', 170 + 190 * weight, 1, true);
        // Keep the centre open, including for scores wider than the burst.
        for (const sign of [-1, 1]) {
          const edge = {
            x: at.x + sign * Math.min(at.w * 0.48, window.innerWidth * 0.38),
            y: at.y,
            angle: -Math.PI / 2 + sign * 0.66,
            spread: 0.6,
          };
          shower({ ...edge, count: Math.round(5 + 9 * weight), colours: GOLD_INKS, speed: 450 });
          shower({
            ...edge,
            count: Math.round(12 * weight),
            colours: PLONK_INKS,
            shape: 'disc',
            speed: 490,
          });
        }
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
    if (document.documentElement.dataset.motion === 'reduced' || !host.isConnected) return finish();
    // Opening the sheet can hold up a frame. Count from what was actually shown.
    if (previous >= 0) ms += Math.max(0, Math.min(time - previous, 50));
    previous = time;
    const due = Math.min(steps.length - 1, Math.floor(ms / beat));
    while (landed < due) land(landed + 1);
    const step = steps[landed]!;
    // The running total races to each new figure inside its beat.
    const k = Math.min(1, (ms - landed * beat) / (beat * 0.7));
    const value = k === 1 ? step.running : Math.round(from + (step.running - from) * k);
    const text = (debit ? '−' : '') + score(value);
    if (total.textContent !== text) total.textContent = text;
    const over = ms - steps.length * beat;
    if (over > 0 && !passing) {
      passing = true;
      passToSheet();
    }
    if (flight) flight.currentTime = Math.min(over, bank);
    if (over > 0) options.onBank(Math.min(1, over / bank));
    if (over >= bank) {
      if (destination?.isConnected) {
        destination.classList.toggle('bank-debit', debit);
        destination.classList.add('bank-arrived');
      }
      node.classList.add('is-leaving');
      done = true;
      window.setTimeout(() => node.remove(), 220);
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
