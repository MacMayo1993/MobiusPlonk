import {
  DISCS,
  DISC_IDS,
  stageQuota,
  HAZARD_IDS,
  HAZARD_PLAN,
  HAZARDS,
  MINT,
  TIERS,
  PART_IDS,
  PARTS,
  RELIC_IDS,
  RELICS,
  STAMP_IDS,
  STAMPS,
  ROUNDS,
  type HazardId,
} from '../core/index.ts';
import { DROP_SPEEDS } from '../app/settings.ts';
import { itemArt, type WorkshopItem } from './workshopArt.ts';
import { button, el, money, score } from './dom.ts';

/** Bodies for the dialogs: settings, help and codex, records, pause, and the end of a Contract. */

export interface SettingsView {
  readonly speed: number;
  readonly motion: 'system' | 'full' | 'reduced';
  readonly flashes: boolean;
  readonly popups: boolean;
  readonly sound: boolean;
  readonly volume: number;
  readonly haptics: boolean;
}

function segmented<T extends string | number>(
  label: string,
  options: readonly { value: T; label: string }[],
  current: T,
  onPick: (value: T) => void,
): HTMLElement {
  const row = el('div', 'setting');
  const name = el('span', 'setting-name', label);
  const group = el('div', 'segmented');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);
  const buttons = options.map((option) => {
    const node = button(option.label, 'segment', () => {
      for (const other of buttons) other.setAttribute('aria-checked', String(other === node));
      onPick(option.value);
    });
    node.setAttribute('role', 'radio');
    node.setAttribute('aria-checked', String(option.value === current));
    return node;
  });
  group.append(...buttons);
  row.append(name, group);
  return row;
}

function toggle(
  label: string,
  detail: string,
  on: boolean,
  onChange: (on: boolean) => void,
): HTMLElement {
  const row = el('label', 'setting setting-toggle');
  const text = el('span', 'setting-text');
  text.append(el('span', 'setting-name', label), el('span', 'setting-detail', detail));
  const input = el('input', 'switch');
  input.type = 'checkbox';
  input.checked = on;
  input.setAttribute('role', 'switch');
  input.addEventListener('change', () => onChange(input.checked));
  row.append(text, input);
  return row;
}

export function settingsBody(
  current: SettingsView,
  onChange: (next: SettingsView) => void,
): HTMLElement {
  let settings = current;
  const set = (patch: Partial<SettingsView>): void => {
    settings = { ...settings, ...patch };
    onChange(settings);
  };
  const body = el('div', 'modal-body settings');
  const volume = el('input', 'volume');
  volume.type = 'range';
  volume.min = '0';
  volume.max = '100';
  volume.value = String(Math.round(current.volume * 100));
  volume.setAttribute('aria-label', 'Volume');
  volume.addEventListener('input', () => set({ volume: Number(volume.value) / 100 }));
  const volumeRow = el('label', 'setting');
  volumeRow.append(el('span', 'setting-name', 'Volume'), volume);

  body.append(
    el('h3', 'settings-group', 'Play'),
    segmented(
      'Drop speed',
      DROP_SPEEDS.map((value) => ({ value, label: `${value}×` })),
      current.speed,
      (speed) => set({ speed }),
    ),
    el('h3', 'settings-group', 'Sound'),
    toggle(
      'Sound',
      'Synthesised plucks, seam chimes and the ticket punch',
      current.sound,
      (sound) => set({ sound }),
    ),
    volumeRow,
    toggle(
      'Vibration',
      'Taps on peg strikes, crossings and landings, on phones that support it',
      current.haptics,
      (haptics) => set({ haptics }),
    ),
    el('h3', 'settings-group', 'Comfort'),
    segmented(
      'Motion',
      [
        { value: 'system', label: 'System' },
        { value: 'full', label: 'Full' },
        { value: 'reduced', label: 'Reduced' },
      ],
      current.motion,
      (motion) => set({ motion }),
    ),
    el(
      'p',
      'setting-note',
      'Reduced motion keeps the camera still, drops the band rides, sparks and slow motion, and shows a crossing as a flash on both rails.',
    ),
    toggle(
      'Screen flashes',
      'Colour washes when a disc crosses the seam',
      current.flashes,
      (flashes) => set({ flashes }),
    ),
    toggle('Score popups', 'Points rising from pegs and bins', current.popups, (popups) =>
      set({ popups }),
    ),
  );
  return body;
}

export interface CodexColours {
  readonly hazard: (id: HazardId) => string;
}

function tabs(sections: readonly { label: string; build: () => HTMLElement }[]): HTMLElement {
  const wrap = el('div', 'tabs');
  const list = el('div', 'tab-list');
  list.setAttribute('role', 'tablist');
  const panel = el('div', 'tab-panel');
  panel.setAttribute('role', 'tabpanel');
  panel.tabIndex = 0;
  const select = (index: number): void => {
    buttons.forEach((node, i) => {
      node.setAttribute('aria-selected', String(i === index));
      node.tabIndex = i === index ? 0 : -1;
    });
    panel.replaceChildren(sections[index]!.build());
    panel.scrollTop = 0;
  };
  const buttons = sections.map((section, i) => {
    const node = button(section.label, 'tab', () => select(i));
    node.setAttribute('role', 'tab');
    node.addEventListener('keydown', (event) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      const next = (i + step + sections.length) % sections.length;
      select(next);
      buttons[next]!.focus();
    });
    return node;
  });
  list.append(...buttons);
  wrap.append(list, panel);
  select(0);
  return wrap;
}

function rulesSection(): HTMLElement {
  const section = el('div', 'help-rules');
  const item = (title: string, text: string): void => {
    const block = el('div', 'help-item');
    block.append(el('h3', '', title), el('p', '', text));
    section.append(block);
  };
  item('Drop', 'Press Drop, Space, or tap the board. Hit the gold notch for an extra disc.');
  item('Flip', 'Blue falls. Red rises. Cross a side rail to switch faces.');
  item(
    'Score',
    'Blue peg hits add chips. Red hits add multiplier. The drop pays chips × multiplier.',
  );
  item(
    'Rounds',
    `Clear Opening, Raise and Showdown with 2, 3 and 4 drops respectively. Each stage starts at zero. Each starting socket above the starter board adds 15% to all targets, up to 4×. Beat round ${ROUNDS.length} to unlock Endless.`,
  );
  item(
    'Workshop',
    'After Showdown, draft one free part and buy up to two items. Rerolls change the shelf and keep your remaining picks.',
  );
  const keys = el('div', 'help-item');
  keys.append(el('h3', '', 'Keys'));
  const list = el('dl', 'keys');
  for (const [key, what] of [
    ['Space', 'Drop from the meter, or skip to the result'],
    ['← →', 'Choose a socket while placing'],
    ['Enter', 'Place the part on the chosen socket'],
    ['Esc', 'Pause, or cancel a placement'],
    ['Tap', 'A Vane Magnet: turn it 45°, between drops or in the workshop'],
  ] as const) {
    list.append(el('dt', '', key), el('dd', '', what));
  }
  keys.append(list);
  section.append(keys);
  return section;
}

function catalogItem(id: WorkshopItem, item: { name: string; summary: string; price: number }) {
  const row = el('div', 'codex-row');
  const text = el('div', 'codex-text');
  const name = el('div', 'codex-name');
  name.append(el('span', '', item.name), el('span', 'codex-price', money(item.price)));
  text.append(name, el('p', 'item-description', item.summary));
  row.append(itemArt(id), text);
  return row;
}

function hazardsSection(colours: CodexColours): HTMLElement {
  const wrap = el('div', 'codex-wrap');
  wrap.append(
    el(
      'p',
      'codex-intro',
      `Hazards appear on empty pegs below the first row and clear after each round. Round 1 is safe. Watch for the hatched red rings as the count climbs to ${HAZARD_PLAN.endless} in Endless.`,
    ),
  );
  const list = el('div', 'codex');
  for (const id of HAZARD_IDS) {
    const hazard = HAZARDS[id];
    const row = el('div', 'codex-row');
    const gem = el('span', 'codex-gem codex-hazard');
    gem.style.setProperty('--part', colours.hazard(id));
    const text = el('div', 'codex-text');
    text.append(el('div', 'codex-name', hazard.name), el('p', 'item-description', hazard.summary));
    row.append(gem, text);
    list.append(row);
  }
  wrap.append(list);
  return wrap;
}

function roundsSection(): HTMLElement {
  const list = el('ol', 'round-list');
  list.setAttribute('aria-label', 'Base quotas for Opening, Raise and Showdown');
  ROUNDS.forEach((round, i) => {
    const item = el('li', 'round-item');
    const head = el('div', 'codex-name');
    head.append(
      el('span', '', round.name),
      el(
        'span',
        'codex-price',
        ([1, 2, 3] as const)
          .map((stage) => score(stageQuota(round.quota, i + 1, stage)))
          .join(' / '),
      ),
    );
    item.append(head, el('p', '', round.brief));
    list.append(item);
  });
  return list;
}

function mintSection(): HTMLElement {
  const section = el('div', 'help-rules');
  const item = (title: string, text: string): void => {
    const block = el('div', 'help-item');
    block.append(el('h3', '', title), el('p', '', text));
    section.append(block);
  };
  item(
    'The hopper',
    'Chips in the rack drop on their own, down the chute you choose. Tap the board, press Space or Drop to release the next one now. A chip comes back to the rack when it lands.',
  );
  item(
    'Brass',
    `A drop pays its score × the chip's value ÷ ${MINT.pointsPerBrass}, doubled if the chip crossed the seam. Brass buys chips, rack slots, a faster hopper, Polish and Night shift. Clearing rounds in a run pays seals. Open the Avante Carde Shoppe in the Mint to unseal Peg Packs, buy disc stamps, finishes or a two-hour Double Discs or 4× Brass boost.`,
  );
  item(
    'Merging',
    `Pay brass to merge two matching chips. The Merge button shows the fee for the pair. Drag one onto the other, tap both, or use Merge. The new chip is worth three times as much. ${TIERS.map((tier) => tier.name).join(' → ')}.`,
  );
  item(
    'Levels',
    `All the brass you mint raises the Mint's level. Each level adds ${MINT.levelBonusMilli / 10}% to every drop and opens a new tier or upgrade.`,
  );
  item(
    'While you are away',
    `When the Mint is closed, or you are on a run, the hopper keeps going at ${MINT.away.efficiencyMilli / 10}% of its pace for up to ${MINT.away.capHours} hours. Night shift adds an hour a level. Collect it when you come back.`,
  );
  return section;
}

export function helpBody(colours: CodexColours): HTMLElement {
  const body = el('div', 'modal-body help');
  body.append(
    tabs([
      { label: 'Rules', build: rulesSection },
      { label: 'Mint', build: mintSection },
      {
        label: 'Discs',
        build: () => {
          const list = el('div', 'codex');
          list.append(...DISC_IDS.map((id) => catalogItem(id, DISCS[id])));
          return list;
        },
      },
      {
        label: 'Parts',
        build: () => {
          const list = el('div', 'codex');
          list.append(...PART_IDS.map((id) => catalogItem(id, PARTS[id])));
          return list;
        },
      },
      {
        label: 'Stamps',
        build: () => {
          const list = el('div', 'codex');
          list.append(
            el(
              'p',
              'codex-intro',
              'Stamps are struck onto pegs in the workshop shop. One per peg; they stay when parts change, and sleep under a hazard.',
            ),
            ...STAMP_IDS.map((id) => catalogItem(id, STAMPS[id])),
          );
          return list;
        },
      },
      {
        label: 'Relics',
        build: () => {
          const list = el('div', 'codex');
          list.append(...RELIC_IDS.map((id) => catalogItem(id, RELICS[id])));
          return list;
        },
      },
      { label: 'Hazards', build: () => hazardsSection(colours) },
      { label: 'Rounds', build: roundsSection },
    ]),
  );
  return body;
}

export interface StatRow {
  readonly label: string;
  readonly value: string;
  readonly fresh?: boolean;
}

function statGrid(rows: readonly StatRow[]): HTMLElement {
  const grid = el('dl', 'stat-grid');
  for (const row of rows) {
    const cell = el('div', `stat${row.fresh ? ' is-fresh' : ''}`);
    cell.append(el('dt', '', row.label), el('dd', '', row.value));
    grid.append(cell);
  }
  return grid;
}

export function recordsBody(rows: readonly StatRow[]): HTMLElement {
  const body = el('div', 'modal-body');
  body.append(statGrid(rows));
  body.append(el('p', 'setting-note', 'Records are kept on this device.'));
  return body;
}

export interface MintMenuHandlers {
  onResume(): void;
  onTutorial(): void;
  onHelp(): void;
  onSettings(): void;
  onRecords(): void;
  onTitle(): void;
}

/** Behind the Mint's menu button: everything the title screen no longer carries. */
export function mintMenuBody(stats: readonly StatRow[], handlers: MintMenuHandlers): HTMLElement {
  const body = el('div', 'modal-body mint-menu-list');
  const tutorial = button('Tutorial', 'btn btn-wide', () => handlers.onTutorial());
  const resume = button('Resume', 'btn btn-primary btn-wide', handlers.onResume);
  resume.dataset.autofocus = '';
  body.append(
    statGrid(stats),
    resume,
    tutorial,
    button('How to play', 'btn btn-wide', () => handlers.onHelp()),
    button('Settings', 'btn btn-wide', () => handlers.onSettings()),
    button('Records', 'btn btn-wide', () => handlers.onRecords()),
    button('Title screen', 'btn btn-wide', () => handlers.onTitle()),
  );
  return body;
}

export interface PauseInfo {
  readonly rule: string | undefined;
  readonly round: string;
  readonly cash: number;
  readonly seals: number;
  readonly seed: number;
  readonly speed: number;
  readonly sound: boolean;
}

export interface PauseHandlers {
  readonly onReceipt: (() => void) | null;
  readonly onRelics: (() => void) | null;
  onResume(): void;
  onToggleSpeed(): number;
  onToggleSound(): boolean;
  onTutorial(): void;
  onHelp(): void;
  onSettings(): void;
  onMenu(): void;
  onAbandon(): void;
}

export function pauseBody(info: PauseInfo, handlers: PauseHandlers): HTMLElement {
  const body = el('div', 'modal-body pause');

  const head = el('div', 'pause-head');
  head.append(
    el('div', 'pause-kicker', `${info.round} · Seed ${info.seed}`),
    el('h2', 'pause-hero', 'PAUSED'),
  );

  if (info.rule) head.append(el('span', 'pause-rule', info.rule));

  // 2-column run telemetry: Cash and Seals, as painted figures.
  const telemetry = el('div', 'pause-stats');
  const tile = (label: string, value: string, tone: string): HTMLElement => {
    const cell = el('div', `pause-stat ${tone}`);
    cell.append(el('span', 'pause-stat-label', label), el('strong', 'pause-stat-value', value));
    return cell;
  };
  telemetry.append(
    tile('Cash', money(info.cash), 'is-cash'),
    tile('Seals', info.seals > 0 ? `+${info.seals}` : '0', 'is-seals'),
  );

  const resume = button('Resume Run', 'btn pause-resume btn-wide', () => handlers.onResume());
  resume.dataset.autofocus = '';

  // Instant utility toggles directly inside Pause (zero extra modal hops).
  const toggles = el('div', 'pause-toggles');
  const speedVal = el('strong', 'pause-toggle-val', `${info.speed}×`);
  const speedBtn = button('', 'btn pause-chip pause-toggle', () => {
    const next = handlers.onToggleSpeed();
    speedVal.textContent = `${next}×`;
    speedBtn.classList.toggle('is-on', next > 1);
  });
  speedBtn.classList.toggle('is-on', info.speed > 1);
  speedBtn.append(el('span', '', 'Speed'), speedVal);

  const soundVal = el('strong', 'pause-toggle-val', info.sound ? 'ON' : 'OFF');
  const soundBtn = button('', 'btn pause-chip pause-toggle', () => {
    const on = handlers.onToggleSound();
    soundVal.textContent = on ? 'ON' : 'OFF';
    soundBtn.classList.toggle('is-on', on);
  });
  soundBtn.classList.toggle('is-on', info.sound);
  soundBtn.append(el('span', '', 'Sound'), soundVal);
  toggles.append(speedBtn, soundBtn);

  const utils = el('div', 'pause-row');
  utils.append(
    button('Tutorial', 'btn pause-chip', () => handlers.onTutorial()),
    button('How to Play', 'btn pause-chip', () => handlers.onHelp()),
    button('Settings', 'btn pause-chip', () => handlers.onSettings()),
  );

  const foot = el('div', 'pause-foot');
  foot.append(
    button('Save to Mint', 'btn pause-chip pause-save', () => handlers.onMenu()),
    button('Abandon', 'btn pause-chip pause-abandon', () => handlers.onAbandon()),
  );

  const details = el('div', 'pause-run-details');
  if (handlers.onRelics) details.append(button('Relics', 'btn pause-chip', handlers.onRelics));
  if (handlers.onReceipt)
    details.append(button('Last receipt', 'btn pause-chip', handlers.onReceipt));
  body.append(head, telemetry, resume, toggles, details, utils, foot);
  return body;
}

export interface EndModel {
  readonly won: boolean;
  readonly headline: string;
  readonly detail: string;
  readonly stats: readonly StatRow[];
  readonly hint: string | null;
  readonly canEndless: boolean;
}

export interface EndHandlers {
  onEndless(): void;
  onNewContract(): void;
  onMenu(): void;
}

export function endBody(model: EndModel, handlers: EndHandlers): HTMLElement {
  const body = el('div', `modal-body end end-${model.won ? 'won' : 'lost'}`);
  if (!model.won) body.append(el('p', 'end-headline', model.headline));
  body.append(el('p', 'end-detail', model.detail));
  body.append(statGrid(model.stats));
  if (model.hint) {
    const hint = el('p', 'end-hint');
    hint.append(el('strong', '', 'Tip '), model.hint);
    body.append(hint);
  }
  const actions = el('div', 'modal-actions end-actions');
  if (model.canEndless) {
    const endless = button('Continue to Endless', 'btn pause-resume btn-wide', () =>
      handlers.onEndless(),
    );
    endless.dataset.autofocus = '';
    actions.append(endless);
  }
  const fresh = button('New Game', model.canEndless ? 'btn pause-chip' : 'btn btn-primary', () =>
    handlers.onNewContract(),
  );
  if (!model.canEndless) fresh.dataset.autofocus = '';
  actions.append(
    fresh,
    button('Mint', model.won ? 'btn pause-chip' : 'btn', () => handlers.onMenu()),
  );
  body.append(actions);
  return body;
}

export interface ContractChoiceHandlers {
  onContinue(): void;
  onNewContract(): void;
}

export function contractBody(saved: boolean, handlers: ContractChoiceHandlers): HTMLElement {
  const body = el('div', 'modal-body');
  const actions = el('div', 'contract-actions');
  if (saved) {
    const resume = button('Continue', 'btn btn-primary btn-wide', () => handlers.onContinue());
    resume.dataset.autofocus = '';
    actions.append(resume);
  }
  const fresh = button('New Game', saved ? 'btn btn-wide' : 'btn btn-primary btn-wide', () =>
    handlers.onNewContract(),
  );
  if (!saved) fresh.dataset.autofocus = '';
  actions.append(fresh);
  body.append(actions);
  return body;
}
