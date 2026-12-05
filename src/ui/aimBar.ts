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

  // The meter: zones laid on a track, and a marker riding over them.
  const meter = el('div', 'meter');
  meter.setAttribute('aria-hidden', 'true');
  const zones = el('div', 'meter-zones');
  const run = el('div', 'meter-run');
  run.append(el('span', 'meter-marker'));
  meter.append(zones, run);
  meter.hidden = true;
  let zonesKey = '';

  const drop = button('', 'drop', () => handlers.onDropAction());
  const dropLabel = el('span', 'drop-label', 'Drop');
  const key = el('kbd', 'key-hint', 'Space');
  key.setAttribute('aria-hidden', 'true');
  // Discs in the drop, as a badge on the key's corner: changing the label itself would resize
  // the key, and with it the meter, while the marker sweeps.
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
    dropLabel.textContent = model.action === 'skip' ? 'Skip' : 'Drop';
    count.textContent = `×${discs}`;
    count.hidden = !dropping || discs < 2;
    const live = usesMeter && dropping ? zone : null;
    if (live) drop.dataset.zone = live;
    else delete drop.dataset.zone;
    const what = dropping && discs > 1 ? `Drop ${discs} discs` : dropLabel.textContent;
    drop.setAttribute(
      'aria-label',
      live === 'red'
        ? `${what}: red zone, a negadisc`
        : live === 'crit'
          ? `${what}: crit, one more disc`
          : what,
    );
  };

  return {
    element,
    update(next) {
      model = next;
      usesMeter = next.meter != null;
      group.hidden = usesMeter;
      meter.hidden = !usesMeter;
      chuteButtons.forEach((node, i) => {
        node.setAttribute('aria-pressed', String(i === next.chute));
        node.disabled = !(next.chutesEnabled ?? next.action === 'drop');
      });
      meter.classList.toggle('is-still', next.action !== 'drop');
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
