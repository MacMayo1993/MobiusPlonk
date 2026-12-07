import { button, el } from './dom.ts';

/** Each leaf owns its ink, so turning back restores both the sketch and the note. */
export function bookMargin(): HTMLDetailsElement {
  const margin = el('details', 'book-margin');
  const toggle = el('summary', '', 'Margin notes');
  const paper = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  paper.setAttribute('viewBox', '0 0 320 80');
  paper.setAttribute('aria-label', 'Sketch here with a finger, mouse or pen');
  paper.setAttribute('role', 'img');
  const note = el('textarea');
  note.rows = 2;
  note.setAttribute('aria-label', 'Written margin note');
  note.placeholder = 'Type a note…';
  const undo = button('Undo stroke', '', () => {
    paper.lastElementChild?.remove();
    undo.disabled = !paper.childElementCount;
  });
  undo.disabled = true;
  let drawing: { pointer: number; path: SVGPathElement } | null = null;
  function position(event: PointerEvent) {
    const matrix = paper.getScreenCTM();
    if (!matrix) return null;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return p.x.toFixed(1) + ' ' + p.y.toFixed(1);
  }
  paper.onpointerdown = (event) => {
    if (drawing || event.button !== 0) return;
    const point = position(event);
    if (!point) return;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M' + point + 'l0 .2');
    paper.append(path);
    drawing = { pointer: event.pointerId, path };
    paper.setPointerCapture(event.pointerId);
    undo.disabled = false;
  };
  paper.onpointermove = (event) => {
    if (drawing?.pointer !== event.pointerId) return;
    const point = position(event);
    if (point) drawing.path.setAttribute('d', drawing.path.getAttribute('d') + 'L' + point);
  };
  paper.onlostpointercapture = () => {
    drawing = null;
  };
  // Space in a note belongs to the writer, including during the practice drop.
  note.onkeydown = (event) => {
    if (event.key === ' ') event.stopPropagation();
  };
  margin.append(toggle, paper, undo, note);
  return margin;
}
