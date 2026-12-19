import type { StampId } from '../core/index.ts';
import { button, el } from './dom.ts';
import { itemArt } from './workshopArt.ts';
import { pegMark } from './pegMark.ts';

export interface PegInspectModel {
  /** The part or hazard id, for the symbol its peg wears. */
  readonly icon?: string;
  readonly name: string;
  readonly colour: string;
  readonly tag: string;
  readonly summary: string;
  readonly stamp?: StampId;
  readonly stampName?: string;
  readonly stampSummary?: string;
  readonly pinned: boolean;
}

export interface PegInspector {
  readonly element: HTMLElement;
  show(model: PegInspectModel | null): void;
}

/**
 * Smoked-glass floating horological inspector pill over the bottom rim of the board.
 * Non-interactive on desktop hover (never blocks tap-to-drop); interactive with a close
 * button when pinned by tapping a peg in the Workshop.
 */
export function mountPegInspector(onClose: () => void): PegInspector {
  const root = el('aside', 'peg-inspector');
  root.setAttribute('aria-live', 'polite');
  root.hidden = true;

  const dot = el('span', 'peg-insp-dot');
  dot.setAttribute('aria-hidden', 'true');
  const title = el('strong', 'peg-insp-name');
  const tag = el('span', 'peg-insp-tag');
  const seal = el('span', 'detail-edition');
  const closeBtn = button('×', 'peg-insp-close', onClose);
  closeBtn.setAttribute('aria-label', 'Close peg details');

  const head = el('div', 'peg-insp-head');
  head.append(dot, title, tag, seal, closeBtn);

  const summary = el('p', 'peg-insp-summary item-description');
  const sealLine = el('p', 'peg-insp-seal item-description');
  root.append(head, summary, sealLine);

  return {
    element: root,
    show(model) {
      if (!model) {
        root.hidden = true;
        root.classList.remove('is-pinned');
        return;
      }
      root.hidden = false;
      root.classList.toggle('is-pinned', model.pinned);
      root.dataset.part = model.icon ?? '';
      dot.style.background = model.colour;
      dot.style.boxShadow = `0 0 8px ${model.colour}`;
      // The peg's own symbol sits on its colour dot.
      dot.replaceChildren(...(model.icon ? [pegMark(model.icon)].filter((n) => n !== null) : []));
      dot.classList.toggle('has-mark', dot.childElementCount > 0);
      title.textContent = model.name;
      tag.textContent = model.tag;
      tag.hidden = !model.tag;
      if (model.stamp && model.stampName) {
        seal.hidden = false;
        seal.className = `detail-edition edition-${model.stamp}`;
        const mark = itemArt(model.stamp);
        mark.setAttribute('class', 'edition-mark');
        seal.replaceChildren(mark, model.stampName);
      } else {
        seal.hidden = true;
      }
      closeBtn.hidden = !model.pinned;
      summary.textContent = model.summary;
      if (model.stampName && model.stampSummary) {
        sealLine.hidden = false;
        sealLine.textContent = `${model.stampName} motif: ${model.stampSummary}`;
      } else {
        sealLine.hidden = true;
      }
    },
  };
}
