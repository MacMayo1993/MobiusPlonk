/**
 * The screen in index.html that stands in until the board is drawn. It is in the page itself, so it
 * shows before any script has loaded.
 */
const FADE = 400;
/** A tab opened in the background paints nothing, so the wait for a paint gives up after this. */
const PAINT_WAIT = 500;

/**
 * Runs `start` once the loading screen has reached the glass. Asking for a frame is not enough: with
 * every script cached, building the board can take the graphics process before that frame is shown.
 * The browser's own paint report comes after it has been.
 */
export function afterBootPaint(start: () => void): void {
  let started = false;
  const go = (): void => {
    if (started) return;
    started = true;
    observer.disconnect();
    window.clearTimeout(limit);
    start();
  };
  const limit = window.setTimeout(go, PAINT_WAIT);
  const observer = new PerformanceObserver((list) => {
    // Out of the observer's callback, so an error in `start` is reported as the page's own.
    if (list.getEntriesByName('first-contentful-paint').length > 0) window.setTimeout(go);
  });
  observer.observe({ type: 'paint', buffered: true });
}

export function liftBootScreen(): void {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.classList.add('is-lifting');
  window.setTimeout(() => boot.remove(), FADE);
}

/** The board could not be built, most often because the browser has no WebGL to draw it with. */
export function failBootScreen(): void {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.querySelector('.boot-coin')?.remove();
  const words = boot.querySelector('p');
  if (words)
    words.textContent =
      'The board could not start. Close other tabs and reload, or try another browser.';
}
