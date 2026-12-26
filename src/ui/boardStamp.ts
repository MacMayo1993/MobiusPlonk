import { el } from './dom.ts';
import { GOLD_INKS, middle, PLONK_INKS, rays, shower } from './sparkle.ts';

/** The plate lands this long after it appears (board-stamp-strike in showtime.css). */
const LAND_MS = 210;

// A graduated brass dial carries the two sides of a PLONK. One SVG, rotated as two groups.
function dial() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '-150 -150 300 300');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'stamp-dial');
  let ticks = '',
    petals = '';
  for (let i = 0; i < 60; i++) {
    ticks += `<path transform="rotate(${i * 6})" d="M0 -127v${i % 5 === 0 ? 13 : 5}" stroke-width="${i % 5 === 0 ? 2 : 1}"/>`;
    if (i % 5 === 0)
      petals += `<path transform="rotate(${i * 6})" d="M0 -144L4 -132H-4Z" fill="currentColor"/>`;
  }
  svg.innerHTML = `<g fill="none" stroke="currentColor">
    <circle r="130" fill="var(--enamel)" stroke-width="2"/>
    <circle r="110"/><circle r="105" stroke-dasharray="1 3"/>
    <g class="dial-scale">${ticks}${petals}</g>
    <g class="dial-orbit">
      <ellipse rx="98" ry="50" transform="rotate(45)"/>
      <ellipse rx="98" ry="50" transform="rotate(-45)"/>
      <circle r="86" stroke-opacity=".6"/><circle r="80" stroke-dasharray="1 4"/>
      <path d="M0 -94L82 47H-82Z M0 94L82 -47H-82Z" stroke-opacity=".75"/>
      <circle cy="-86" r="9" fill="#286da1" stroke-width="2"/>
      <circle cy="86" r="9" fill="#bd492a" stroke-width="2"/>
    </g>
  </g>`;
  return svg;
}
const EMBERS: readonly string[] = ['#ffb09c', '#ec674d', '#ffd873'];

/** Big words struck across the cabinet: a boss's name, a cleared level or a peg combination. */
export function mountBoardStamp(parent: HTMLElement) {
  const root = el('div', 'board-stamp');
  const title = el('strong');
  const note = el('span');
  const plate = el('div', 'stamp-plate');
  plate.append(dial(), title);
  root.append(plate, note);
  let timer = 0;
  root.setAttribute('role', 'status');
  root.hidden = true;
  parent.append(root);
  return {
    show(kind: 'boss' | 'clear' | 'combo', name: string, detail = ''): void {
      window.clearTimeout(timer);
      root.dataset.kind = kind;
      title.textContent = name;
      note.textContent = detail;
      note.hidden = !detail;
      root.hidden = false;
      if (document.documentElement.dataset.motion !== 'full') return;
      for (const effect of plate.getAnimations({ subtree: true })) effect.currentTime = 0;
      timer = window.setTimeout(() => {
        const at = middle(root.hidden ? null : title);
        if (!at) return;
        const inks: readonly string[] = kind === 'boss' ? EMBERS : GOLD_INKS;
        rays(at.x, at.y, inks[1]!, at.w * 1.1, 0.8, true);
        // Struck metal throws its sparks off both ends, clear of the words.
        for (const side of [-1, 1])
          shower({
            x: at.x + (side * at.w) / 2,
            y: at.y,
            count: kind === 'combo' ? 6 : 12,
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
            count: 28,
            colours: [...PLONK_INKS, ...GOLD_INKS],
            shape: 'foil',
            speed: 520,
            spread: 1.3,
            wide: at.w / 2,
          });
      }, LAND_MS);
    },
    hide(): void {
      window.clearTimeout(timer);
      root.hidden = true;
      title.textContent = note.textContent = '';
    },
  };
}
