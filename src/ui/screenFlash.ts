export type FlashOrigin = 'left' | 'right' | 'centre';

export interface ScreenFlash {
  /** A brief wash of colour over the whole screen, brightest at `from`. */
  flash(colour: number, from: FlashOrigin, strength: number): void;
}

const GRADIENT: Record<FlashOrigin, string> = {
  left: 'radial-gradient(ellipse 70% 90% at 0% 50%, var(--flash) 0%, transparent 70%)',
  right: 'radial-gradient(ellipse 70% 90% at 100% 50%, var(--flash) 0%, transparent 70%)',
  centre: 'radial-gradient(circle at 50% 50%, var(--flash) 0%, transparent 65%)',
};

export function mountScreenFlash(parent: HTMLElement, reducedMotion: boolean): ScreenFlash {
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
      const peak = Math.min(1, strength * (reducedMotion ? 0.5 : 1));
      running = layer.animate([{ opacity: peak }, { opacity: 0 }], {
        duration: 520,
        easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)',
      });
    },
  };
}
