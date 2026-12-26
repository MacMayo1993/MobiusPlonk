import { RESOLUTION } from '../core/index.ts';
import type { Prefs } from '../render/prefs.ts';
import type { Landing } from '../render/impacts.ts';
import { compactScore, el } from './dom.ts';
import { GOLD_INKS, ripple, shower } from './sparkle.ts';

interface Transfer {
  node: HTMLElement;
  landing: Landing;
  age: number;
  debit: boolean;
  x: number;
  y: number;
  arc: number;
  progress: number;
  half: number;
  started: boolean;
  engraved: boolean;
}

/** The wake grows from 14 to 68 CSS pixels over a flight (tactile.css sizes it at 68). */
const WAKE_MIN = 14;
const WAKE_GROWTH = 54;
const WAKE_MAX = WAKE_MIN + WAKE_GROWTH;

/** An illustration of settled personal points. The live counter alone owns its number. */
export function scoreFlight(
  target: HTMLElement,
  prefs: Prefs,
  origin: (landing: Landing) => { x: number; y: number },
) {
  const moving = new Set<Transfer>();
  let destination = target;
  let received: Animation | undefined;
  function clear() {
    for (const { node } of moving) node.remove();
    moving.clear();
    received?.cancel();
    received = undefined;
    destination = target;
  }
  function stamp(debit: boolean, x: number, y: number, width: number) {
    if (!prefs.flashes) return;
    received?.cancel();
    const ink = debit ? '#ec674d' : '#ffd35b';
    received = destination.animate(
      [
        { filter: 'brightness(1.06)', outline: '0px solid ' + ink },
        { filter: 'brightness(1.28)', outline: '2px solid ' + ink, offset: 0.26 },
        { filter: 'brightness(1)', outline: '4px solid transparent' },
      ],
      { duration: 245, easing: 'ease-out' },
    );
    if (typeof window === 'undefined') return;
    ripple(x, y, ink, Math.min(70, width * 0.7), 0.35);
    shower({
      x,
      y,
      count: 10,
      colours: debit ? ['#ec674d', '#ffb09c'] : GOLD_INKS,
      speed: 240,
      wide: width * 0.25,
      life: 0.45,
    });
  }
  return {
    clear,
    // Fast playback can move the board into the recap while points are still flying.
    redirect(next: HTMLElement) {
      destination = next;
    },
    send(landing: Landing, negative: boolean, engraved = false) {
      if (
        !prefs.popups ||
        prefs.reducedMotion ||
        !landing.points ||
        moving.size >= RESOLUTION.maxLiveDiscs
      )
        return;
      const amount = negative ? -landing.points : landing.points;
      const node = el('span', 'personal-flight', compactScore(amount));
      node.classList.toggle('debit', amount < 0);
      node.classList.toggle('engraved', engraved);
      node.setAttribute('aria-hidden', 'true');
      node.style.opacity = '0';
      // Let the receiving chamber light up before releasing the number.
      const ahead = Array.from(moving).filter((t) => t.age <= 0).length;
      moving.add({
        node,
        landing,
        engraved,
        age: -(engraved ? 0.32 : 0.11) - 0.058 * ahead,
        debit: amount < 0,
        x: 0,
        y: 0,
        arc: 0,
        progress: 0,
        half: 0,
        started: false,
      });
      document.body.append(node);
    },
    update(dt: number) {
      if (!moving.size) return;
      if (!prefs.popups || prefs.reducedMotion) return clear();
      // Every layout read comes before the first style write. A read that follows a
      // write in the same frame makes the browser lay the page out on the spot.
      const viewport = document.documentElement.clientWidth;
      const rect = destination.getBoundingClientRect();
      if (!rect.width || !rect.height) return clear();
      const tx = rect.left + rect.width / 2,
        ty = rect.top + rect.height / 2;
      for (const flight of moving) {
        flight.age += dt;
        if (flight.age <= 0 || flight.started) continue;
        const start = origin(flight.landing);
        flight.started = true;
        flight.half = flight.node.offsetWidth / 2;
        flight.x = start.x;
        flight.y = start.y;
        flight.arc =
          Math.min(58, Math.max(20, Math.abs(ty - start.y) * 0.14)) * (tx > start.x ? 1 : -1);
      }
      let receipt: boolean | undefined;
      for (const flight of moving) {
        if (!flight.started) continue;
        const { node } = flight;
        const f = Math.min(1, flight.age / (flight.engraved ? 0.58 : 0.45));
        if (f >= 1) {
          node.remove();
          moving.delete(flight);
          receipt = flight.debit;
          continue;
        }
        // Re-aim just the remaining distance each frame. This also follows HUD
        // width changes, rotated screens and a switch to the summary counter.
        const progress = f * f * (2 - f);
        const step = (progress - flight.progress) / (1 - flight.progress);
        const bow = flight.arc * Math.sin(Math.PI * progress);
        const x = flight.x + (tx - flight.x) * step,
          y = flight.y + (ty - flight.y) * step;
        const turn = Math.atan2(ty - y, tx - x - bow);
        flight.x = x;
        flight.y = y;
        flight.progress = progress;
        const size = 0.86 + 0.17 * Math.sin(Math.PI * f) - 0.52 * f ** 6;
        const margin = flight.half * size + 4;
        const safeX = Math.max(margin, Math.min(viewport - margin, x + bow));
        node.style.opacity = String(Math.min(1, 8 * f, 10 * (1 - f)));
        node.style.transform =
          'translate3d(' + safeX + 'px,' + y + 'px,0) translate(-50%,-50%) scale(' + size + ')';
        node.style.setProperty('--heading', turn + 'rad');
        // The wake is a fixed-width layer scaled along its length (tactile.css): a
        // transform the compositor applies, never a new width to lay out and repaint.
        node.style.setProperty(
          '--wake',
          ((WAKE_MIN + WAKE_GROWTH * progress) / WAKE_MAX).toFixed(3),
        );
      }
      // Multiple chips arriving on a single frame share one impression and one layout read.
      if (receipt !== undefined) stamp(receipt, tx, ty, rect.width);
    },
  };
}
