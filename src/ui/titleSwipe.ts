/** Travel before a press counts as a swipe rather than a tap. */
const SLOP = 10;

export interface TitleSwipeHandlers {
  /** The title is showing and may turn. */
  ready(): boolean;
  /** Horizontal travel as a share of the screen's width. */
  onDrag(share: number): void;
  /** Speed in screen widths per second. */
  onRelease(speed: number): void;
}

/** A sideways swipe anywhere on the title, including across its own buttons. */
export function mountTitleSwipe(handlers: TitleSwipeHandlers): void {
  let start: PointerEvent | null = null;
  let swiping = false;
  /** The press that swiped must not also click what it began on. */
  let swallow = false;
  let lastX = 0;
  let lastAt = 0;
  let speed = 0;
  document.addEventListener('pointerdown', (event) => {
    swallow = false;
    if (!event.isPrimary || event.button !== 0 || !handlers.ready()) return;
    start = event;
    swiping = false;
    lastX = event.clientX;
    lastAt = event.timeStamp;
    speed = 0;
  });
  document.addEventListener('pointermove', (event) => {
    if (!start || event.pointerId !== start.pointerId) return;
    const dx = event.clientX - start.clientX;
    if (!swiping) {
      if (Math.abs(dx) < SLOP) return;
      if (Math.abs(event.clientY - start.clientY) > Math.abs(dx)) {
        start = null;
        return;
      }
      swiping = true;
    }
    const seconds = Math.max(0.001, (event.timeStamp - lastAt) / 1000);
    const now = (event.clientX - lastX) / window.innerWidth / seconds;
    speed += (now - speed) * 0.6;
    lastX = event.clientX;
    lastAt = event.timeStamp;
    handlers.onDrag((dx - Math.sign(dx) * SLOP) / window.innerWidth);
  });
  const end = (event: PointerEvent) => {
    if (!start || event.pointerId !== start.pointerId) return;
    start = null;
    if (!swiping) return;
    swiping = false;
    swallow = event.type === 'pointerup';
    // A finger that stopped before lifting is not a flick.
    const held = event.timeStamp - lastAt > 90;
    handlers.onRelease(event.type === 'pointercancel' || held ? 0 : speed);
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener(
    'click',
    (event) => {
      if (!swallow || !event.detail) return;
      swallow = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
}
