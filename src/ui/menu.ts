import { button, el } from './dom.ts';

export interface MenuModel {
  /** A one-line summary of the Mint ("Lv 3 · 1,234 brass"). */
  readonly mint: string;
}

export interface MenuHandlers {
  onEnter(): void;
  onHelp(): void;
  onSettings(): void;
  onRecords(): void;
}

export interface Menu {
  show(model: MenuModel): void;
  hide(): void;
  isShown(): boolean;
}

function item(label: string, detail: string, onClick: () => void): HTMLButtonElement {
  const node = button('', 'menu-item', onClick);
  const num = el('span', 'menu-num');
  num.setAttribute('aria-hidden', 'true');
  node.append(num, el('span', 'menu-label', label), el('span', 'menu-detail', detail));
  return node;
}

/**
 * The title screen: the name set large over the cabinet, which keeps playing demo drops, and a
 * numbered list of what to do. Entering goes to the Mint, where Contracts start.
 */
export function mountMenu(root: HTMLElement, handlers: MenuHandlers, version: string): Menu {
  const element = el('div', 'menu');
  element.hidden = true;
  const title = el('header', 'menu-title');
  const logo = el('h1', 'logo');
  logo.setAttribute('aria-label', 'PLONK');
  const word = el('span', 'logo-plonk');
  word.setAttribute('aria-hidden', 'true');
  // One letter per span, so the word can turn over a letter at a time.
  [...'PLONK'].forEach((letter, i) => {
    const node = el('span', 'logo-letter', letter);
    node.style.setProperty('--i', String(i));
    word.append(node);
  });
  logo.append(word);
  const strap = el('p', 'menu-strap');
  strap.append(
    el('span', 'strap-cobalt', 'One board'),
    el('span', 'strap-sep', '/'),
    el('span', 'strap-vermilion', 'one half-twist'),
    el('span', 'strap-sep', '/'),
    el('span', '', 'two faces'),
  );
  title.append(logo, strap);

  const enter = item('Enter the Mint', '', () => handlers.onEnter());
  enter.classList.add('is-primary');
  const enterDetail = enter.querySelector<HTMLElement>('.menu-detail')!;
  const nav = el('nav', 'menu-list');
  nav.setAttribute('aria-label', 'Main menu');
  nav.append(
    enter,
    item('How to play', 'Rules, parts, relics', () => handlers.onHelp()),
    item('Settings', 'Speed, sound, motion', () => handlers.onSettings()),
    item('Records', 'Best runs on this device', () => handlers.onRecords()),
  );
  const foot = el('footer', 'menu-foot');
  foot.append(el('span', '', version), el('span', 'menu-foot-hint', 'Enter to play · Space drops'));
  const panel = el('div', 'menu-panel');
  panel.append(nav, foot);
  element.append(title, el('div', 'menu-spacer'), panel);
  root.append(element);

  let shownBefore = false;
  return {
    show(model) {
      enterDetail.textContent = model.mint;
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
