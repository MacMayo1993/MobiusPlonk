import { button, el } from './dom.ts';

export interface MenuHandlers {
  onEnter(): void;
}

export interface Menu {
  show(): void;
  hide(): void;
  isShown(): boolean;
}

/**
 * The title screen: the cabinet keeps playing demo drops across the whole screen, and a nameplate
 * in the middle of it carries the name and one key, Enter, which opens the Mint. Settings, How to
 * play and Records live behind the Mint's menu button.
 */
export function mountMenu(root: HTMLElement, handlers: MenuHandlers): Menu {
  const element = el('div', 'menu');
  element.hidden = true;
  const plate = el('div', 'menu-plate twist');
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

  const enter = button('Enter', 'btn btn-primary menu-enter', () => handlers.onEnter());
  plate.append(logo, enter);
  element.append(plate);
  root.append(element);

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
