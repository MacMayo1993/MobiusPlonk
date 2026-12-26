import { el } from './dom.ts';
import { GOLD_INKS, middle, ripple, shower } from './sparkle.ts';

const still = () =>
  document.documentElement.dataset.motion === 'reduced' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// A split collar expands, indexes one notch and latches onto the upgraded face.
// Work from the live plate instead of cloning an SVG and duplicating gradient ids.
export function rebuildCollar(holder: HTMLElement, rank: number) {
  if (still()) return;
  const orbit = el('i', 'press-orbit');
  orbit.setAttribute('aria-hidden', 'true');
  holder.append(orbit);
  const count = 6 + rank * 2;
  for (let i = 0; i < count; i++) {
    const tooth = el('i', 'press-tooth');
    orbit.append(tooth);
    const angle = (i * 360) / count;
    const pose = (a: number, r: number) => 'rotate(' + a + 'deg) translateY(-' + r + '%)';
    tooth.animate(
      [
        { transform: pose(angle, 235) },
        { transform: pose(angle - 24, 410), offset: 0.36 },
        { transform: pose(angle, 273), offset: 0.72 },
        { transform: pose(angle, 295) },
      ],
      { duration: 428, easing: 'ease-out', fill: 'both' },
    );
  }
  const lock = orbit.animate(
    [
      { opacity: 0, transform: 'scale(.61)' },
      { opacity: 1, transform: 'scale(1.08)', offset: 0.28 },
      { opacity: 1, transform: 'scale(.94)', offset: 0.67 },
      { opacity: 0, transform: 'scale(.86)' },
    ],
    { duration: 510 },
  );
  lock.oncancel = lock.onfinish = () => orbit.remove();
}

// Interpolate the common centre separately from the inward spiral. Both
// portraits start at their exact slots and meet over the destination.
export function mergePath(dx: number, dy: number, side: number, t: number, r: number) {
  const fall = (1 - t) ** 2;
  const angle = Math.PI * 1.45 * t * t;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const x = dx * 0.5 * fall,
    y = dy * 0.5 * fall;
  const arc = Math.sin(t * Math.PI) * r;
  return { x: x + side * (x * c - y * s + arc * s), y: y + side * (x * s + y * c - arc * c) };
}
export function createMintPress() {
  let cancel = () => {};
  function perform(from: HTMLElement, to: HTMLElement, buy: () => boolean) {
    cancel();
    const a = from.querySelector<HTMLImageElement>('.slot-portrait');
    const b = to.querySelector<HTMLImageElement>('.slot-portrait');
    if (!a || !b || still()) {
      buy();
      return;
    }
    const left = a.getBoundingClientRect(),
      right = b.getBoundingClientRect();
    if (!buy() || !left.width || !right.width) return;
    const result = to.querySelector<HTMLElement>('.slot-chip');
    const dest = middle(result);
    if (!dest || !result) return;
    const dx = left.x + left.width / 2 - dest.x,
      dy = left.y + left.height / 2 - dest.y;
    const ghosts: HTMLElement[] = [];
    const animations: Animation[] = [];
    const collision = 360;
    function dispose() {
      for (const item of animations) item.cancel();
      for (const node of ghosts) node.remove();
      window.removeEventListener('resize', dispose);
      cancel = () => {};
    }
    cancel = dispose;
    window.addEventListener('resize', dispose);
    for (const side of [1, -1]) {
      const coin = (side === 1 ? a : b).cloneNode(false) as HTMLImageElement;
      coin.className = 'merge-flight';
      coin.setAttribute('aria-hidden', 'true');
      const size = right.width;
      Object.assign(coin.style, {
        left: dest.x - size / 2 + 'px',
        top: dest.y - size / 2 + 'px',
        width: size + 'px',
        height: size + 'px',
      });
      document.body.append(coin);
      ghosts.push(coin);
      const keys = Array.from({ length: 17 }, (_, i) => {
        const t = i / 16;
        const p = mergePath(dx, dy, side, t, size * 0.85);
        return {
          transform:
            'translate(' +
            p.x +
            'px,' +
            p.y +
            'px) rotate(' +
            side * 285 * t +
            'deg) scale(' +
            (1 + 0.15 * Math.sin(Math.PI * t) - 0.33 * t ** 5) +
            ')',
        };
      });
      const flight = coin.animate(keys, { duration: collision });
      flight.onfinish = () => {
        coin.remove();
        if (
          side < 0 ||
          !result.isConnected ||
          still() ||
          document.documentElement.hasAttribute('data-no-flashes')
        )
          return;
        const at = middle(result);
        if (!at) return;
        ripple(at.x, at.y, '#ffd873', at.w * 1.65, 0.41);
        shower({ ...at, count: 15, colours: GOLD_INKS, speed: 248, life: 0.46 });
      };
      animations.push(flight);
    }
    const show = result.animate(
      [
        { opacity: 0, transform: 'scale(.6,.45)' },
        { opacity: 1, transform: 'scale(1.24,.82)', offset: 0.18 },
        { transform: 'translateY(-4px) scale(.93,1.09)', offset: 0.53 },
        { opacity: 1, transform: 'none' },
      ],
      { delay: collision - 25, duration: 292, fill: 'backwards' },
    );
    animations.push(show);
    show.onfinish = dispose;
  }
  return { perform, stop: () => cancel() };
}
