import { el } from './dom.ts';

export type Tone = 'round' | 'clear' | 'won' | 'lost' | 'info';

export interface BannerOptions {
  readonly kicker: string;
  readonly title: string;
  /** Short badge shown on both faces of the turning medallion (e.g. "03", "E1", "★"). */
  readonly number?: string;
  readonly detail?: string;
  /** A warning line under the detail (the round's hazards). */
  readonly note?: string;
  readonly tone: Tone;
  /** Milliseconds before it leaves by itself; a tap dismisses it sooner. */
  readonly duration: number;
}

export interface Announcer {
  /**
   * The caption over the board: a numbered medallion over the title between two gilt hairlines.
   * The title turns over letter by letter to its gilt back and round again; the medallion turns
   * with it.
   */
  banner(options: BannerOptions): Promise<void>;
  /** A short message near the bottom (relic details, refusals). */
  toast(text: string): void;
  /** Remove anything showing (resolving its promise). */
  clear(): void;
  /** A banner is on screen. */
  showing(): boolean;
}

function defaultNumber(options: BannerOptions): string {
  if (options.number) return options.number;
  if (options.tone === 'won') return '★';
  const match = /\d+/.exec(options.kicker) ?? /\d+/.exec(options.title);
  return match ? match[0].padStart(2, '0') : '•';
}

export function mountAnnouncer(root: HTMLElement): Announcer {
  let current: { node: HTMLElement; done: () => void } | null = null;
  let toastNode: HTMLElement | null = null;
  let toastTimer = 0;

  const finish = (): void => {
    if (!current) return;
    const { node, done } = current;
    current = null;
    node.classList.add('is-leaving');
    window.setTimeout(() => node.remove(), 220);
    done();
  };

  return {
    banner(options) {
      finish();
      return new Promise((resolve) => {
        const node = el('div', `banner banner-${options.tone}`);
        node.setAttribute('role', 'status');
        node.setAttribute('aria-label', `${options.kicker}: ${options.title}`);

        const wrap = el('div', 'banner-c3');
        const num = defaultNumber(options);
        const peekText = [options.detail, options.note].filter(Boolean).join(' · ');

        // A two-sided medallion: its front is the tone's, its back gold leaf.
        const coinStage = el('div', 'banner-coin-stage');
        const coin = el('div', 'banner-coin');
        coin.append(
          el('span', 'banner-coin-face is-front', num),
          el('span', 'banner-coin-face is-back', num),
        );
        coinStage.append(coin);
        if (peekText) {
          coinStage.classList.add('has-peek');
          coinStage.addEventListener('pointerdown', (event) => {
            event.stopPropagation();
            wrap.classList.toggle('is-peeking');
          });
        }

        // Gilt hairlines either side of the title, which turns over letter by letter.
        const beamRow = el('div', 'banner-beam-row');
        const beamL = el('span', 'banner-beam is-left');
        const beamR = el('span', 'banner-beam is-right');
        const word = el('div', 'banner-word');
        const letters: HTMLElement[] = [];
        for (const ch of options.title) {
          const span = el(
            'span',
            ch === ' ' ? 'banner-ltr is-space' : 'banner-ltr',
            ch === ' ' ? '\u00A0' : ch,
          );
          word.append(span);
          if (ch !== ' ') letters.push(span);
        }
        beamRow.append(beamL, word, beamR);
        wrap.append(coinStage, beamRow);

        if (peekText) {
          wrap.append(el('div', 'banner-peek', peekText));
        }

        node.append(wrap);
        node.addEventListener('pointerdown', finish);
        root.append(node);

        const timers: number[] = [];
        const reduced =
          document.body.dataset.motion === 'reduced' ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (!reduced && letters.length > 0) {
          const step = 36;
          const dur = 420;
          // Pass 1, left to right: each letter turns to its gilt back, and the medallion turns.
          beamL.classList.add('is-pulse');
          letters.forEach((span, i) => {
            span.style.setProperty('--dur', `${dur}ms`);
            span.style.setProperty('--delay', `${i * step}ms`);
            span.classList.add('sweep-ltr');
          });
          timers.push(window.setTimeout(() => coin.classList.add('is-turned'), 140));
          timers.push(window.setTimeout(() => beamL.classList.remove('is-pulse'), 320));

          // Pass 2, right to left: the letters come round to their face and settle.
          const pass1Total = (letters.length - 1) * step + dur + 45;
          timers.push(
            window.setTimeout(() => {
              beamR.classList.add('is-pulse');
              coin.classList.remove('is-turned');
              letters.forEach((span, i) => {
                const rev = letters.length - 1 - i;
                span.classList.remove('sweep-ltr');
                void span.offsetWidth;
                span.style.setProperty('--dur', `${dur}ms`);
                span.style.setProperty('--delay', `${rev * step}ms`);
                span.classList.add('sweep-rtl');
              });
              timers.push(window.setTimeout(() => beamR.classList.remove('is-pulse'), 340));
            }, pass1Total),
          );
        }

        const autoLeave = Math.max(options.duration, reduced ? options.duration : 2100);
        const timer = window.setTimeout(finish, autoLeave);
        current = {
          node,
          done: () => {
            window.clearTimeout(timer);
            for (const t of timers) window.clearTimeout(t);
            resolve();
          },
        };
      });
    },
    toast(text) {
      toastNode?.remove();
      window.clearTimeout(toastTimer);
      const node = el('div', 'toast', text);
      node.setAttribute('role', 'status');
      root.append(node);
      toastNode = node;
      toastTimer = window.setTimeout(() => node.remove(), 3200);
    },
    clear() {
      finish();
      toastNode?.remove();
    },
    showing: () => current !== null,
  };
}
