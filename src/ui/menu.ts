import { button, el } from './dom.ts';
import { fullscreenOnPlay } from './mobileFullscreen.ts';

export interface MenuHandlers {
  onEnter(): void;
  onRecovery?: () => void;
}

export interface Menu {
  show(): void;
  hide(): void;
  isShown(): boolean;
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
 * Attach a hovering 3D color-shifting orb + fading spiral trail around a pill host element.
 * Automatically pauses when `isVisible()` is false or reduced motion is enabled.
 */
export function attachSpiralOrb(
  host: HTMLElement,
  isVisible: () => boolean,
): { start(): void; stop(): void } {
  const makeOrbSvg = (cls: string) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 260 100');
    svg.setAttribute('class', `menu-wave-svg ${cls}`);
    svg.setAttribute('aria-hidden', 'true');
    const segs: SVGLineElement[] = [];
    for (let i = 0; i < TRAIL_SEGS; i++) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('stroke-linecap', 'round');
      svg.append(line);
      segs.push(line);
    }
    return { svg, segs };
  };
  const backOrb = makeOrbSvg('is-back-coil');
  const frontOrb = makeOrbSvg('is-front-coil');
  const spark = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  spark.setAttribute('class', 'wave-spark');
  spark.setAttribute('r', '3.8');
  frontOrb.svg.append(spark);

  host.prepend(backOrb.svg);
  host.append(frontOrb.svg);

  const reduced = () =>
    document.body.dataset.motion === 'reduced' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let raf = 0;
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

    for (let i = 0; i < TRAIL_SEGS; i++) {
      const f0 = i / TRAIL_SEGS;
      const f1 = (i + 1) / TRAIL_SEGS;
      const u0 = headU - f0 * trailSpan;
      const u1 = headU - f1 * trailSpan;
      const [x0, y0, z0] = spiralAt(u0);
      const [x1, y1, z1] = spiralAt(u1);
      const fade = (1 - f0) * (1 - f0);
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
      active.setAttribute('stroke-width', (0.6 + fade * (zMid >= 0 ? 2.8 : 1.7)).toFixed(2));
      active.setAttribute('opacity', (fade * (zMid >= 0 ? 0.96 : 0.45)).toFixed(2));
      hidden.setAttribute('opacity', '0');
    }

    const [hx, hy, hz] = spiralAt(headU);
    const headCol = orbColour(headU);
    spark.setAttribute('cx', hx.toFixed(1));
    spark.setAttribute('cy', hy.toFixed(1));
    spark.setAttribute('r', (3.0 + (hz + 1) * 0.85).toFixed(1));
    spark.setAttribute('fill', headCol);
    spark.setAttribute('opacity', (0.65 + (hz + 1) * 0.17).toFixed(2));
    frontOrb.svg.style.setProperty('--orb-glow', headCol);
  };

  const tick = (ms: number): void => {
    if (!isVisible() || reduced()) {
      raf = 0;
      return;
    }
    draw(ms);
    raf = window.requestAnimationFrame(tick);
  };
  return {
    start() {
      draw(0);
      if (!raf && !reduced()) raf = window.requestAnimationFrame(tick);
    },
    stop() {
      if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
    },
  };
}

/** Build the floating PLÖNK wordmark (PL blue · split Ö + spinning 3D chip · NK red). */
export function createPlonkWordmark(): {
  readonly logo: HTMLElement;
  readonly letters: readonly HTMLElement[];
} {
  const logo = el('h1', 'logo');
  logo.setAttribute('aria-label', 'PLÖNK');
  const word = el('span', 'logo-plonk');
  word.setAttribute('aria-hidden', 'true');

  const makeLetter = (letter: string, index: number, extra = ''): HTMLElement => {
    const node = el('span', extra ? `logo-letter ${extra}` : 'logo-letter', letter);
    node.style.setProperty('--i', String(index));
    return node;
  };

  const left = el('span', 'logo-side logo-left');
  const p = makeLetter('P', 0);
  const l = makeLetter('L', 1);
  left.append(p, l);

  // Dual-layer Ö clipped cleanly at 50%: left half + left umlaut red, right half + right dot blue.
  const oSlot = el('span', 'logo-o');
  const oGlyph = el('span', 'logo-o-glyph');
  oGlyph.style.setProperty('--i', '2');
  const oLeft = el('span', 'logo-o-half is-red', 'Ö');
  const oRight = el('span', 'logo-o-half is-blue', 'Ö');
  oGlyph.append(oLeft, oRight);
  oSlot.append(oGlyph, spinningChip());

  const right = el('span', 'logo-side logo-right');
  const n = makeLetter('N', 3, 'is-back');
  const k = makeLetter('K', 4, 'is-back');
  right.append(n, k);

  word.append(left, oSlot, right);
  logo.append(word);
  return { logo, letters: [p, l, oGlyph, n, k] };
}

/**
 * The title screen places a floating PLÖNK wordmark over the live 3D cabinet,
 * with a spinning chip inside the Ö and the Play button centered below.
 */
export function mountMenu(root: HTMLElement, handlers: MenuHandlers): Menu {
  const element = el('div', 'menu');
  element.hidden = true;

  const lockup = el('div', 'menu-lockup');

  // Floating title lockup: PL (cobalt, red orbit) · Ö (split + spinning chip) · NK (vermilion, blue orbit).
  const hero = el('div', 'menu-hero');
  const { logo, letters } = createPlonkWordmark();
  hero.append(logo);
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

  const reducedMotion = () =>
    document.body.dataset.motion === 'reduced' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let collapsing = false;
  const orbitPill = el('div', 'menu-orbit-pill');
  const enter = button('', 'btn menu-enter', () => {
    if (collapsing) return;
    fullscreenOnPlay();
    if (reducedMotion()) {
      handlers.onEnter();
      return;
    }
    collapsing = true;
    lockup.classList.add('is-collapsing');
    window.setTimeout(() => {
      collapsing = false;
      lockup.classList.remove('is-collapsing');
      handlers.onEnter();
    }, 360);
  });

  // Nested non-Euclidean Poincaré / Möbius portal rings inside the transparent glass button.
  const portal = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  portal.setAttribute('viewBox', '0 0 220 76');
  portal.setAttribute('class', 'menu-portal-svg');
  portal.setAttribute('aria-hidden', 'true');
  portal.innerHTML =
    '<g class="portal-layer portal-outer">' +
    '<ellipse cx="110" cy="38" rx="96" ry="30" fill="none" stroke="url(#portal-grad)" stroke-width="1.2" stroke-dasharray="10 6"/>' +
    '<path class="portal-mobius" d="M36 38 C36 14, 88 14, 110 38 C132 62, 184 62, 184 38 C184 14, 132 14, 110 38 C88 62, 36 62, 36 38 Z" fill="none" stroke="url(#portal-grad)" stroke-width="1.35" opacity="0.65"/>' +
    '</g>' +
    '<g class="portal-layer portal-mid">' +
    '<ellipse cx="110" cy="38" rx="72" ry="22" fill="none" stroke="#98c8ea" stroke-width="1" opacity="0.55" stroke-dasharray="5 5"/>' +
    '</g>' +
    '<g class="portal-layer portal-inner">' +
    '<ellipse cx="110" cy="38" rx="48" ry="15" fill="none" stroke="#eea887" stroke-width="1" opacity="0.55" stroke-dasharray="4 4"/>' +
    '</g>' +
    '<defs><linearGradient id="portal-grad" x1="0%" y1="0%" x2="100%" y2="0%">' +
    '<stop offset="0%" stop-color="#6da8d9"/>' +
    '<stop offset="50%" stop-color="#ffe7a8"/>' +
    '<stop offset="100%" stop-color="#e87956"/>' +
    '</linearGradient></defs>';

  const label = el('span', 'menu-enter-label', 'Play');
  label.dataset.text = 'Play';
  enter.append(portal, label, el('kbd', 'menu-enter-key', '↵'));
  orbitPill.append(enter);

  const orb = attachSpiralOrb(orbitPill, () => !element.hidden);
  const startWaves = () => orb.start();
  const stopWaves = () => orb.stop();

  // Non-Euclidean inverse-parallax & polarity tracking on pointer hover.
  const resetWarp = () => {
    orbitPill.style.setProperty('--mx', '0');
    orbitPill.style.setProperty('--my', '0');
    orbitPill.style.setProperty('--px', '50%');
    orbitPill.style.setProperty('--py', '50%');
    orbitPill.classList.remove('is-hovered');
  };
  orbitPill.addEventListener('pointermove', (e) => {
    if (reducedMotion()) return;
    const r = orbitPill.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    orbitPill.style.setProperty('--mx', nx.toFixed(3));
    orbitPill.style.setProperty('--my', ny.toFixed(3));
    orbitPill.style.setProperty('--px', `${(((nx + 1) / 2) * 100).toFixed(1)}%`);
    orbitPill.style.setProperty('--py', `${(((ny + 1) / 2) * 100).toFixed(1)}%`);
    orbitPill.classList.add('is-hovered');
  });
  orbitPill.addEventListener('pointerleave', resetWarp);
  resetWarp();

  lockup.append(hero, orbitPill);
  if (handlers.onRecovery) {
    const recover = handlers.onRecovery;
    lockup.append(button('Recover saved board', 'menu-recovery', recover));
  }
  element.append(lockup);
  root.append(element);

  let shownBefore = false;
  return {
    show() {
      element.hidden = false;
      startWaves();
      // Keep focus on Play when returning to the title screen; on first load leave unfocused.
      if (shownBefore) enter.focus();
      shownBefore = true;
    },
    hide() {
      element.hidden = true;
      stopWaves();
      for (const glyph of letters) {
        glyph.classList.remove('is-seam-blue', 'is-seam-red', 'is-seam-turn');
      }
    },
    isShown: () => !element.hidden,
    onRailCross(from, toFace) {
      if (element.hidden) return;
      if (
        document.body.dataset.motion === 'reduced' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      const order = from === 'left' ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0];
      const turnPair = turnPairs[crossCount % turnPairs.length]!;
      crossCount++;
      const tone = toFace === 1 ? 'is-seam-red' : 'is-seam-blue';
      orbitPill.classList.remove('is-seam-blue', 'is-seam-red');
      void orbitPill.offsetWidth;
      orbitPill.classList.add(tone);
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
