import { el } from './dom.ts';

export type Tone = 'round' | 'clear' | 'won' | 'lost' | 'info';

export interface BannerOptions {
  readonly kicker: string;
  readonly title: string;
  readonly detail?: string;
  /** A warning line under the detail (the round's hazards). */
  readonly note?: string;
  readonly tone: Tone;
  /** Milliseconds before it leaves by itself; a tap dismisses it sooner. */
  readonly duration: number;
}

export interface Announcer {
  /** A ribbon across the middle of the board: round intros and settle stamps. */
  banner(options: BannerOptions): Promise<void>;
  /** A short message near the bottom (relic details, refusals). */
  toast(text: string): void;
  /** Remove anything showing (resolving its promise). */
  clear(): void;
  /** A banner is on screen. */
  showing(): boolean;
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
        const ribbon = el('div', 'banner-ribbon');
        ribbon.append(
          el('div', 'banner-kicker', options.kicker),
          el('div', 'banner-title', options.title),
        );
        if (options.detail) ribbon.append(el('div', 'banner-detail', options.detail));
        if (options.note) ribbon.append(el('div', 'banner-note', options.note));
        node.append(ribbon);
        node.addEventListener('pointerdown', finish);
        root.append(node);
        const timer = window.setTimeout(finish, options.duration);
        current = {
          node,
          done: () => {
            window.clearTimeout(timer);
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
