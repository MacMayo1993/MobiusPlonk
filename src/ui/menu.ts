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

/**
 * The title screen: the name set large over the cabinet, which keeps playing demo drops, one
 * big key into the Mint (where Contracts start) and a row of smaller keys under it.
 */
export function mountMenu(root: HTMLElement, handlers: MenuHandlers, version: string): Menu {
  const element = el('div', 'menu');
  element.hidden = true;
  const title = el('header', 'menu-title');
  const logo = el('h1', 'logo');
  const name = 'PLÖNK';
  logo.setAttribute('aria-label', name);
  const word = el('span', 'logo-plonk');
  word.setAttribute('aria-hidden', 'true');
  // One letter per span, so the word can turn over a letter at a time.
  [...name].forEach((letter, i) => {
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

  const enter = button('', 'menu-enter', () => handlers.onEnter());
  const enterDetail = el('span', 'menu-enter-detail');
  enter.append(el('span', 'menu-enter-label', 'Enter the Mint'), enterDetail);
  const more = el('div', 'menu-more');
  more.append(
    button('How to play', 'btn menu-key', () => handlers.onHelp()),
    button('Settings', 'btn menu-key', () => handlers.onSettings()),
    button('Records', 'btn menu-key', () => handlers.onRecords()),
  );
  const nav = el('nav', 'menu-list');
  nav.setAttribute('aria-label', 'Main menu');
  nav.append(enter, more);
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
