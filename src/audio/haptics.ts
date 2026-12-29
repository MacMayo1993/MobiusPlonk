import { impactAccent, rhythms } from './accents.ts';
import { materialOf, vibrations } from './materials.ts';
import type { Cabinet, LedgerEvent, MeterZoneKind } from '../core/index.ts';

export interface Haptics {
  event(event: LedgerEvent): void;
  launch(zone: MeterZoneKind | null): void;
  /** The live score reached the round goal. */
  goal(): void;
  action(kind: 'detent' | 'lock' | 'forge' | 'latch', still: boolean): void;
  /** The shop's deck riffled, or a card reached its place. */
  cards(moment: 'shuffle' | 'land'): void;
  stop(): void;
}

// Browsers replace an in-flight vibration with the next request. A landing can interrupt a
// peg tap, but a crowd of contacts must leave the landing's second pulse and a quiet gap.
const PRIORITY = { peg: 0, feature: 1, accent: 2, seam: 3, landing: 4 } as const;
const QUIET_MS = 55;

export function createHaptics(
  cabinet: Cabinet,
  prefs: { readonly haptics: boolean; readonly reducedMotion?: boolean },
): Haptics {
  let busyUntil = -Infinity;
  let priority = -1;

  function pulse(pattern: number | number[], nextPriority: number): void {
    if (!prefs.haptics || document.hidden || typeof navigator.vibrate !== 'function') return;
    const now = performance.now();
    if (now < busyUntil && nextPriority <= priority) return;
    try {
      if (!navigator.vibrate(pattern)) return;
      const duration = typeof pattern === 'number' ? pattern : pattern.reduce((a, b) => a + b, 0);
      busyUntil = now + duration + QUIET_MS;
      priority = nextPriority;
    } catch {
      // Embedded pages can expose the API but deny access to the motor.
    }
  }

  return {
    event(event) {
      const accent = impactAccent(event);
      if (accent) {
        pulse(prefs.reducedMotion ? accent.pattern[0]! : accent.pattern, PRIORITY.accent);
        return;
      }
      const material = materialOf(event);
      if (
        material &&
        !(event.kind === 'contact' && event.stamp === 'renaissance' && event.cash > 0)
      ) {
        pulse(vibrations[material], PRIORITY.feature);
        return;
      }
      switch (event.kind) {
        case 'contact':
          if (event.passed) break;
          if (event.hazard) {
            if (!event.guarded) pulse(9, PRIORITY.peg);
          } else if (event.stamp === 'renaissance' && event.cash > 0)
            pulse([9, 20, 9], PRIORITY.feature);
          else if (event.echoed || event.stamp === 'fractal') pulse([14, 26, 10], PRIORITY.feature);
          else if (event.part && event.part !== 'blackHole')
            // A special peg: a firm knock and a ringing after-buzz, above plain pegs.
            pulse([24, 30, 12, 20, 8], PRIORITY.feature);
          else pulse(event.part ? 20 : 9, PRIORITY.peg);
          break;
        case 'fling':
        case 'wrap':
        case 'split':
        case 'stitchRelease':
          pulse([10, 18, 22], PRIORITY.feature);
          break;
        case 'eject':
          pulse([14, 18, 25, 20, 55], PRIORITY.seam);
          break;
        case 'shatter':
          pulse([21, 18, 10, 16, 7], PRIORITY.seam);
          break;
        case 'cross':
          pulse(rhythms.cross.pattern, PRIORITY.seam);
          break;
        case 'bin': {
          const bins = event.row === 'top' ? cabinet.topBins?.bins : cabinet.bins;
          const effect = bins?.[event.bin]?.effect.kind;
          if (event.jackpotCollected) pulse(rhythms.jackpot.pattern, PRIORITY.landing);
          else if (effect === 'mult') pulse(rhythms.mult.pattern, PRIORITY.landing);
          else if (effect === 'cash') pulse(rhythms.cash.pattern, PRIORITY.landing);
          else pulse(32, PRIORITY.landing);
          break;
        }
      }
    },
    launch(zone) {
      // Always acknowledge a new accepted drop, even immediately after the previous catch.
      busyUntil = -Infinity;
      if (zone === 'crit') pulse(rhythms.crit.pattern, PRIORITY.seam);
      else if (zone === 'red' || zone === 'void') pulse(rhythms.nega.pattern, PRIORITY.seam);
      else pulse(14, PRIORITY.feature);
    },
    goal() {
      pulse(prefs.reducedMotion ? 30 : [18, 40, 18, 40, 46], PRIORITY.landing + 1);
    },
    action(kind, still) {
      if (kind === 'detent') return pulse(6, PRIORITY.peg);
      const pattern =
        kind === 'latch' ? [32, 35, 16] : kind === 'forge' ? [9, 111, 34, 32, 9] : [6, 184, 18];
      pulse(still && kind !== 'latch' ? pattern.slice(2) : pattern, PRIORITY.landing + 1);
    },
    cards(moment) {
      pulse(
        moment === 'land' || prefs.reducedMotion ? 14 : [5, 40, 5, 40, 5, 60, 12],
        PRIORITY.peg,
      );
    },
    stop() {
      if (performance.now() < busyUntil) {
        try {
          navigator.vibrate?.(0);
        } catch {
          // The browser may have revoked access when the page lost focus.
        }
      }
      busyUntil = -Infinity;
      priority = -1;
    },
  };
}
