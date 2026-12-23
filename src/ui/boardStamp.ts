import { el } from './dom.ts';

/** Big words struck across the cabinet: a boss's name, a cleared level or a peg combination. */
export function mountBoardStamp(parent: HTMLElement) {
  const root = el('div', 'board-stamp');
  const title = el('strong');
  const note = el('span');
  root.append(title, note);
  root.setAttribute('role', 'status');
  root.hidden = true;
  parent.append(root);
  return {
    show(kind: 'boss' | 'clear' | 'combo', name: string, detail = ''): void {
      root.dataset.kind = kind;
      title.textContent = name;
      note.textContent = detail;
      note.hidden = !detail;
      root.hidden = false;
    },
    hide(): void {
      root.hidden = true;
      title.textContent = note.textContent = '';
    },
  };
}
