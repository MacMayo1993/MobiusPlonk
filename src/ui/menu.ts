import { button, el } from './dom.ts';
import { fullscreenOnPlay } from './mobileFullscreen.ts';

export interface MenuHandlers {
  /** The word is still on screen, so its letters can be broken up from here. */
  onEnter(letters: readonly HTMLElement[]): void;
  /** Start over while a saved run stands. */
  onNewGame(): void;
  onDaily(): void;
  /** Reload into the version that has just been deployed. */
  onUpdate(): void;
  /** A place was picked by name instead of by swiping. */
  onPlace(place: TitlePlace): void;
}

export type TitlePlace = 'plonk' | 'mint' | 'shoppe';
/** Left to right round the title. It is a loop: the last leads back to the first. */
export const TITLE_PLACES: readonly TitlePlace[] = ['plonk', 'mint', 'shoppe'];
const PLACE_NAMES = { plonk: 'PLÖNK', mint: 'Mint', shoppe: 'Shöppe' } as const;

export interface TitleView {
  readonly place: TitlePlace;
  /** The run the title resumes, or null when there is none. */
  readonly saved: string | null;
  /** Today's board and how the player's try stands, or null while it is locked. */
  readonly daily: { readonly name: string; readonly news: string } | null;
  /** What is waiting in the other places. */
  readonly news: { readonly mint: string; readonly shoppe: string };
  /** A place with something to collect or open. */
  readonly ready: { readonly mint: boolean; readonly shoppe: boolean };
  /** A new player sees only PLÖNK. */
  readonly open: boolean;
}

export interface Menu {
  show(view: TitleView): void;
  /** A newer version of the game is waiting. */
  setUpdate(ready: boolean): void;
  /** Follow the board as it turns: radians, 0 facing front. */
  setTurn(angle: number): void;
  hide(): void;
  isShown(): boolean;
  enter(): void;
  /** Cue a polarity sweep across PLÖNK when the live demo disc crosses a rail. */
  onRailCross(from: 'left' | 'right', toFace: 0 | 1): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Miniature SVG face matching the real 3D PLONK chip: brass bezel, 12 inserts, inlaid ring, mark. */
function chipFaceSvg(face: 'cobalt' | 'vermilion' | 'purple'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  const fill = face === 'cobalt' ? '#437bb3' : face === 'vermilion' ? '#b85637' : '#7c48b8';
  const deep = face === 'cobalt' ? '#0f3f74' : face === 'vermilion' ? '#833a26' : '#4a2078';
  const inserts = Array.from({ length: 12 }, (_, i) => {
    const a = i * 30;
    return `<rect x="29.5" y="4.5" width="5" height="6.5" rx="1.2" fill="#f4ede4" transform="rotate(${a} 32 32)" />`;
  }).join('');
  const mark =
    face === 'cobalt'
      ? '<circle cx="32" cy="32" r="5.5" fill="#f7f1e8" />'
      : face === 'vermilion'
        ? '<rect x="25.5" y="24.5" width="4.4" height="15" rx="1.5" fill="#f7f1e8" /><rect x="34.1" y="24.5" width="4.4" height="15" rx="1.5" fill="#f7f1e8" />'
        : '<circle cx="32" cy="32" r="4.6" fill="#f7f1e8" /><rect x="21.5" y="25.5" width="3.6" height="13" rx="1.4" fill="#f7f1e8" /><rect x="38.9" y="25.5" width="3.6" height="13" rx="1.4" fill="#f7f1e8" />';

  svg.innerHTML = `
    <circle cx="32" cy="32" r="31" fill="#bf9c61" />
    <circle cx="32" cy="32" r="28" fill="${deep}" />
    <circle cx="32" cy="32" r="26.5" fill="${fill}" />
    ${inserts}
    <circle cx="32" cy="32" r="19" fill="none" stroke="#e7c685" stroke-width="2.4" />
    ${mark}
  `;
  return svg;
}

/**
 * A double-sided 3D PLONK chip that spins continuously inside the Ö:
 * rotates once showing Cobalt (blue) and Vermilion (red), then transforms into a Purple PLONK
 * for one full rotation, then returns to Blue/Red and repeats.
 */
function spinningChip(): HTMLElement {
  const stage = el('span', 'logo-chip-stage');
  stage.setAttribute('aria-hidden', 'true');
  const chip = el('span', 'logo-chip');
  const front = el('span', 'logo-chip-face is-cobalt');
  front.append(chipFaceSvg('cobalt'));
  const purpleFront = el('span', 'logo-chip-face is-purple-front');
  purpleFront.append(chipFaceSvg('purple'));
  const rim = el('span', 'logo-chip-rim');
  const back = el('span', 'logo-chip-face is-vermilion');
  back.append(chipFaceSvg('vermilion'));
  const purpleBack = el('span', 'logo-chip-face is-purple-back');
  purpleBack.append(chipFaceSvg('purple'));
  chip.append(front, purpleFront, rim, back, purpleBack);
  chip.addEventListener('animationiteration', () => {
    chip.classList.toggle('is-purple');
  });
  stage.append(chip);
  return stage;
}

const TRAIL_SEGS = 28;

function reducedMotion(): boolean {
  const motion = document.documentElement.dataset.motion;
  return motion
    ? motion === 'reduced'
    : window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Parametrize a rounded stadium perimeter (center 130,50; straight 128; radius 31) with tangent & normal.
function stadiumPoint(u: number): readonly [number, number, number, number, number, number] {
  const straight = 128;
  const rad = 31;
  const arcLen = Math.PI * rad;
  const total = 2 * straight + 2 * arcLen;
  const s = (((u % 1) + 1) % 1) * total;
  if (s < straight) return [66 + s, 50 - rad, 0, -1, 1, 0];
  const s1 = s - straight;
  if (s1 < arcLen) {
    const a = -Math.PI / 2 + (s1 / arcLen) * Math.PI;
    return [
      194 + Math.cos(a) * rad,
      50 + Math.sin(a) * rad,
      Math.cos(a),
      Math.sin(a),
      -Math.sin(a),
      Math.cos(a),
    ];
  }
  const s2 = s1 - arcLen;
  if (s2 < straight) return [194 - s2, 50 + rad, 0, 1, -1, 0];
  const s3 = s2 - straight;
  const a = Math.PI / 2 + (s3 / arcLen) * Math.PI;
  return [
    66 + Math.cos(a) * rad,
    50 + Math.sin(a) * rad,
    Math.cos(a),
    Math.sin(a),
    -Math.sin(a),
    Math.cos(a),
  ];
}

// Smoothly cycle Cobalt Blue -> Antique Gold -> Vermilion Red -> Gold as the orb orbits.
function orbColour(u: number): string {
  const a = u * Math.PI * 2;
  const wBlue = Math.max(0, Math.cos(a));
  const wRed = Math.max(0, -Math.cos(a));
  const wGold = Math.abs(Math.sin(a));
  const r = Math.round(86 * wBlue + 255 * wGold + 236 * wRed);
  const g = Math.round(180 * wBlue + 226 * wGold + 106 * wRed);
  const b = Math.round(255 * wBlue + 148 * wGold + 74 * wRed);
  return `rgb(${Math.min(255, r)} ${Math.min(255, g)} ${Math.min(255, b)})`;
}

/**
 * Attach a hovering 3D color-shifting orb + fading spiral trail around the title or Mint control.
 * Automatically pauses when `isVisible()` is false or reduced motion is enabled.
 */
export function attachSpiralOrb(
  host: HTMLElement,
  isVisible: () => boolean,
): { start(): void; stop(): void } {
  const makeOrbSvg = (cls: string) => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 260 100');
    svg.setAttribute('class', `menu-wave-svg ${cls}`);
    svg.setAttribute('aria-hidden', 'true');
    const segs: SVGLineElement[] = [];
    for (let i = 0; i < TRAIL_SEGS; i++) {
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('stroke-linecap', 'round');
      svg.append(line);
      segs.push(line);
    }
    return { svg, segs };
  };
  const backOrb = makeOrbSvg('is-back-coil');
  const frontOrb = makeOrbSvg('is-front-coil');
  const spark = document.createElementNS(SVG_NS, 'circle');
  spark.setAttribute('class', 'wave-spark');
  spark.setAttribute('r', '3.8');
  frontOrb.svg.append(spark);

  host.prepend(backOrb.svg);
  host.append(frontOrb.svg);

  let raf = 0;
  // The fade is fixed along the tail. Don't rewrite it on every frame.
  for (let i = 0; i < TRAIL_SEGS; i++) {
    const fade = (1 - i / TRAIL_SEGS) ** 2;
    for (const [coil, size, opacity] of [
      [frontOrb, 2.8, 0.96],
      [backOrb, 1.7, 0.45],
    ] as const) {
      const line = coil.segs[i]!;
      line.setAttribute('stroke-width', (0.6 + fade * size).toFixed(2));
      line.setAttribute('opacity', (fade * opacity).toFixed(2));
    }
  }
  const draw = (ms: number): void => {
    const t = ms * 0.0022;
    const turns = 11;
    const hovered = host.classList.contains('is-hovered');
    const baseGap = hovered ? 10.5 : 8.8;
    const amp = hovered ? 4.8 : 3.8;
    const slant = 3.0;
    const headU = (t * 0.14) % 1;
    const trailSpan = hovered ? 0.36 : 0.28;

    const spiralAt = (u: number): readonly [number, number, number] => {
      const [bx, by, nx, ny, tx, ty] = stadiumPoint(u);
      const phi = u * Math.PI * 2 * turns - t * 2.6;
      const radial = baseGap + Math.cos(phi) * amp;
      const z = Math.sin(phi);
      return [bx + nx * radial + tx * z * slant, by + ny * radial + ty * z * slant, z];
    };

    let joint = spiralAt(headU);
    const [hx, hy, hz] = joint;
    for (let i = 0; i < TRAIL_SEGS; i++) {
      const f0 = i / TRAIL_SEGS;
      const f1 = (i + 1) / TRAIL_SEGS;
      const u0 = headU - f0 * trailSpan;
      const u1 = headU - f1 * trailSpan;
      const [x0, y0, z0] = joint;
      joint = spiralAt(u1);
      const [x1, y1, z1] = joint;
      const colour = orbColour(u0);
      const zMid = (z0 + z1) * 0.5;
      const frontSeg = frontOrb.segs[i]!;
      const backSeg = backOrb.segs[i]!;
      const active = zMid >= 0 ? frontSeg : backSeg;
      const hidden = zMid >= 0 ? backSeg : frontSeg;
      active.setAttribute('x1', x0.toFixed(1));
      active.setAttribute('y1', y0.toFixed(1));
      active.setAttribute('x2', x1.toFixed(1));
      active.setAttribute('y2', y1.toFixed(1));
      active.setAttribute('stroke', colour);
      if (hidden.style.display !== 'none') {
        hidden.style.display = 'none';
        active.style.display = '';
      }
    }

    const headCol = orbColour(headU);
    spark.setAttribute('cx', hx.toFixed(1));
    spark.setAttribute('cy', hy.toFixed(1));
    spark.setAttribute('r', (3.0 + (hz + 1) * 0.85).toFixed(1));
    spark.setAttribute('fill', headCol);
    spark.setAttribute('opacity', (0.65 + (hz + 1) * 0.17).toFixed(2));
    frontOrb.svg.style.setProperty('--orb-glow', headCol);
  };

  const tick = (ms: number): void => {
    if (!isVisible() || reducedMotion()) {
      raf = 0;
      return;
    }
    if (!document.querySelector('#overlays [aria-modal="true"]') && !host.closest('.is-scattered'))
      draw(ms);
    raf = window.requestAnimationFrame(tick);
  };
  return {
    start() {
      if (raf) return;
      draw(performance.now());
      if (!reducedMotion()) raf = window.requestAnimationFrame(tick);
    },
    stop() {
      if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
    },
  };
}

/** The main title and the Contract picker share the split Ö and its spinning chip. */
export function createPlonkWordmark(control?: HTMLButtonElement): {
  readonly logo: HTMLElement;
  readonly letters: readonly HTMLElement[];
} {
  const logo = el('h1', 'logo');
  logo.setAttribute('aria-label', 'PLÖNK');
  const word = el('span', 'logo-plonk');
  word.setAttribute('aria-hidden', 'true');

  const left = el('span', 'logo-side logo-left');
  const p = el('span', 'logo-letter', 'P');
  const l = el('span', 'logo-letter', 'L');
  left.append(p, l);

  // Dual-layer Ö clipped cleanly at 50%: left half + left umlaut red, right half + right dot blue.
  const oSlot = el('span', 'logo-o');
  const oGlyph = el('span', 'logo-o-glyph');
  const oLeft = el('span', 'logo-o-half is-red', 'Ö');
  const oRight = el('span', 'logo-o-half is-blue', 'Ö');
  oGlyph.append(oLeft, oRight);
  oSlot.append(oGlyph, spinningChip());

  const right = el('span', 'logo-side logo-right');
  const n = el('span', 'logo-letter is-back', 'N');
  const k = el('span', 'logo-letter is-back', 'K');
  right.append(n, k);

  word.append(left, oSlot, right);
  // Only the title screen is interactive. The Contract picker reuses the plain heading.
  if (control) control.append(word);
  logo.append(control ?? word);
  return { logo, letters: [p, l, oGlyph, n, k] };
}

/** Controls and sheets keep their own taps. The rest of the title screen starts the game. */
const OWN_TAPS = 'button, a, input, select, summary, .modal-scrim, #overlays';

/** A tap anywhere starts the game. The word and the prompt are the buttons that say so. */
export function mountMenu(root: HTMLElement, handlers: MenuHandlers): Menu {
  const element = el('div', 'menu');
  element.hidden = true;
  const lockup = el('div', 'menu-lockup');
  function start(): void {
    if (element.hidden) return;
    fullscreenOnPlay();
    handlers.onEnter(sign.hidden ? letters : [...sign.querySelectorAll<HTMLElement>('span')]);
  }
  const enter = button('', 'menu-enter', start);
  enter.setAttribute('aria-label', 'Play PLÖNK');
  const { logo, letters } = createPlonkWordmark(enter);
  const orb = attachSpiralOrb(enter, () => !element.hidden);
  enter.addEventListener('pointerenter', () => enter.classList.add('is-hovered'));
  enter.addEventListener('pointerleave', () => enter.classList.remove('is-hovered'));
  const progress = el('small', 'menu-progress');
  const verb = el('span', 'menu-verb');
  const resume = button('', 'menu-resume', start);
  resume.append(verb, progress);
  // The Mint and the Shöppe borrow the wordmark's place on the glass.
  const sign = el('span', 'menu-sign');
  sign.setAttribute('aria-hidden', 'true');
  sign.hidden = true;
  const word = enter.querySelector<HTMLElement>('.logo-plonk')!;
  word.after(sign);
  const fresh = button('New game', 'menu-new', () => handlers.onNewGame());
  const daily = button('', 'menu-daily', () => handlers.onDaily());
  const dailyLabel = el('span');
  const dailyNews = el('small');
  daily.append(dailyLabel, dailyNews);
  const update = button('Update ready', 'btn update-ready menu-update', () => handlers.onUpdate());
  update.hidden = true;
  const nav = el('nav', 'menu-places');
  nav.setAttribute('aria-label', 'Places');
  const tabs = TITLE_PLACES.map((place) => {
    const tab = button(PLACE_NAMES[place], 'menu-place', () => handlers.onPlace(place));
    tab.dataset.place = place;
    nav.append(tab);
    return tab;
  });
  const actions = el('div', 'menu-actions');
  actions.append(resume, fresh, daily);
  lockup.append(logo, actions);
  element.append(update, lockup, nav);
  root.append(element);
  document.addEventListener('click', (event) => {
    if (element.hidden || (event.target as Element).closest?.(OWN_TAPS)) return;
    start();
  });

  const turnPairs: readonly (readonly [number, number])[] = [
    [0, 3],
    [1, 4],
    [1, 2],
    [0, 4],
  ];
  let crossCount = 0;
  for (const glyph of letters) {
    glyph.addEventListener('animationend', () => {
      glyph.classList.remove('is-seam-blue', 'is-seam-red', 'is-seam-turn');
    });
  }

  let shownBefore = false;
  return {
    show({ place, saved, daily: board, news, ready, open }) {
      const arriving = element.hidden;
      element.hidden = false;
      element.dataset.place = place;
      const home = place === 'plonk';
      const name = PLACE_NAMES[place];
      word.hidden = !home;
      sign.hidden = home;
      sign.replaceChildren(...(home ? [] : [...name.toUpperCase()].map((c) => el('span', '', c))));
      const detail = home ? saved : news[place];
      verb.textContent = !home ? 'Tap to enter' : saved ? 'Tap to continue' : 'Tap to play';
      progress.hidden = !detail;
      progress.textContent = detail ?? '';
      fresh.hidden = !home || saved === null;
      daily.hidden = !home || !board;
      dailyLabel.textContent = board?.name ?? '';
      dailyNews.textContent = board?.news ?? '';
      nav.hidden = !open;
      enter.setAttribute(
        'aria-label',
        `${!home ? 'Enter' : saved ? 'Continue' : 'Play'} ${name}${detail ? ', ' + detail : ''}`,
      );
      for (const tab of tabs) {
        const key = tab.dataset.place as TitlePlace;
        const waiting = key !== 'plonk' && ready[key];
        tab.classList.toggle('has-news', waiting);
        tab.setAttribute(
          'aria-label',
          PLACE_NAMES[key] + (key === 'plonk' ? '' : ', ' + news[key]),
        );
        if (key === place) tab.setAttribute('aria-current', 'page');
        else tab.removeAttribute('aria-current');
      }
      orb.start();
      // Keep focus on the title when returning to the title screen; on first load leave unfocused.
      if (shownBefore && arriving) enter.focus();
      shownBefore = true;
    },
    setUpdate(ready) {
      update.hidden = !ready;
    },
    setTurn(angle) {
      lockup.style.transform = angle
        ? `perspective(900px) translateX(calc(min(34vw, 26svh) * ${Math.sin(angle).toFixed(4)})) rotateY(${angle.toFixed(4)}rad)`
        : '';
      lockup.style.opacity = angle ? Math.max(0, Math.cos(angle) * 1.25 - 0.25).toFixed(3) : '';
    },
    hide() {
      element.hidden = true;
      orb.stop();
      enter.classList.remove('is-hovered');
      for (const glyph of letters) {
        glyph.classList.remove('is-seam-blue', 'is-seam-red', 'is-seam-turn');
      }
    },
    isShown: () => !element.hidden,
    enter: start,
    onRailCross(from, toFace) {
      if (element.hidden || reducedMotion()) return;
      const order = from === 'left' ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0];
      const turnPair = turnPairs[crossCount % turnPairs.length]!;
      crossCount++;
      const tone = toFace === 1 ? 'is-seam-red' : 'is-seam-blue';
      order.forEach((index, step) => {
        const glyph = letters[index]!;
        glyph.classList.remove('is-seam-blue', 'is-seam-red', 'is-seam-turn');
        void glyph.offsetWidth;
        glyph.style.setProperty('--wave-delay', `${step * 65}ms`);
        glyph.classList.add(tone);
        if (index === turnPair[0] || index === turnPair[1]) {
          glyph.classList.add('is-seam-turn');
        }
      });
    },
  };
}
