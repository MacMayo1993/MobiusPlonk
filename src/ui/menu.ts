import { button, el } from './dom.ts';

export interface MenuHandlers {
  onEnter(): void;
}

export interface Menu {
  show(): void;
  hide(): void;
  isShown(): boolean;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Miniature SVG face matching the real 3D PLONK chip: brass bezel, 12 inserts, inlaid ring, mark. */
function chipFaceSvg(face: 'cobalt' | 'vermilion'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  const fill = face === 'cobalt' ? '#1f5ae0' : '#e8431f';
  const deep = face === 'cobalt' ? '#12368d' : '#96220b';
  const inserts = Array.from({ length: 12 }, (_, i) => {
    const a = i * 30;
    return `<rect x="29.5" y="4.5" width="5" height="6.5" rx="1.2" fill="#f3eee2" transform="rotate(${a} 32 32)" />`;
  }).join('');
  const mark =
    face === 'cobalt'
      ? '<circle cx="32" cy="32" r="5.5" fill="#f6f2e8" />'
      : '<rect x="25.5" y="24.5" width="4.4" height="15" rx="1.5" fill="#f6f2e8" /><rect x="34.1" y="24.5" width="4.4" height="15" rx="1.5" fill="#f6f2e8" />';

  svg.innerHTML = `
    <circle cx="32" cy="32" r="31" fill="#c79a4a" />
    <circle cx="32" cy="32" r="28" fill="${deep}" />
    <circle cx="32" cy="32" r="26.5" fill="${fill}" />
    ${inserts}
    <circle cx="32" cy="32" r="19" fill="none" stroke="#f0c46a" stroke-width="2.4" />
    ${mark}
  `;
  return svg;
}

/** A double-sided 3D PLONK chip that spins continuously inside the Ö. */
function spinningChip(): HTMLElement {
  const stage = el('span', 'logo-chip-stage');
  stage.setAttribute('aria-hidden', 'true');
  const chip = el('span', 'logo-chip');
  const front = el('span', 'logo-chip-face is-cobalt');
  front.append(chipFaceSvg('cobalt'));
  const rim = el('span', 'logo-chip-rim');
  const back = el('span', 'logo-chip-face is-vermilion');
  back.append(chipFaceSvg('vermilion'));
  chip.append(front, rim, back);
  stage.append(chip);
  return stage;
}

/**
 * The title screen: the cabinet keeps playing demo drops across the whole screen behind a
 * machined dark-glass nameplate carrying the 3D flipping PLÖNK wordmark (with a spinning chip
 * inside the Ö) and a tactile Enter switch.
 */
export function mountMenu(root: HTMLElement, handlers: MenuHandlers): Menu {
  const element = el('div', 'menu');
  element.hidden = true;

  const plate = el('div', 'menu-plate');
  const sheen = el('div', 'menu-plate-sheen');
  sheen.setAttribute('aria-hidden', 'true');

  // Four tiny recessed corner hardware rivets.
  const rivets = ['tl', 'tr', 'bl', 'br'].map((pos) => {
    const rivet = el('span', `menu-rivet menu-rivet-${pos}`);
    rivet.setAttribute('aria-hidden', 'true');
    return rivet;
  });

  // Wordmark: PL (cobalt) · Ö (red left / blue right, centred) · NK (vermilion, mirrored back face).
  const logo = el('h1', 'logo');
  const name = 'PLÖNK';
  logo.setAttribute('aria-label', name);
  const word = el('span', 'logo-plonk');
  word.setAttribute('aria-hidden', 'true');

  const makeLetter = (letter: string, index: number, extra = ''): HTMLElement => {
    const node = el('span', extra ? `logo-letter ${extra}` : 'logo-letter', letter);
    node.style.setProperty('--i', String(index));
    return node;
  };

  const left = el('span', 'logo-side logo-left');
  left.append(makeLetter('P', 0), makeLetter('L', 1));

  // Dual-layer Ö clipped cleanly at 50%: left half + left umlaut dot red, right half + right dot blue.
  const oSlot = el('span', 'logo-o');
  const oGlyph = el('span', 'logo-o-glyph');
  oGlyph.style.setProperty('--i', '2');
  const oLeft = el('span', 'logo-o-half is-red', 'Ö');
  const oRight = el('span', 'logo-o-half is-blue', 'Ö');
  oGlyph.append(oLeft, oRight);
  oSlot.append(oGlyph, spinningChip());

  const right = el('span', 'logo-side logo-right');
  right.append(makeLetter('N', 3, 'is-back'), makeLetter('K', 4, 'is-back'));

  word.append(left, oSlot, right);
  logo.append(word);

  // Tactile machined Enter switch.
  const enter = button('', 'btn menu-enter', () => handlers.onEnter());
  enter.append(el('span', 'menu-enter-label', 'Enter'), el('kbd', 'menu-enter-key', '↵'));

  plate.append(sheen, ...rivets, logo, enter);
  element.append(plate);
  root.append(element);

  // Subtle brushed-metal pointer highlight on fine pointers (desktop).
  plate.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const rect = plate.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    plate.style.setProperty('--mx', `${x.toFixed(1)}%`);
    plate.style.setProperty('--my', `${y.toFixed(1)}%`);
  });

  let shownBefore = false;
  return {
    show() {
      element.hidden = false;
      // Keep focus on the menu when returning to it; on first load leave the page unfocused.
      if (shownBefore) enter.focus();
      shownBefore = true;
    },
    hide() {
      element.hidden = true;
    },
    isShown: () => !element.hidden,
  };
}
