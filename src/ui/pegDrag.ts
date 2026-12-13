import type { PegEdit } from '../core/index.ts';
import { pegMark } from './pegMark.ts';

interface DragHandlers {
  source(event: PointerEvent): PegEdit | null;
  begin(edit: PegEdit): boolean;
  preview(event: PointerEvent): { id: number; x: number; y: number } | null;
  finish(edit: PegEdit, to: number | null): void;
}

/** Register before the zoom gesture. A quick swipe still pans a zoomed cabinet.
 * A held peg owns the pointer until release, including outside the board. */
export function mountPegDrag(board: HTMLElement, handlers: DragHandlers) {
  let press: { start: PointerEvent; edit: PegEdit; timer: number; active: boolean } | null = null;
  let suppressClick = false;
  let ghost: HTMLElement | null = null;

  function lift() {
    if (!press || press.active) return;
    if (!handlers.begin(press.edit)) {
      suppressClick = true;
      press = null;
      return;
    }
    press.active = true;
    const { start, edit } = press;
    board.setPointerCapture(start.pointerId);
    board.classList.add('moving-peg');
    ghost = pegMark(edit.part, 'peg-in-hand');
    if (ghost) document.body.append(ghost);
    move(start);
  }
  function move(e: PointerEvent) {
    const to = handlers.preview(e);
    if (ghost) {
      // Use the projected socket centre for both the ghost and the committed target.
      const x = to?.x ?? e.clientX,
        y = to?.y ?? e.clientY;
      ghost.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';
      ghost.classList.toggle('valid', to !== null);
    }
  }
  function end(e?: PointerEvent) {
    if (!press || (e && e.pointerId !== press.start.pointerId)) return;
    const { active, timer, edit, start } = press;
    window.clearTimeout(timer);
    press = null;
    if (!active) return;
    suppressClick = true;
    const to = e?.type === 'pointerup' ? (handlers.preview(e)?.id ?? null) : null;
    board.classList.remove('moving-peg');
    if (board.hasPointerCapture(start.pointerId)) board.releasePointerCapture(start.pointerId);
    ghost?.remove();
    ghost = null;
    handlers.finish(edit, to);
  }
  board.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      end();
      suppressClick = false;
      if (e.target !== board) return;
      const edit = handlers.source(e);
      if (!edit) return;
      press = { start: e, edit, active: false, timer: window.setTimeout(lift, 230) };
    },
    true,
  );
  board.addEventListener(
    'pointermove',
    (e) => {
      if (!press || e.pointerId !== press.start.pointerId) return;
      if (!press.active) {
        const dx = e.clientX - press.start.clientX,
          dy = e.clientY - press.start.clientY;
        if (dx * dx + dy * dy < 36) return;
        if (e.pointerType !== 'mouse' && board.classList.contains('is-zoomed')) return end();
        window.clearTimeout(press.timer);
        lift();
      }
      if (press?.active) {
        e.stopImmediatePropagation();
        move(e);
      }
    },
    true,
  );
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    board.addEventListener(event, end, true);
  board.addEventListener('pointerleave', (e) => {
    if (!press?.active) end(e);
  });
  board.addEventListener(
    'click',
    (e) => {
      if (!suppressClick || !e.detail) return;
      suppressClick = false;
      e.stopImmediatePropagation();
    },
    true,
  );
  board.addEventListener('contextmenu', (e) => {
    if (press) e.preventDefault();
  });
  window.addEventListener('blur', () => end());
  window.addEventListener(
    'keydown',
    (e) => {
      if (!press) return;
      if (e.key === 'Escape') e.preventDefault();
      end();
    },
    true,
  );
  return { cancel: () => end() };
}
