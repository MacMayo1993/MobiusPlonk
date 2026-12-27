import {
  AIM,
  MAX_TILT,
  RESOLUTION,
  type Aim,
  type LedgerEvent,
  type MeterZone,
  type MeterZoneKind,
} from '../core/index.ts';
import { button, el } from './dom.ts';
import { GOLD_INKS, PLONK_INKS, ripple, shower } from './sparkle.ts';

/** Pixels kept between the drop meter and the sides of the screen. */
const SCREEN_GAP = 4;

export type DropAction = 'drop' | 'skip' | 'wait';

export interface AimModel {
  readonly chute: number;
  readonly chutes: number;
  readonly action: DropAction;
  /** The Twin Hopper's last drop launches two discs. */
  readonly twin: boolean;
  readonly launchCount?: number;
  readonly critExtra?: number;
  readonly ghostAt?: number;
  readonly redLaunch?: boolean;
  /** Chutes can be changed (default: only when a drop can start). */
  readonly chutesEnabled?: boolean;
  /**
   * A Contract aims with the drop meter instead of chutes: this drop's zones. Null hides the
   * meter and shows the chutes (the Mint).
   */
  readonly meter?: readonly MeterZone[] | null;
}

export interface AimHandlers {
  onSelectChute(index: number): void;
  onDropAction(): void;
}

export interface AimBar {
  readonly element: HTMLElement;
  update(model: AimModel): void;
  recoil(stop: Aim): void;
  steer(force: number | null): void;
  setZone(zone: MeterZoneKind | null): void;
  /** Guide coordinates projected from the cabinet into viewport CSS pixels. */
  positionGuide(guide: AimGuide): void;
}

interface AimGuide {
  left: number;
  right: number;
  at: number;
  x: number;
  y: number;
  binX: number;
  binY: number;
  bottomLaunch?: boolean;
  /** Top and bottom of the gallery's shelf, which the line passes behind. */
  shelf?: readonly [top: number, bottom: number] | null;
}

/** Include extra hopper and Mitosis chips, but never later splits. */
export function critLabel(ledger: readonly LedgerEvent[]): string {
  let count = 0;
  for (const event of ledger) {
    if (event.tick > 0) break;
    if (event.kind === 'launch') count++;
  }
  return `Crit · ${count} PLONKS`;
}

/** Set an inline style only when its text changes. Reading inline styles never forces layout. */
function put(node: ElementCSSInlineStyle, prop: string, value: string): void {
  if (node.style.getPropertyValue(prop) !== value) node.style.setProperty(prop, value);
}

/** How far past the meter's end a rail may sit before the sweep is squeezed to fit instead. */
const SPILL = 12;
/** The chip's nearest approach to a clipped end, so its face stays on the screen. */
const CAP = 8;

/**
 * The meter runs at the board's own scale, so the chip is straight above the point it launches
 * from and the guide hangs plumb. The red ends sit over the side tunnels, which are partly off a
 * phone's screen: there the chip waits at the end of the track. Only a zoomed board, whose rails
 * are off the screen, squeezes the sweep to fit and slants the guide to the real lane.
 */
export function guideLayout(guide: AimGuide, origin: number, midY: number, width: number) {
  const { left, right, at, x, y, binX, binY } = guide;
  const tunnel = ((right - left) * AIM.nonOrientableWidth) / AIM.span;
  const plumb = left + tunnel > origin - SPILL && right - tunnel < origin + width + SPILL;
  const zoneWidth = plumb ? right - left : Math.min(right - left, width);
  const zoneLeft = plumb ? left - origin : Math.max(0, Math.min(left - origin, width - zoneWidth));
  const trimLeft = Math.max(0, -zoneLeft);
  const trimRight = Math.max(0, zoneLeft + zoneWidth - width);
  const markerX = plumb
    ? Math.min(trimRight ? width - CAP : Infinity, Math.max(trimLeft ? CAP : -Infinity, x - origin))
    : zoneLeft + (at / AIM.span) * zoneWidth;
  const startX = origin + markerX;
  const length = Math.max(0, binY - midY);
  // Panning a zoomed board can put the launch point behind the HUD. Join the
  // first visible section of that lane, avoiding a horizontal line across the bar.
  const lead = Math.min(length, Math.max(22, y - midY));
  const along = binY > y ? (midY + lead - y) / (binY - y) : 0;
  const joinX = x + along * (binX - x);
  return {
    zoneLeft,
    zoneWidth,
    trimLeft,
    trimRight,
    markerX,
    lead,
    length,
    offset: plumb ? 0 : joinX - startX,
    end: plumb ? 0 : binX - startX,
    // A clipped join is still part of the guide, but it isn't a launch point.
    topVisible: y - midY >= 22 && y < binY,
    bottomVisible: guide.bottomLaunch !== false && length > lead,
  };
}

/** The face stays upright while the inlaid edge rolls with the sweep. */
const chipArt = `<svg viewBox="0 0 64 64" aria-hidden="true">
  <defs>
    <linearGradient id="meter-brass" x2=".3" y2="1">
      <stop stop-color="#fff5cc"/><stop offset=".22" stop-color="#e9b85c"/>
      <stop offset=".52" stop-color="#975627"/><stop offset=".8" stop-color="#ffe197"/>
      <stop offset="1" stop-color="#a26a27"/>
    </linearGradient>
    <radialGradient id="meter-enamel" cx=".34" cy=".25" r=".8">
      <stop stop-color="white" stop-opacity=".6"/><stop offset=".39" stop-color="white" stop-opacity="0"/>
      <stop offset=".7" stop-color="#001737" stop-opacity=".25"/><stop offset="1" stop-color="#060817" stop-opacity=".75"/>
    </radialGradient>
  </defs>
  <circle cx="32" cy="32" r="31" fill="url(#meter-brass)" stroke="#27180e" stroke-width="2"/>
  <circle cx="32" cy="32" r="27" fill="currentColor" stroke="#3c2305" stroke-width="2"/>
  <circle class="meter-inlay" cx="32" cy="32" r="23" fill="none" stroke="#fff7da" stroke-width="6" stroke-dasharray="7 11" pathLength="144"/>
  <circle cx="32" cy="32" r="27" fill="url(#meter-enamel)"/>
  <circle cx="32" cy="32" r="17" fill="none" stroke="#fff6c7" stroke-width="1.6"/>
  <g fill="white">
    <circle class="meter-pip" cx="32" cy="32" r="6.5"/>
    <path class="meter-up" d="M21 32l11-12 11 12h-7v11h-8V32Z"/>
    <path class="meter-minus" d="M21 29h22v6H21Z"/>
    <path class="meter-star" d="M32 17Q34 30 47 32Q34 34 32 47Q30 34 17 32Q30 30 32 17" />
    <path d="M10 28Q14 8 36 9Q20 11 10 28" opacity=".75"/>
  </g>
</svg>`;

// A ribbon with three broken strands and a tiny four-point glint. Mirror on the way back.
const wakeArt = `<svg viewBox="0 0 84 22" aria-hidden="true" fill="currentColor">
  <path d="M1 11Q34 11 55 9T84 5V17Q68 12 45 12Z" opacity=".7"/>
  <path d="M12 5Q34 6 60 5T84 1V4Q62 8 12 5M29 18Q57 18 84 16V20Q58 17 29 18"/>
  <path fill="#fff9dc" d="M25 10l1.5 3.5L30 15l-3.5 1.5L25 20l-1.5-3.5L20 15l3.5-1.5ZM54 0l1 2 2 1-2 1-1 2-1-2-2-1 2-1ZM43 11l38-1v2Z"/>
</svg>`;

/**
 * Chute keys in the Mint, or a moving Drop / Skip button under the Contract HUD.
 * The button takes the colour of the zone under the marker.
 */
export function mountAimBar(
  handlers: AimHandlers,
  chutes: number,
  trim?: HTMLCanvasElement,
): AimBar {
  const element = el('div', 'aim-bar');
  const group = el('div', 'chutes');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Chute');
  const chuteButtons = Array.from({ length: chutes }, (_, i) => {
    const node = button(String(i + 1), 'chute', () => handlers.onSelectChute(i));
    node.setAttribute('aria-label', `Chute ${i + 1}`);
    group.append(node);
    return node;
  });

  // The drop meter (Contract): the entire sweeping bar IS the clickable Drop button, with the
  // Crit (+1) / Red (−) zones and the blue dropper chip reticle overlaid directly on top of it.
  let pressedAction: DropAction | null = null;
  const meter = button('', 'meter', (event) => {
    if (event.detail === 0) {
      handlers.onDropAction(); // Keyboard or assistive activation.
      return;
    }
    // The same button changes between Drop and Skip while a finger is still down.
    const action = pressedAction;
    pressedAction = null;
    if (action === null || (action === 'skip' && model?.action === 'skip')) handlers.onDropAction();
  });
  meter.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || meter.disabled) return;
    pressedAction = model?.action ?? null;
    if (pressedAction === 'drop') handlers.onDropAction();
  });
  const meterPrompt = el('span', 'meter-prompt');
  const meterLabel = el('span', 'meter-label', 'Drop');
  const meterKey = el('kbd', 'key-hint', 'Space');
  meterKey.setAttribute('aria-hidden', 'true');
  meterPrompt.append(meterLabel, meterKey);
  const groove = el('span', 'meter-groove');
  groove.setAttribute('aria-hidden', 'true');
  const light = el('span', 'meter-light');
  const wake = el('span', 'meter-wake');
  wake.innerHTML = wakeArt;
  const impact = el('span', 'meter-impact');
  impact.append(el('i', 'meter-shot is-left'), el('i', 'meter-shot is-right'));
  groove.append(light, wake, impact);
  const zones = el('span', 'meter-zones');
  zones.setAttribute('aria-hidden', 'true');
  const run = el('span', 'meter-run');
  run.setAttribute('aria-hidden', 'true');
  const marker = el('span', 'meter-marker');
  marker.innerHTML = chipArt;
  const inlay = marker.querySelector<SVGCircleElement>('.meter-inlay')!;
  if (trim) {
    trim.setAttribute('aria-hidden', 'true');
    marker.append(trim);
  }
  const lead = el('span', 'meter-beam meter-lead');
  const lane = el('span', 'meter-beam meter-lane');
  lead.append(el('i', 'meter-glint'));
  const top = el('i', 'meter-mouth is-top');
  const bottom = el('i', 'meter-mouth is-bottom');
  lane.append(top, bottom);
  run.append(lead, lane, marker);
  /** Hide the stretch of the line behind the gallery's shelf. `top` is the line's own start. */
  function passBehind(shelf: AimGuide['shelf'], top: number, height: number): void {
    const from = shelf ? Math.max(0, shelf[0] - top) : 0;
    const to = shelf ? Math.min(height, shelf[1] - top) : 0;
    const mask =
      to > from
        ? `linear-gradient(#000 ${from.toFixed(0)}px,#0000 0 ${to.toFixed(0)}px,#000 0)`
        : '';
    if (mask === maskNow) return;
    maskNow = mask;
    lead.style.maskImage = mask;
  }
  let maskNow = '';

  function beam(node: HTMLElement, x: number, y: number, dx: number, height: number) {
    put(node, 'height', height + 'px');
    // Horizontal shear keeps each end flush, including the join below the HUD.
    node.style.transform = `matrix(1,0,${height ? dx / height : 0},1,${x},${y})`;
  }

  // Remember the last painted span. The stop can be a board press captured a frame
  // earlier, so launch effects use the accepted stop, not the next animation frame.
  let trackWidth = 0;
  let markerX = 0;
  let layout: ReturnType<typeof guideLayout> | null = null;
  const stopX = (at: number): number =>
    layout
      ? Math.min(trackWidth, Math.max(0, layout.zoneLeft + (at / AIM.span) * layout.zoneWidth))
      : 0;
  let previousAt = 0;
  let returning = false;
  // An invisible pad inside the button: taps a little above or below the thin track still drop.
  const hit = el('span', 'meter-hit');
  hit.setAttribute('aria-hidden', 'true');
  const balance = el('span', 'meter-balance');
  balance.hidden = true;
  balance.setAttribute('aria-hidden', 'true');
  balance.append(el('i', 'balance-bead'));
  let lastForce: number | null = null;
  meter.append(hit, groove, zones, run, meterPrompt, balance);
  meter.hidden = true;
  let zonesKey = '';

  const drop = button('', 'drop', () => handlers.onDropAction());
  const dropLabel = el('span', 'drop-label', 'Drop');
  const key = el('kbd', 'key-hint', 'Space');
  key.setAttribute('aria-hidden', 'true');
  // Discs in the drop, as a badge on the key's corner (used by Mint's top chute rail).
  const count = el('span', 'drop-count');
  count.setAttribute('aria-hidden', 'true');
  drop.append(dropLabel, key, count);
  element.append(group, meter, drop);
  let usesMeter = false;
  let model: AimModel | null = null;
  let zone: MeterZoneKind | null = null;

  const label = (): void => {
    if (!model) return;
    const discs = Math.min(
      RESOLUTION.maxLiveDiscs,
      (model.launchCount ?? (model.twin ? 2 : 1)) +
        (usesMeter && zone === 'crit' ? (model.critExtra ?? 1) : 0),
    );
    const dropping = model.action === 'drop';
    const live = usesMeter && dropping ? zone : null;
    dropLabel.textContent = model.action === 'skip' ? 'Skip' : 'Drop';
    count.textContent = `×${discs}`;
    count.hidden = !dropping || discs < 2;
    // Only show the prompt during playback, when the track becomes Skip.
    meterPrompt.hidden = model.action !== 'skip';
    meterLabel.textContent = 'Skip';
    meterKey.hidden = model.action !== 'skip';

    if (live) {
      drop.dataset.zone = live;
      meter.dataset.zone = live;
    } else {
      delete drop.dataset.zone;
      delete meter.dataset.zone;
    }
    const what = dropping && discs > 1 ? `Drop ${discs} PLONKS` : dropLabel.textContent;
    const aria =
      live === 'void'
        ? `${what}: non-orientable zone, a nega-PLONK`
        : live === 'red'
          ? `${what}: red zone, a nega-PLONK`
          : live === 'crit'
            ? `${what}: crit, launch from both ends`
            : what;
    drop.setAttribute('aria-label', aria);
    meter.setAttribute('aria-label', aria);
  };

  return {
    element,
    update(next) {
      model = next;
      usesMeter = next.meter != null;
      element.classList.toggle('is-meter', usesMeter);
      group.hidden = usesMeter;
      drop.hidden = usesMeter;
      meter.hidden = !usesMeter;
      chuteButtons.forEach((node, i) => {
        node.setAttribute('aria-pressed', String(i === next.chute));
        node.disabled = !(next.chutesEnabled ?? next.action === 'drop');
      });
      if (next.action !== 'skip') delete meter.dataset.fired;
      meter.classList.toggle('is-still', next.action !== 'drop');
      meter.classList.toggle('is-skip', next.action === 'skip');
      meter.disabled = next.action === 'wait';
      meter.classList.toggle('red-launch', !!next.redLaunch);
      const nextKey = JSON.stringify([next.meter, next.ghostAt, next.critExtra]);
      if (next.meter && nextKey !== zonesKey) {
        zones.replaceChildren(
          ...next.meter.map((z) => {
            const node = el('span', `meter-zone is-${z.kind}`);
            if (z.kind === 'crit') {
              const star = el('i', 'meter-prize');
              node.append(el('i', 'meter-sheen'), star);
              if (z.to - z.from > AIM.critWidth) {
                const inner = el('i', 'gold-core');
                inner.style.width = (100 * AIM.critWidth) / (z.to - z.from) + '%';
                node.append(inner);
              }
              if ((next.critExtra ?? 1) > 1) {
                star.classList.add('has-extra');
                star.textContent = '+' + next.critExtra;
              }
            } else {
              node.append(el('i', 'meter-danger'));
            }
            const share = `${((z.to - z.from) / AIM.span) * 100}%`;
            // A red end off the screen keeps a cap on it, so the danger always shows.
            const cap = (trim: string) => `max(${CAP}px, calc(${share} - var(${trim}, 0px)))`;
            if (z.kind === 'void' && z.from === 0) {
              node.style.left = 'var(--trim-left, 0px)';
              node.style.width = cap('--trim-left');
            } else if (z.kind === 'void' && z.to === AIM.span) {
              node.style.right = 'var(--trim-right, 0px)';
              node.style.width = cap('--trim-right');
            } else {
              node.style.left = `${(z.from / AIM.span) * 100}%`;
              node.style.width = share;
            }
            return node;
          }),
        );
        if (next.ghostAt !== undefined) {
          const ghost = el('i', 'ghost-stop');
          ghost.style.left = 100 * next.ghostAt + '%';
          zones.append(ghost);
        }
      }
      zonesKey = nextKey;
      drop.disabled = next.action === 'wait';
      drop.classList.toggle('is-skip', next.action === 'skip');
      label();
    },
    steer(force) {
      if (lastForce === force) return;
      lastForce = force;
      balance.hidden = force === null;
      if (force !== null) balance.style.setProperty('--pull', (force / MAX_TILT).toFixed(3));
    },
    recoil(stop) {
      if (document.documentElement.dataset.motion === 'reduced') return;
      const along = stopX(stop.at);
      impact.style.left = along + 'px';
      // The two crit chips reach their respective ends together.
      impact.style.setProperty('--to-left', along + 'px');
      impact.style.setProperty('--to-right', trackWidth - along + 'px');
      const box = meter.getBoundingClientRect();
      const from = { x: box.left + meter.clientLeft + along, y: box.top + box.height / 2 };
      const crit = stop.zone === 'crit';
      const inks = crit ? [...PLONK_INKS, ...GOLD_INKS] : ['#fff6d7', '#79e5ff', '#ffd873'];
      if (crit) ripple(from.x, from.y, '#ffd873', 74, 0.45);
      shower({
        ...from,
        count: crit ? 30 : 12,
        colours: inks,
        speed: crit ? 460 : 280,
        life: 0.45,
      });
      meter.dataset.fired = stop.zone ?? (model?.redLaunch ? 'up' : 'drop');
    },
    positionGuide(guide) {
      // Runs every frame while aiming, and the camera's idle sway moves the projected
      // launch line by sub-pixel amounts each frame. Layout-affecting values are whole
      // pixels and written only when they change: a new `--launch-*` value restyles the
      // meter's whole subtree and turns the rect read below into a forced layout.
      const parentRect = element.getBoundingClientRect();
      // On a phone the board is as wide as the screen, so the track runs from edge to edge too.
      const edge = document.documentElement.clientWidth - SCREEN_GAP;
      const start = Math.max(SCREEN_GAP, guide.left);
      const span = Math.max(120, Math.min(edge, guide.right) - start);
      put(meter, '--launch-width', Math.round(span) + 'px');
      put(meter, '--launch-left', Math.round(start - parentRect.left) + 'px');
      const rect = meter.getBoundingClientRect();
      const g = guideLayout(
        guide,
        rect.left + meter.clientLeft,
        rect.top + rect.height / 2,
        meter.clientWidth,
      );
      trackWidth = meter.clientWidth;
      markerX = g.markerX;
      layout = g;
      put(zones, 'left', Math.round(g.zoneLeft) + 'px');
      put(zones, 'width', Math.round(g.zoneWidth) + 'px');
      put(zones, '--trim-left', Math.round(g.trimLeft) + 'px');
      put(zones, '--trim-right', Math.round(g.trimRight) + 'px');
      const position = `translateX(${markerX}px)`;
      run.style.transform = position;
      light.style.transform = position;
      if (top.hidden === g.topVisible) top.hidden = !g.topVisible;
      if (bottom.hidden === g.bottomVisible) bottom.hidden = !g.bottomVisible;
      if (model?.action === 'drop' && document.documentElement.dataset.motion !== 'reduced') {
        if (guide.at !== previousAt) returning = guide.at < previousAt;
        previousAt = guide.at;
        wake.style.transform = position + (returning ? ' scaleX(-1)' : '');
        // About 80 CSS pixels around a 26px chip. Subtract the offset when panning.
        // Roll the dashes along the ring (144 path units per turn, one dash every 18):
        // a transform on an SVG shape relayouts the document each frame, a dash offset
        // only repaints the marker.
        const roll = (((-(g.markerX - g.zoneLeft) * 144) / 80) % 18) + 18;
        put(inlay, 'stroke-dashoffset', roll.toFixed(2));
      }
      // Whole-pixel heights; the shear still lands each end exactly on its target.
      const leadHeight = Math.round(g.lead);
      beam(lead, 0, 0, g.offset, leadHeight);
      passBehind(guide.shelf, rect.top + rect.height / 2, leadHeight);
      beam(lane, g.offset, leadHeight, g.end - g.offset, Math.round(g.length) - leadHeight);
    },
    setZone(next) {
      if (next === zone) return;
      zone = next;
      label();
    },
  };
}
