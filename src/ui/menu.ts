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

/**
 * The title screen. It sits over the board, which keeps playing demo drops behind it.
 */
export function mountMenu(root: HTMLElement, handlers: MenuHandlers, version: string): Menu {
  const element = el('div', 'menu');
  element.hidden = true;
  const title = el('header', 'menu-title');
  const logo = el('h1', 'logo');
  logo.append(el('span', 'logo-mobius', 'Möbius'), el('span', 'logo-plonk', 'Plonk'));
  title.append(el('p', 'menu-kicker', 'A board with a half-twist'), logo);

  const continueButton = button('', 'menu-btn menu-continue', () => handlers.onContinue());
  const continueLabel = el('span', 'menu-btn-label', 'Continue');
  const continueDetail = el('span', 'menu-btn-detail');
  continueButton.append(continueLabel, continueDetail);
  const fresh = button('', 'menu-btn menu-new', () => handlers.onNewContract());
  fresh.append(
    el('span', 'menu-btn-label', 'New Contract'),
    el('span', 'menu-btn-detail', 'Five rounds, rising quotas'),
  );
  const row = el('div', 'menu-row');
  row.append(
    button('How to play', 'menu-small', () => handlers.onHelp()),
    button('Settings', 'menu-small', () => handlers.onSettings()),
    button('Records', 'menu-small', () => handlers.onRecords()),
  );
  const nav = el('nav', 'menu-actions');
  nav.setAttribute('aria-label', 'Main menu');
  nav.append(continueButton, fresh, row);
  const foot = el('footer', 'menu-foot', version);
  element.append(title, el('div', 'menu-spacer'), nav, foot);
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
