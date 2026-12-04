import { button, el } from './dom.ts';

export interface MenuModel {
  /** A one-line summary of the saved Contract, or null when there is none. */
  readonly saved: string | null;
}

export interface MenuHandlers {
  onContinue(): void;
  onNewContract(): void;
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
 * numbered list of what to do. Numbers come from a CSS counter, so they close up when Continue
 * is hidden.
 */
export function mountMenu(root: HTMLElement, handlers: MenuHandlers, version: string): Menu {
  const element = el('div', 'menu');
  element.hidden = true;
  const title = el('header', 'menu-title');
  const logo = el('h1', 'logo');
  logo.append(el('span', 'logo-mobius', 'Möbius'), el('span', 'logo-plonk', 'Plonk'));
  const strap = el('p', 'menu-strap');
  strap.append(
    el('span', 'strap-cobalt', 'One board'),
    el('span', 'strap-sep', '/'),
    el('span', 'strap-vermilion', 'one half-twist'),
    el('span', 'strap-sep', '/'),
    el('span', '', 'two faces'),
  );
  title.append(logo, strap);

  const continueButton = item('Continue', '', () => handlers.onContinue());
  const continueDetail = continueButton.querySelector<HTMLElement>('.menu-detail')!;
  const fresh = item('New Contract', 'Five rounds, rising quotas', () => handlers.onNewContract());
  const nav = el('nav', 'menu-list');
  nav.setAttribute('aria-label', 'Main menu');
  nav.append(
    continueButton,
    fresh,
    item('How to play', 'Rules, parts, relics', () => handlers.onHelp()),
    item('Settings', 'Speed, sound, motion', () => handlers.onSettings()),
    item('Records', 'Best runs on this device', () => handlers.onRecords()),
  );
  const foot = el('footer', 'menu-foot');
  foot.append(el('span', '', version), el('span', 'menu-foot-hint', 'Esc pauses · Space drops'));
  const panel = el('div', 'menu-panel');
  panel.append(nav, foot);
  element.append(title, el('div', 'menu-spacer'), panel);
  root.append(element);

  let shownBefore = false;
  return {
    show(model) {
      continueButton.hidden = model.saved === null;
      continueDetail.textContent = model.saved ?? '';
      fresh.classList.toggle('is-primary', model.saved === null);
      continueButton.classList.toggle('is-primary', model.saved !== null);
      element.hidden = false;
      // Keep focus on the menu when returning to it; on first load leave the page unfocused.
      if (shownBefore) (model.saved ? continueButton : fresh).focus();
      shownBefore = true;
    },
    hide() {
      element.hidden = true;
    },
    isShown: () => !element.hidden,
  };
}
