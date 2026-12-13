import { AIM, RESOLUTION, type MeterZone, type MeterZoneKind } from '../core/index.ts';
import { button, el } from './dom.ts';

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
  recoil(): void;
  setZone(zone: MeterZoneKind | null): void;
  /** Guide coordinates projected from the cabinet into viewport CSS pixels. */
  positionGuide(left: number, right: number, x: number, bottom: number): void;
}

const ZONE_TEXT: Record<MeterZoneKind, string> = { crit: '', red: '−', void: '' };

/**
 * The bottom bar while aiming: the chute keys (the Mint) or the drop meter (a Contract), and
 * the Drop / Skip button. The meter is a copy of the one on the board, for reading at thumb
 * height; the Drop button takes the colour of the zone under the marker.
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
  const meter = button('', 'meter twist', (event) => {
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
  const meterCount = el('span', 'meter-count');
  meterCount.setAttribute('aria-hidden', 'true');
  meterPrompt.append(meterLabel, meterKey, meterCount);
  const zones = el('span', 'meter-zones');
  zones.setAttribute('aria-hidden', 'true');
  const run = el('span', 'meter-run');
  run.setAttribute('aria-hidden', 'true');
  const marker = el('span', 'meter-marker');
  marker.innerHTML = `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
    <defs>
      <linearGradient id="meter-brass" x2="0.7" y2="1">
        <stop stop-color="#946524"/>
        <stop offset=".22" stop-color="#fff3c8"/>
        <stop offset=".52" stop-color="#bb8937"/>
        <stop offset=".83" stop-color="#573311"/>
        <stop offset="1" stop-color="#e0b467"/>
      </linearGradient>
      <radialGradient id="meter-enamel" cx=".31" cy=".23" r=".78">
        <stop stop-color="white" stop-opacity=".85"/>
        <stop offset=".24" stop-color="white" stop-opacity=".09"/>
        <stop offset=".45" stop-opacity="0"/>
        <stop offset="1" stop-color="#090710" stop-opacity=".56"/>
      </radialGradient>
    </defs>
    <circle cx="32" cy="32" r="30.5" fill="url(#meter-brass)" stroke="#211e21" stroke-width="2"/>
    <circle class="meter-chip-face" cx="32" cy="32" r="26.5" fill="#356fa9"/>
    <circle cx="32" cy="32" r="23" fill="none" stroke="#ede0bc" stroke-width="4" stroke-dasharray="3 9" pathLength="144"/>
    <circle cx="32" cy="32" r="18.5" fill="none" stroke="url(#meter-brass)" stroke-width="1.4"/>
    <circle cx="32" cy="32" r="5.5" fill="#f6f2e8"/>
    <circle cx="32" cy="32" r="26.5" fill="url(#meter-enamel)"/>
  </svg>`;
  if (trim) {
    trim.setAttribute('aria-hidden', 'true');
    marker.append(trim);
  }
  run.append(marker);

  // Option 4 Euclid Collider Arc + dual top-sine / bottom-cosine outward waves + torus wrap bolts.
  const colliderHalo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  colliderHalo.setAttribute('viewBox', '0 0 420 34');
  colliderHalo.setAttribute('preserveAspectRatio', 'none');
  colliderHalo.setAttribute('class', 'meter-collider-halo');
  colliderHalo.setAttribute('aria-hidden', 'true');
  colliderHalo.innerHTML =
    '<defs><linearGradient id="meter-halo-g" x1="0%" y1="0%" x2="100%" y2="0%">' +
    '<stop offset="0%" stop-color="#56b4ff"/>' +
    '<stop offset="50%" stop-color="#ffe7a0"/>' +
    '<stop offset="100%" stop-color="#ff6b4a"/>' +
    '</linearGradient></defs>' +
    '<rect class="meter-halo-rect" x="2" y="2" width="416" height="30" rx="15" fill="none" stroke="url(#meter-halo-g)" stroke-width="1.8"/>' +
    // Top sine waves shooting outward left (Blue) and right (Red) from center
    '<path class="meter-wave-out is-b" d="M210 6 Q192 1 174 6 T138 6 T102 6 T66 6 T30 6 T4 6" fill="none" stroke="#6cc2ff" stroke-width="2" stroke-linecap="round"/>' +
    '<path class="meter-wave-out is-r" d="M210 6 Q228 1 246 6 T282 6 T318 6 T354 6 T390 6 T416 6" fill="none" stroke="#ff7a5c" stroke-width="2" stroke-linecap="round"/>' +
    // Bottom cosine waves (phase-shifted) shooting outward left (Blue) and right (Red) from center
    '<path class="meter-wave-out is-b" d="M210 28 Q192 33 174 28 T138 28 T102 28 T66 28 T30 28 T4 28" fill="none" stroke="#6cc2ff" stroke-width="2" stroke-linecap="round"/>' +
    '<path class="meter-wave-out is-r" d="M210 28 Q228 33 246 28 T282 28 T318 28 T354 28 T390 28 T416 28" fill="none" stroke="#ff7a5c" stroke-width="2" stroke-linecap="round"/>';

  const colliderClip = el('span', 'meter-collider-clip');
  colliderClip.setAttribute('aria-hidden', 'true');
  colliderClip.append(el('span', 'meter-pulse-blue'), el('span', 'meter-pulse-red'));

  // An invisible pad inside the button: taps a little above or below the thin track still drop.
  const hit = el('span', 'meter-hit');
  hit.setAttribute('aria-hidden', 'true');
  meter.append(hit, colliderHalo, colliderClip, meterPrompt, zones, run);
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
    // Contract drop track stays clean and text-free while aiming; only show a subtle Skip label
    // while a drop is in flight.
    meterPrompt.hidden = model.action !== 'skip';
    meterLabel.textContent = 'Skip';
    meterKey.hidden = model.action !== 'skip';
    meterCount.hidden = true;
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
      meter.classList.toggle('is-still', next.action !== 'drop');
      meter.classList.toggle('is-skip', next.action === 'skip');
      meter.disabled = next.action === 'wait';
      meter.classList.toggle('red-launch', !!next.redLaunch);
      const nextKey = JSON.stringify([next.meter, next.ghostAt, next.critExtra]);
      if (next.meter && nextKey !== zonesKey) {
        zones.replaceChildren(
          ...next.meter.map((z) => {
            const node = el('span', `meter-zone is-${z.kind}`, ZONE_TEXT[z.kind]);
            if (z.kind === 'crit') {
              const torus = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
              torus.setAttribute('viewBox', '0 0 28 28');
              torus.setAttribute('class', 'meter-torus-ring');
              torus.setAttribute('aria-hidden', 'true');
              torus.innerHTML =
                '<ellipse cx="14" cy="14" rx="5.5" ry="11" fill="none" stroke="#fff6d0" stroke-width="2"/>' +
                '<ellipse cx="14" cy="14" rx="2.2" ry="7.2" fill="none" stroke="#56b4ff" stroke-width="1" opacity="0.82"/>';
              node.append(torus);
              if (z.to - z.from > AIM.critWidth) {
                const inner = el('i', 'gold-core');
                inner.style.width = (100 * AIM.critWidth) / (z.to - z.from) + '%';
                node.append(inner);
              }
              if ((next.critExtra ?? 1) > 1)
                node.append(el('b', 'gold-extra', '+' + next.critExtra));
            }
            node.style.left = `${(z.from / AIM.span) * 100}%`;
            node.style.width = `${((z.to - z.from) / AIM.span) * 100}%`;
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
    recoil() {
      if (document.documentElement.dataset.motion === 'reduced') return;
      // Animate the accepted launch. The interactive track never waits for a pointerup.
      meter.animate(
        [
          { transform: 'none' },
          { transform: 'translateY(2px) scaleY(.82)', offset: 0.16 },
          { transform: 'translateY(-1px) scaleY(1.08)', offset: 0.42 },
          { transform: 'scaleY(.96)', offset: 0.7 },
          { transform: 'none' },
        ],
        { duration: 205, easing: 'ease-out' },
      );
    },
    positionGuide(left, right, x, bottom) {
      const parentRect = element.getBoundingClientRect();
      const spanPx = Math.max(120, right - left);
      meter.style.setProperty('--launch-width', spanPx + 'px');
      meter.style.setProperty('--launch-left', left - parentRect.left + 'px');
      const rect = meter.getBoundingClientRect();
      const origin = rect.left + meter.clientLeft;
      // The fullscreen HUD owns the track width. Keep the zones over their launch lanes when
      // they fit. At higher zoom, map the full sweep into the track and point the beam at x.
      const trackWidth = meter.clientWidth;
      const zoneWidth = Math.min(spanPx, trackWidth);
      const zoneLeft = Math.max(0, Math.min(left - origin, trackWidth - zoneWidth));
      zones.style.left = zoneLeft + 'px';
      zones.style.width = zoneWidth + 'px';
      const markerX = zoneLeft + ((x - left) / spanPx) * zoneWidth;
      run.style.transform = `translateX(${markerX}px)`;
      run.style.setProperty('--guide-offset', x - origin - markerX + 'px');
      run.style.setProperty(
        '--guide-length',
        `${Math.max(0, bottom - rect.top - rect.height / 2)}px`,
      );
    },
    setZone(next) {
      if (next === zone) return;
      zone = next;
      label();
    },
  };
}
