import { button, el } from './dom.ts';

export type DropAction = 'drop' | 'skip' | 'wait';

export interface AimModel {
  readonly chute: number;
  readonly chutes: number;
  readonly action: DropAction;
  /** The Twin Hopper's last drop launches two discs. */
  readonly twin: boolean;
  /** Chutes can be changed (default: only when a drop can start). */
  readonly chutesEnabled?: boolean;
}

export interface AimHandlers {
  onSelectChute(index: number): void;
  onDropAction(): void;
}

export interface AimBar {
  readonly element: HTMLElement;
  update(model: AimModel): void;
}

/** Chute selector and the Drop / Skip button: the bottom bar while aiming. */
export function mountAimBar(handlers: AimHandlers, chutes: number): AimBar {
  const element = el('div', 'aim-bar');
  const group = el('div', 'chutes');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Chute');
  const chuteButtons = Array.from({ length: chutes }, (_, i) => {
    const node = button(String(i + 1), 'chute', () => handlers.onSelectChute(i));
    node.setAttribute('aria-label', `Chute ${i + 1}`);
    group.append(node);
    return node;
  });
  const drop = button('', 'drop', () => handlers.onDropAction());
  const dropLabel = el('span', 'drop-label', 'Drop');
  const key = el('kbd', 'key-hint', 'Space');
  key.setAttribute('aria-hidden', 'true');
  drop.append(dropLabel, key);
  element.append(group, drop);
  return {
    element,
    update(model) {
      chuteButtons.forEach((node, i) => {
        node.setAttribute('aria-pressed', String(i === model.chute));
        node.disabled = !(model.chutesEnabled ?? model.action === 'drop');
      });
      dropLabel.textContent =
        model.action === 'skip'
          ? 'Skip'
          : model.twin && model.action === 'drop'
            ? 'Drop ×2'
            : 'Drop';
      drop.disabled = model.action === 'wait';
      drop.classList.toggle('is-skip', model.action === 'skip');
    },
  };
}
