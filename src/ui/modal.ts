import { button, el } from './dom.ts';

/**
 * Dialogs over the game: one stack, focus moved in and restored on close, Tab kept inside,
 * Escape closes the top dialog when it allows that.
 */
export interface ModalOptions {
  readonly title: string;
  readonly body: HTMLElement;
  /** The supplied page provides its own heading and controls and fills the viewport. */
  readonly fullPage?: boolean;
  readonly className?: string;
  /** Escape and the close button dismiss it (default true). */
  readonly dismissable?: boolean;
  readonly onClose?: () => void;
}

export interface Modal {
  close(): void;
  readonly element: HTMLElement;
}

export interface ModalHost {
  open(options: ModalOptions): Modal;
  /** True while any dialog is open. */
  isOpen(): boolean;
  current(): HTMLElement | null;
  closeAll(): void;
}

/** Recheck on every Tab. Collapsed details can leave their buttons with a non-null offsetParent. */
function tabStops(root: HTMLElement): HTMLElement[] {
  const candidates = root.querySelectorAll<HTMLElement>(
    'button, [href], input, select, textarea, details > summary:first-of-type, [tabindex]',
  );
  return [...candidates].filter(
    (node) =>
      node.tabIndex >= 0 &&
      !node.matches(':disabled') &&
      !node.closest('[inert]') &&
      (node.checkVisibility?.({ visibilityProperty: true }) ??
        (node.offsetParent !== null &&
          getComputedStyle(node).visibility === 'visible' &&
          !node.closest('details:not([open]) > :not(summary)'))),
  );
}

function focusDialog(modal: Modal): void {
  const items = tabStops(modal.element);
  const target = items.find((item) => item.hasAttribute('data-autofocus')) ?? items[0];
  if (target) target.focus();
  else {
    const dialog = modal.element.querySelector<HTMLElement>('[role="dialog"]')!;
    dialog.tabIndex = -1;
    dialog.focus();
  }
}

export function createModalHost(root: HTMLElement): ModalHost {
  const stack: { modal: Modal; options: ModalOptions; restore: Element | null }[] = [];

  const close = (modal: Modal): void => {
    const index = stack.findIndex((entry) => entry.modal === modal);
    if (index < 0) return;
    const wasTop = index === stack.length - 1;
    const [entry] = stack.splice(index, 1);
    entry!.modal.element.remove();
    if (wasTop) {
      const previous = stack.at(-1)?.modal;
      if (entry!.restore instanceof HTMLElement && entry!.restore.isConnected)
        entry!.restore.focus();
      if (previous && !previous.element.contains(document.activeElement)) focusDialog(previous);
    }
    entry!.options.onClose?.();
  };

  window.addEventListener(
    'keydown',
    (event) => {
      const top = stack[stack.length - 1];
      if (!top) return;
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        event.preventDefault();
        if (top.options.dismissable !== false) close(top.modal);
        return;
      }
      if (event.key === 'Tab') {
        const items = tabStops(top.modal.element);
        const first = items[0];
        const last = items.at(-1);
        if (!first || !last) {
          event.preventDefault();
          focusDialog(top.modal);
          return;
        }
        // A replaced control can leave focus on the document. Also handle sections focused
        // programmatically between tab stops, such as the socket picker and Shoppe headings.
        const active = document.activeElement;
        const boundary = event.shiftKey ? first : last;
        const direction = event.shiftKey
          ? Node.DOCUMENT_POSITION_PRECEDING
          : Node.DOCUMENT_POSITION_FOLLOWING;
        if (
          !active ||
          !top.modal.element.contains(active) ||
          !(active.compareDocumentPosition(boundary) & direction)
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
      // Other keys (arrows for tabs, segmented controls, the volume slider) must reach the
      // dialog's controls. The game's own key handler ignores input while a dialog is open.
    },
    { capture: true },
  );

  return {
    open(options) {
      const scrim = el(
        'div',
        `${options.fullPage ? 'modal-page' : 'modal-scrim'} ${options.className ?? ''}`,
      );
      const dialog = options.fullPage ? options.body : el('section', 'modal twist');
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      const modal: Modal = { element: scrim, close: () => close(modal) };
      if (options.fullPage) {
        dialog.setAttribute('aria-label', options.title);
      } else {
        const heading = el('h2', 'modal-title', options.title);
        heading.id = `modal-${Math.random().toString(36).slice(2)}`;
        dialog.setAttribute('aria-labelledby', heading.id);
        const head = el('header', 'modal-head');
        // Each dialog opens as a page of the Elements: a woodcut headpiece over its title.
        const headpiece = el('div', 'book-headpiece');
        headpiece.setAttribute('aria-hidden', 'true');
        head.append(headpiece, heading);
        if (options.dismissable !== false) {
          const x = button('', 'modal-close', () => close(modal));
          x.setAttribute('aria-label', 'Close');
          x.title = 'Close (Esc)';
          x.setAttribute('aria-keyshortcuts', 'Escape');
          const cross = el('span', 'modal-x', '×');
          cross.setAttribute('aria-hidden', 'true');
          x.append(cross);
          head.append(x);
          scrim.addEventListener('pointerdown', (event) => {
            if (event.target === scrim) close(modal);
          });
        }
        dialog.append(head, options.body);
      }
      scrim.append(dialog);
      root.append(scrim);
      stack.push({ modal, options, restore: document.activeElement });
      // A text-only page needs a way to scroll past the fixed Close button on short screens.
      if (
        !options.fullPage &&
        options.body.scrollHeight > options.body.clientHeight &&
        !tabStops(options.body).length
      )
        options.body.tabIndex = 0;
      focusDialog(modal);
      return modal;
    },
    isOpen: () => stack.length > 0,
    current: () => stack.at(-1)?.modal.element ?? null,
    closeAll() {
      while (stack.length > 0) close(stack[stack.length - 1]!.modal);
    },
  };
}

/** A yes/no question. Resolves true on confirm. */
export function confirm(
  host: ModalHost,
  title: string,
  message: string,
  confirmLabel: string,
  danger = false,
): Promise<boolean> {
  return new Promise((resolve) => {
    let answered = false;
    const body = el('div', 'modal-body');
    body.append(el('p', 'confirm-text', message));
    const actions = el('div', 'modal-actions');
    const cancel = button('Cancel', 'btn', () => {
      answered = true;
      modal.close();
      resolve(false);
    });
    const ok = button(confirmLabel, danger ? 'btn btn-danger' : 'btn btn-primary', () => {
      answered = true;
      modal.close();
      resolve(true);
    });
    ok.dataset.autofocus = '';
    actions.append(cancel, ok);
    body.append(actions);
    const modal = host.open({
      title,
      body,
      className: 'modal-small',
      onClose: () => {
        if (!answered) resolve(false);
      },
    });
  });
}
