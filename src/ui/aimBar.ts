import { AIM, type MeterZone, type MeterZoneKind } from '../core/index.ts';
import { button, el } from './dom.ts';

export type DropAction = 'drop' | 'skip' | 'wait';

export interface AimModel {
  readonly chute: number;
  readonly chutes: number;
  readonly action: DropAction;
  /** The Twin Hopper's last drop launches two discs. */
  readonly twin: boolean;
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
  setZone(zone: MeterZoneKind | null): void;
  /** Guide coordinates projected from the cabinet into viewport CSS pixels. */
  positionGuide(left: number, right: number, x: number, bottom: number): void;
}

const ZONE_TEXT: Record<MeterZoneKind, string> = { crit: '+1', red: '−' };

/**
 * The bottom bar while aiming: the chute keys (the Mint) or the drop meter (a Contract), and
 * the Drop / Skip button. The meter is a copy of the one on the board, for reading at thumb
 * height; the Drop button takes the colour of the zone under the marker.
 */
export function mountAimBar(handlers: AimHandlers, chutes: number): AimBar {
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
  const meter = button('', 'meter twist', () => handlers.onDropAction());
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
    <circle cx="32" cy="32" r="30.5" fill="#d4a652"/>
    <circle class="meter-chip-face" cx="32" cy="32" r="26.5" fill="#1b4fd0"/>
    <g fill="#f5f1e6">
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(0 32 32)"/>
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(30 32 32)"/>
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(60 32 32)"/>
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(90 32 32)"/>
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(120 32 32)"/>
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(150 32 32)"/>
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(180 32 32)"/>
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(210 32 32)"/>
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(240 32 32)"/>
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(270 32 32)"/>
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(300 32 32)"/>
      <rect x="29.5" y="5" width="5" height="6" rx="1.2" transform="rotate(330 32 32)"/>
    </g>
    <circle cx="32" cy="32" r="18.5" fill="none" stroke="#f0c46a" stroke-width="2.4"/>
    <circle cx="32" cy="32" r="5.5" fill="#f6f2e8"/>
  </svg>`;
  run.append(marker);
  meter.append(meterPrompt, zones, run);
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
    const discs = (model.twin ? 2 : 1) + (usesMeter && zone === 'crit' ? 1 : 0);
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
    const what = dropping && discs > 1 ? `Drop ${discs} discs` : dropLabel.textContent;
    const aria =
      live === 'red'
        ? `${what}: red zone, a negadisc`
        : live === 'crit'
          ? `${what}: crit, one more disc`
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
      const nextKey = JSON.stringify(next.meter ?? null);
      if (next.meter && nextKey !== zonesKey) {
        zones.replaceChildren(
          ...next.meter.map((z) => {
            const node = el('span', `meter-zone is-${z.kind}`, ZONE_TEXT[z.kind]);
            node.style.left = `${(z.from / AIM.span) * 100}%`;
            node.style.width = `${((z.to - z.from) / AIM.span) * 100}%`;
            return node;
          }),
        );
      }
      zonesKey = nextKey;
      drop.disabled = next.action === 'wait';
      drop.classList.toggle('is-skip', next.action === 'skip');
      label();
    },
    positionGuide(left, right, x, bottom) {
      const rect = meter.getBoundingClientRect();
      const origin = rect.left + meter.clientLeft;
      zones.style.left = `${left - origin}px`;
      zones.style.width = `${right - left}px`;
      run.style.transform = `translateX(${x - origin}px)`;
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
