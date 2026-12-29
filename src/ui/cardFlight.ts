import type { CardRarity } from '../core/index.ts';
import { greetCard, welcomeFor } from './cardEntrance.ts';
import { el } from './dom.ts';
import { shower } from './sparkle.ts';

/**
 * Cards that travel: off the shelf into the hand, back again, and on to where they are kept. Each
 * is a copy over the page that takes no input, so the real controls are live from the first frame.
 */
export const still = (): boolean =>
  document.documentElement.dataset.motion === 'reduced' ||
  document.hidden ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const TRAIL_MS = 45;

let air: HTMLElement | null = null;
function sky(): HTMLElement {
  if (!air?.isConnected) {
    air = el('div', 'card-air');
    air.setAttribute('aria-hidden', 'true');
    air.inert = true;
    document.body.append(air);
  }
  return air;
}

/** Where an element is on screen, or null while it is not showing. */
export function rectOf(node: Element | null | undefined): DOMRect | null {
  const rect = node?.isConnected ? node.getBoundingClientRect() : null;
  return rect && rect.width > 0 && rect.height > 0 ? rect : null;
}

export interface Copy {
  readonly node: HTMLElement;
  readonly from: DOMRect;
}

/** A flat copy of a card as it stands now, or null if there is nothing on screen to copy. */
export function copyCard(card: HTMLElement | null | undefined): Copy | null {
  const from = still() ? null : rectOf(card);
  if (!card || !from) return null;
  const plate = card.cloneNode(true) as HTMLElement;
  plate.classList.remove('is-out', 'is-dealt', 'is-just-sold');
  plate.querySelector('.in-light')?.classList.remove('in-light');
  // The price and the gem belong to the shelf.
  for (const tag of plate.querySelectorAll('.leaf-price, .leaf-gem')) tag.remove();
  plate.removeAttribute('style');
  const node = el('div', 'card-copy');
  Object.assign(node.style, {
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
  });
  node.append(plate);
  return { node, from };
}

interface CarryOptions {
  readonly ms?: number;
  /** How far the path bows upward, in pixels. */
  readonly bow?: number;
  /** Whole turns about the card's upright axis. */
  readonly turns?: number;
  readonly rarity?: CardRarity;
  readonly onLand?: () => void;
}

/**
 * Carry a copy to `to`, which is read every frame because the board's camera may still be moving
 * the place it is kept. A place that goes away mid-flight leaves the card heading for its last spot.
 */
export function carry(copy: Copy, to: () => DOMRect | null, options: CarryOptions = {}): void {
  const { ms = 420, bow = 40, turns = 0, rarity, onLand } = options;
  const { node, from } = copy;
  const ink = rarity && welcomeFor(rarity)?.ink;
  let goal = to();
  if (!goal) {
    onLand?.();
    return;
  }
  sky().append(node);
  // Half way round, the player sees the back.
  const back = turns ? el('span', 'card-reverse') : null;
  if (back) node.append(back);
  const x0 = from.left + from.width / 2;
  const y0 = from.top + from.height / 2;
  const start = performance.now();
  let trailed = start;
  const frame = (now: number): void => {
    const p = Math.min(1, Math.max(0, (now - start) / ms));
    goal = to() ?? goal!;
    // Quick off the shelf, slow into place.
    const e = 1 - (1 - p) ** 3;
    const x = (goal.left + goal.width / 2 - x0) * e;
    const y = (goal.top + goal.height / 2 - y0) * e - bow * Math.sin(Math.PI * e);
    // Small enough to fit the place, which may be a wide, low button.
    const fit = Math.min(goal.width / from.width, goal.height / from.height);
    const size = 1 + (fit - 1) * e;
    const spin = turns * 360 * e;
    if (back) back.style.opacity = Math.cos((spin * Math.PI) / 180) < 0 ? '1' : '0';
    const lean = Math.sin(Math.PI * e) * Math.max(-9, Math.min(9, (goal.left - from.left) / 18));
    node.style.transform =
      `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) perspective(900px) ` +
      `rotateY(${spin.toFixed(1)}deg) rotate(${lean.toFixed(1)}deg) scale(${size.toFixed(4)})`;
    if (ink && now - trailed > TRAIL_MS && p < 0.9) {
      trailed = now;
      shower({
        x: x0 + x,
        y: y0 + y,
        count: 2,
        colours: [ink, '#fffbe8'],
        speed: 60,
        life: 0.5,
        size: 2.4,
      });
    }
    if (p < 1) requestAnimationFrame(frame);
    else {
      node.remove();
      onLand?.();
    }
  };
  requestAnimationFrame(frame);
}

/** The cards not chosen fold and drop off the page. */
export function discard(copies: readonly (Copy | null)[]): void {
  copies.forEach((copy, i) => {
    if (!copy) return;
    sky().append(copy.node);
    const lean = i % 2 ? 9 : -9;
    const fall = copy.node.animate(
      [
        { transform: 'perspective(900px)', opacity: 1 },
        { transform: `perspective(900px) translateY(-8px) rotate(${lean / 3}deg)`, offset: 0.25 },
        {
          transform: `perspective(900px) translateY(90px) rotateX(-68deg) rotate(${lean}deg) scale(0.82)`,
          opacity: 0,
        },
      ],
      { duration: 380, delay: i * 45, easing: 'cubic-bezier(.4,0,.8,.5)', fill: 'both' },
    );
    fall.onfinish = fall.oncancel = () => copy.node.remove();
  });
}

const GATHER_MS = 210;
const RIFFLE_MS = 170;
const DEAL_MS = 350;
const DEAL_STEP_MS = 75;

/** Half way through a turn the card is edge on, which is when its other side comes into view. */
const turned = (from: string, to: string, lift: number): Keyframe[] => [
  { transform: `perspective(700px) ${from} rotateY(0deg)` },
  { transform: `perspective(700px) ${mid(from, to, lift)} rotateY(90deg)`, offset: 0.5 },
  { transform: `perspective(700px) ${mid(from, to, lift)} rotateY(-90deg)`, offset: 0.5 },
  { transform: `perspective(700px) ${to} rotateY(0deg)` },
];
const spot = (x: number, y: number, turn = 0): string =>
  `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn}deg)`;
const mid = (from: string, to: string, lift: number): string => {
  const read = (s: string) => (s.match(/-?[\d.]+/g) ?? []).map(Number);
  const [a, b] = [read(from), read(to)];
  return spot((a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2 - lift, (a[2]! + b[2]!) / 2);
};

function cardBack(shown: 'first' | 'last', timing: KeyframeAnimationOptions): HTMLElement {
  const back = el('span', 'card-reverse');
  const [a, b] = shown === 'first' ? [1, 0] : [0, 1];
  back.animate(
    [{ opacity: a }, { opacity: a, offset: 0.5 }, { opacity: b, offset: 0.5 }, { opacity: b }],
    { ...timing, fill: 'both', easing: 'linear' },
  );
  return back;
}

let endShuffle: (() => void) | null = null;

/**
 * A reroll: the old cards turn face down and gather in the middle, the deck is riffled, and the
 * new ones are dealt from it face up. `row` already holds the new tiles; `old` are the ones they
 * replaced, with where each stood in the row. Another reroll ends the one before it at once.
 * Returns how long until the last new card is face up, in milliseconds.
 */
export function shuffle(
  row: HTMLElement,
  old: readonly { readonly node: HTMLElement; readonly slot: HTMLElement }[],
  fresh: readonly { readonly node: HTMLElement; readonly rarity: CardRarity }[],
): number {
  endShuffle?.();
  const slots = [...row.children] as HTMLElement[];
  const middle = slots[Math.floor((slots.length - 1) / 2)];
  if (still() || !middle || !rectOf(row)) return 0;
  const away = (tile: HTMLElement): [number, number] => [
    middle.offsetLeft - tile.offsetLeft,
    middle.offsetTop - tile.offsetTop,
  ];
  const ghosts: HTMLElement[] = [];
  const running: Animation[] = [];
  const dealAt = GATHER_MS + RIFFLE_MS + 25 * Math.max(0, old.length - 1);
  old.forEach(({ node, slot }, i) => {
    const [x, y] = away(slot);
    const rest = spot(x, y, (i - 1) * 2.5);
    node.inert = true;
    node.className += ' is-gathered';
    node.setAttribute('aria-hidden', 'true');
    Object.assign(node.style, {
      left: `${slot.offsetLeft}px`,
      top: `${slot.offsetTop}px`,
      width: `${slot.offsetWidth}px`,
      height: `${slot.offsetHeight}px`,
      zIndex: String(3 + i),
    });
    const timing = { duration: GATHER_MS, delay: i * 25 };
    node.append(cardBack('last', timing));
    row.append(node);
    ghosts.push(node);
    running.push(
      node.animate(turned(spot(0, 0), rest, 12), {
        ...timing,
        fill: 'both',
        easing: 'cubic-bezier(.5,0,.5,1)',
      }),
    );
    // The riffle: the deck splits, crosses and squares up.
    const side = i % 2 ? 1 : -1;
    const part = spot(x + side * slot.offsetWidth * 0.2, y - 5, side * 5);
    running.push(
      node.animate(
        [
          { transform: `perspective(700px) ${rest}` },
          { transform: `perspective(700px) ${part}`, offset: 0.4 },
          { transform: `perspective(700px) ${spot(x, y)}` },
        ],
        { duration: RIFFLE_MS, delay: dealAt - RIFFLE_MS, fill: 'forwards', easing: 'ease-in-out' },
      ),
    );
  });
  const backs: HTMLElement[] = [];
  fresh.forEach(({ node, rarity }, i) => {
    const [x, y] = away(node);
    const timing = { duration: DEAL_MS, delay: dealAt + i * DEAL_STEP_MS };
    const back = cardBack('first', timing);
    backs.push(back);
    node.append(back);
    const deal = node.animate(turned(spot(x, y), spot(0, 0), 16), {
      ...timing,
      fill: 'backwards',
      easing: 'cubic-bezier(.3,.6,.3,1)',
    });
    deal.onfinish = () => back.remove();
    running.push(deal);
    greetCard(node, rarity, timing.delay + DEAL_MS * 0.8);
  });
  const swept = window.setTimeout(() => ghosts.forEach((ghost) => ghost.remove()), dealAt + 30);
  endShuffle = () => {
    endShuffle = null;
    window.clearTimeout(swept);
    for (const animation of running) animation.cancel();
    for (const node of [...ghosts, ...backs]) node.remove();
  };
  return dealAt + (fresh.length - 1) * DEAL_STEP_MS + DEAL_MS;
}

/** Swap a short figure for another: the new one rolls up into its place. */
export function rollTo(node: HTMLElement, text: string): void {
  if (node.textContent === text) return;
  const first = !node.textContent;
  node.textContent = text;
  if (first || still()) return;
  node.animate(
    [
      { transform: 'translateY(75%)', opacity: 0 },
      { transform: 'translateY(-10%)', opacity: 1, offset: 0.65 },
      { transform: 'none' },
    ],
    { duration: 280, easing: 'ease-out' },
  );
}

/** Count a whole number to its new value. A later count takes over from wherever this one is. */
export function countTo(node: HTMLElement, to: number, print: (n: number) => string): void {
  const from = Number(node.dataset.shown ?? to);
  node.dataset.goal = String(to);
  const show = (n: number): void => {
    node.dataset.shown = String(n);
    node.textContent = print(n);
  };
  if (from === to || still()) return show(to);
  const start = performance.now();
  const ms = Math.min(620, 200 + Math.abs(to - from) * 45);
  const frame = (now: number): void => {
    if (node.dataset.goal !== String(to)) return;
    const p = Math.min(1, Math.max(0, (now - start) / ms));
    const next = Math.round(from + (to - from) * (1 - (1 - p) ** 2));
    if (String(next) !== node.dataset.shown) show(next);
    if (p < 1) requestAnimationFrame(frame);
  };
  show(from);
  requestAnimationFrame(frame);
}
