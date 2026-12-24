import { readText, writeText } from '../platform/storage.ts';
import { button } from './dom.ts';

type MotionApi = { requestPermission?: () => Promise<'granted' | 'denied'> };

const KEY = 'card-tilt/v1';
/** Access was given, or readings are arriving unasked. */
let live = false;
let refused = false;

const api = (): MotionApi | undefined =>
  (window as { DeviceOrientationEvent?: MotionApi }).DeviceOrientationEvent;

export const motionArrived = (): void => {
  live = true;
};

/** iPhones share tilt only after a tap allows it. Other phones just send it. */
export const mustAskForMotion = (): boolean => !live && !refused && !!api()?.requestPermission;

/** Call from a tap. Remembers a yes, so later visits can renew it without the button. */
export async function askForMotion(): Promise<boolean> {
  const { requestPermission } = api() ?? {};
  if (!requestPermission) return false;
  try {
    live = (await requestPermission.call(api())) === 'granted';
  } catch {
    // Not called from a tap, or blocked by the browser. The button can still ask.
    return false;
  }
  refused = !live;
  writeText(KEY, live ? 'on' : '');
  return live;
}

/**
 * Offer tilt under a held card where the phone has to be asked. A player who said yes before is
 * renewed from the tap that opened the card. Returns a way to withdraw the offer.
 */
export function offerCardTilt(host: HTMLElement, onReady: () => void): () => void {
  if (!mustAskForMotion()) return () => {};
  const offer = button('Tilt phone to move the card', 'card-tilt', () => {
    void askForMotion().then((granted) => {
      if (granted) {
        offer.remove();
        onReady();
      } else {
        offer.disabled = true;
        offer.textContent = 'Tilt is blocked. Drag the card instead.';
      }
    });
  });
  const place = () => {
    if (!host.isConnected || !mustAskForMotion()) return;
    // Under the whole picture, never squeezed in beside it.
    const row =
      host.closest('.savant-identity, .held-card') ??
      host.closest('.vitrine-inspect')?.querySelector('.vitrine-inspect-copy') ??
      host;
    row.after(offer);
  };
  if (readText(KEY) !== 'on') requestAnimationFrame(place);
  else
    void askForMotion().then((granted) => {
      if (granted) onReady();
      else place();
    });
  return () => offer.remove();
}
