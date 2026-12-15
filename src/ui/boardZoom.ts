import { button, el } from './dom.ts';

/** Wheel and drag coordinates are fractions of the board slot, so resizing keeps the same view. */
export function mountBoardZoom(
  board: HTMLElement,
  saved: number,
  project: (scale: number, panX: number, panY: number) => void,
  remember: (scale: number) => void,
) {
  const levels = [1, 1.25, 1.5, 1.75, 2];
  let index = Math.max(0, levels.indexOf(saved));
  let personalIndex = index;
  let setup = false;
  let visible = false;
  let x = 0;
  let y = 0;
  const controls = el('div', 'board-zoom');
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Board controls');
  controls.title = 'Scroll to zoom. Drag to pan when zoomed in.';
  const less = button('−', '', () => zoom(index - 1));
  const fit = button('100%', '', () => zoom(setup && index === 0 ? 1 : 0));
  const more = button('+', '', () => zoom(index + 1));
  less.title = 'Zoom out';
  more.title = 'Zoom in';
  less.setAttribute('aria-label', less.title);
  more.setAttribute('aria-label', more.title);
  controls.append(less, fit, more);
  controls.hidden = true;
  board.append(controls);
  for (const type of ['click', 'pointermove']) {
    controls.addEventListener(type, (event) => event.stopPropagation());
  }

  function draw(): void {
    const scale = levels[index]!;
    const limit = (scale - 1) / 2;
    x = Math.min(limit, Math.max(-limit, x));
    y = Math.min(limit, Math.max(-limit, y));
    project(visible ? scale : 1, visible ? x : 0, visible ? y : 0);
    board.classList.toggle('is-zoomed', visible && scale > 1);
    less.disabled = index === 0;
    more.disabled = index === levels.length - 1;
    fit.textContent = Math.round(scale * 100) + '%';
    if (setup) fit.textContent = index === 0 ? 'Close-up' : 'Full board';
    fit.title = setup && index === 0 ? 'Zoom in on pegs' : 'Fit whole board';
    fit.setAttribute(
      'aria-label',
      setup ? fit.title : 'Board zoom ' + fit.textContent + '. Fit whole board',
    );
  }

  function zoom(next: number, anchorX = 0, anchorY = 0): void {
    if (!visible || next === index || next < 0 || next >= levels.length) return;
    const ratio = levels[next]! / levels[index]!;
    x = anchorX + (x - anchorX) * ratio;
    y = anchorY + (y - anchorY) * ratio;
    index = next;
    draw();
    if (!setup) {
      personalIndex = index;
      remember(levels[index]!);
    }
  }

  let scroll = 0;
  let lastScroll = -Infinity;
  board.addEventListener(
    'wheel',
    (e) => {
      if (!visible || e.ctrlKey || e.metaKey || !e.deltaY) return;
      e.preventDefault();
      if (e.timeStamp - lastScroll > 180 || Math.sign(scroll) !== Math.sign(e.deltaY)) scroll = 0;
      lastScroll = e.timeStamp;
      const box = board.getBoundingClientRect();
      scroll += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? box.height : 1);
      if (Math.abs(scroll) < 48) return;
      zoom(
        index - Math.sign(scroll),
        (e.clientX - box.left) / box.width - 0.5,
        (e.clientY - box.top) / box.height - 0.5,
      );
      scroll = 0;
    },
    { passive: false },
  );

  let drag: {
    id: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
  } | null = null;
  let swallowClick = false;
  board.addEventListener('pointerdown', (e) => {
    swallowClick = false;
    if (
      !visible ||
      index === 0 ||
      !e.isPrimary ||
      e.button !== 0 ||
      (e.target instanceof Element && e.target.closest('button, .peg-inspector'))
    )
      return;
    drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x, y, moved: false };
  });
  board.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.moved && dx * dx + dy * dy < 36) return;
      if (!drag.moved) {
        board.setPointerCapture(e.pointerId);
        board.classList.add('is-panning');
        drag.moved = true;
      }
      e.stopImmediatePropagation();
      x = drag.x + dx / Math.max(1, board.clientWidth);
      y = drag.y + dy / Math.max(1, board.clientHeight);
      draw();
    },
    true,
  );
  const endDrag = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    swallowClick = drag.moved;
    drag = null;
    board.classList.remove('is-panning');
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    board.addEventListener(type, endDrag);
  board.addEventListener('pointerleave', (e) => {
    if (!drag?.moved) endDrag(e);
  });
  board.addEventListener(
    'click',
    (e) => {
      if (!swallowClick || !e.detail) return;
      swallowClick = false;
      e.stopImmediatePropagation();
    },
    true,
  );
  return {
    controls,
    restore: draw,
    show(on: boolean, design = false) {
      if (visible === on && setup === design) return;
      if (setup !== design) index = design ? 1 : personalIndex;
      setup = design;
      visible = on;
      controls.hidden = !on;
      x = y = 0;
      draw();
    },
  };
}
