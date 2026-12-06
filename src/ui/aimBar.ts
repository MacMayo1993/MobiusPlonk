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
  /** Move the meter's marker (every frame while it sweeps) and show the zone under it. */
  setMeterAt(at: number, zone: MeterZoneKind | null): void;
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
  run.append(el('span', 'meter-marker'));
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
    meterLabel.textContent =
      model.action === 'skip'
        ? 'Skip'
        : live === 'crit'
          ? 'Crit Drop'
          : live === 'red'
            ? 'Negadisc'
            : 'Drop';
    meterCount.textContent = `×${discs}`;
    meterCount.hidden = !dropping || discs < 2;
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
    setMeterAt(at, next) {
      run.style.transform = `translateX(${(at / AIM.span) * 100}%)`;
      if (next === zone) return;
      zone = next;
      label();
    },
  };
}
