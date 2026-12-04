export type FlashOrigin = 'left' | 'right' | 'centre';

/** Read on every flash, so a settings change applies at once. */
export interface FlashPrefs {
  readonly flashes: boolean;
  readonly reducedMotion: boolean;
}

export interface ScreenFlash {
  /** A brief tint over the whole screen, strongest at `from` (multiplied, like ink). */
  flash(colour: number, from: FlashOrigin, strength: number): void;
}

const GRADIENT: Record<FlashOrigin, string> = {
  left: 'radial-gradient(ellipse 70% 90% at 0% 50%, var(--flash) 0%, transparent 70%)',
  right: 'radial-gradient(ellipse 70% 90% at 100% 50%, var(--flash) 0%, transparent 70%)',
  centre: 'radial-gradient(circle at 50% 50%, var(--flash) 0%, transparent 65%)',
};

export function mountScreenFlash(parent: HTMLElement, prefs: FlashPrefs): ScreenFlash {
  const layer = document.createElement('div');
  layer.className = 'screen-flash';
  layer.setAttribute('aria-hidden', 'true');
  parent.append(layer);
  let running: Animation | null = null;
  return {
    flash(colour, from, strength) {
      layer.style.setProperty('--flash', `#${colour.toString(16).padStart(6, '0')}`);
      layer.style.backgroundImage = GRADIENT[from];
      running?.cancel();
      if (!prefs.flashes) return;
      const peak = Math.min(0.6, strength * (prefs.reducedMotion ? 0.4 : 0.8));
      running = layer.animate([{ opacity: peak }, { opacity: 0 }], {
        duration: 520,
        easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)',
      });
    },
  };
}
