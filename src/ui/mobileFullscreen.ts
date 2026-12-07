import { button, el } from './dom.ts';

const touchScreen = (): boolean => window.matchMedia('(pointer: coarse)').matches;
const appWindow = (): boolean =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true ||
  window.matchMedia('(display-mode: standalone)').matches ||
  (!document.fullscreenElement && window.matchMedia('(display-mode: fullscreen)').matches);

const homeScreenHint = (): string =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    ? 'In Safari, tap Share → Add to Home Screen. Enable Open as Web App if shown, then launch PLÖNK from its icon.'
    : 'Open PLÖNK in your phone’s browser and choose Install app or Add to Home screen from its menu.';

/** Request on the Play gesture, before the title animation yields user activation. */
export function fullscreenOnPlay(): void {
  if (touchScreen() && !appWindow() && !document.fullscreenElement && document.fullscreenEnabled)
    void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}

export function mobileFullscreenSetting(): HTMLElement[] {
  if (!touchScreen() || appWindow()) return [];
  const note = el('p', 'setting-note');
  if (!document.fullscreenEnabled) {
    note.textContent = homeScreenHint();
    return [note];
  }
  note.setAttribute('role', 'status');
  note.hidden = true;
  const control = button('', 'btn', async () => {
    note.hidden = true;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      note.textContent = homeScreenHint();
      note.hidden = false;
    }
  });
  control.append(
    el('span', 'fullscreen-enter', 'Enter fullscreen'),
    el('span', 'fullscreen-exit', 'Exit fullscreen'),
  );
  return [control, note];
}
