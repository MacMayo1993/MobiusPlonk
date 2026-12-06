import {
  DISCS,
  DISC_IDS,
  AIM,
  ECONOMY,
  formatMilli,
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
  SEAM_CROSSING,
  type HazardId,
} from '../core/index.ts';
import { itemArt, type WorkshopItem } from './workshopArt.ts';
import { button, el, money, score } from './dom.ts';
import { RUN_NAME } from './mint.ts';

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
      [
        { value: 1, label: '1×' },
        { value: 2, label: '2×' },
      ],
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
  item(
    'Drop',
    'A disc sweeps along the top of the board on the drop meter. Press Drop, Space or tap the board to let it fall from where it is. Every peg it strikes adds chips (cobalt face) or multiplier (vermilion face). When it lands in a bin the drop pays chips × multiplier.',
  );
  item(
    'The drop meter',
    `Each drop’s meter is different. Stop on the gold notch (+1) for a crit: one more disc falls beside the first, and both score into the drop.${
      AIM.redZones.some((n) => n > 0) || AIM.endlessRedZones > 0
        ? ' Stop in a red zone and the disc is a negadisc: solid black, it dives straight into the twist, comes back in through the far rail and plays on, and everything it would have paid comes off the round score.'
        : ''
    }`,
  );
  item(
    'The half-twist',
    `The board is a Möbius band. A disc that leaves through a side rail rides the band round the back and comes in through the opposite rail with its other face up: +${SEAM_CROSSING.chips} chips and +${formatMilli(SEAM_CROSSING.multMilli)} multiplier. Cobalt discs fall; vermilion discs rise into the top bins.`,
  );
  item(
    'Rounds',
    `A ${RUN_NAME} is ${ROUNDS.length} rounds with rising quotas and ${ECONOMY.dropsPerRound} drops each. Reach the quota to clear the round: you are paid ${money(ECONOMY.clearCash)} plus ${money(ECONOMY.cashPerUnusedDrop)} for every drop you did not need. Run out of drops and the run is lost.`,
  );
  item(
    'Workshop',
    `Between rounds, take one part from the draft for free, buy relics and the shop part, or reroll the shop for ${money(ECONOMY.rerollCost)}. Parts go on pegs; placing on an occupied peg replaces what was there. Undo works until you reroll or start the round.`,
  );
  item(
    'Winning',
    `Clear round ${ROUNDS.length}, the ${ROUNDS[ROUNDS.length - 1]!.name}, to unlock Endless. Each Endless quota is 2.15× the last.`,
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
  text.append(name, el('p', '', item.summary));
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
    text.append(el('div', 'codex-name', hazard.name), el('p', '', hazard.summary));
    row.append(gem, text);
    list.append(row);
  }
  wrap.append(list);
  return wrap;
}

function roundsSection(): HTMLElement {
  const list = el('ol', 'round-list');
  ROUNDS.forEach((round) => {
    const item = el('li', 'round-item');
    const head = el('div', 'codex-name');
    head.append(el('span', '', round.name), el('span', 'codex-price', score(round.quota)));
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
    `A drop pays its score × the chip's value ÷ ${MINT.pointsPerBrass}, doubled if the chip crossed the seam. Brass buys chips, rack slots, a faster hopper, Polish and Night shift. Clearing rounds in a run pays seals. Open the seal shop in the Mint to buy disc stamps, finishes or two hours of double discs.`,
  );
  item(
    'Merging',
    `Drag a chip onto another of the same tier, or tap one and then the other, to mint one of the next tier, worth three times as much. ${TIERS.map((tier) => tier.name).join(' → ')}.`,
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
  onTutorial(): void;
  onHelp(): void;
  onSettings(): void;
  onRecords(): void;
  onTitle(): void;
}

/** Behind the Mint's menu button: everything the title screen no longer carries. */
export function mintMenuBody(handlers: MintMenuHandlers): HTMLElement {
  const body = el('div', 'modal-body mint-menu-list');
  const tutorial = button('Tutorial', 'btn btn-wide', () => handlers.onTutorial());
  tutorial.dataset.autofocus = '';
  body.append(
    tutorial,
    button('How to play', 'btn btn-wide', () => handlers.onHelp()),
    button('Settings', 'btn btn-wide', () => handlers.onSettings()),
    button('Records', 'btn btn-wide', () => handlers.onRecords()),
    button('Title screen', 'btn btn-wide', () => handlers.onTitle()),
  );
  return body;
}

export interface PauseInfo {
  readonly round: string;
  readonly quotaPct: number;
  readonly cash: number;
  readonly seals: number;
  readonly seed: number;
  readonly speed: number;
  readonly sound: boolean;
}

export interface PauseHandlers {
  onResume(): void;
  onTutorial(): void;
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

  const meta = el('p', 'pause-summary', `${info.round} · seed ${info.seed}`);

  // 3-stat run telemetry grid: Quota %, Cash, and Seals banked this run.
  const telemetry = el('div', 'pause-stats');
  const tile = (label: string, value: string, tone = ''): HTMLElement => {
    const cell = el('div', tone ? `pause-stat ${tone}` : 'pause-stat');
    cell.append(el('span', 'pause-stat-label', label), el('strong', 'pause-stat-value', value));
    return cell;
  };
  telemetry.append(
    tile('Quota', `${info.quotaPct}%`),
    tile('Cash', money(info.cash), 'is-cash'),
    tile('Seals', info.seals > 0 ? `+${info.seals}` : '0', 'is-seals'),
  );

  // Instant utility toggles directly inside Pause (zero extra modal hops).
  const toggles = el('div', 'pause-toggles');
  const speedVal = el('strong', 'pause-toggle-val', `${info.speed}×`);
  const speedBtn = button('', 'btn pause-toggle', () => {
    const next = handlers.onToggleSpeed();
    speedVal.textContent = `${next}×`;
    speedBtn.classList.toggle('is-on', next > 1);
  });
  speedBtn.classList.toggle('is-on', info.speed > 1);
  speedBtn.append(el('span', '', 'Speed'), speedVal);

  const soundVal = el('strong', 'pause-toggle-val', info.sound ? 'On' : 'Off');
  const soundBtn = button('', 'btn pause-toggle', () => {
    const on = handlers.onToggleSound();
    soundVal.textContent = on ? 'On' : 'Off';
    soundBtn.classList.toggle('is-on', on);
  });
  soundBtn.classList.toggle('is-on', info.sound);
  soundBtn.append(el('span', '', 'Sound'), soundVal);
  toggles.append(speedBtn, soundBtn);

  const resume = button('Resume Run', 'btn pause-resume twist btn-wide', () => handlers.onResume());
  resume.dataset.autofocus = '';

  const row = el('div', 'modal-actions');
  row.append(
    button('Tutorial', 'btn', () => handlers.onTutorial()),
    button('Tutorial', 'btn', () => handlers.onTutorial()),
    button('How to play', 'btn', () => handlers.onHelp()),
    button('Settings', 'btn', () => handlers.onSettings()),
  );

  const foot = el('div', 'pause-foot');
  foot.append(
    button('Save to Mint', 'btn pause-save', () => handlers.onMenu()),
    button('Abandon', 'btn pause-abandon', () => handlers.onAbandon()),
  );

  body.append(meta, telemetry, toggles, resume, row, foot);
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
  body.append(el('p', 'end-headline', model.headline), el('p', 'end-detail', model.detail));
  body.append(statGrid(model.stats));
  if (model.hint) {
    const hint = el('p', 'end-hint');
    hint.append(el('strong', '', 'Tip '), model.hint);
    body.append(hint);
  }
  const actions = el('div', 'modal-actions end-actions');
  if (model.canEndless) {
    const endless = button('Continue into Endless', 'btn btn-primary btn-wide', () =>
      handlers.onEndless(),
    );
    endless.dataset.autofocus = '';
    actions.append(endless);
  }
  const fresh = button('New run', model.canEndless ? 'btn' : 'btn btn-primary', () =>
    handlers.onNewContract(),
  );
  if (!model.canEndless) fresh.dataset.autofocus = '';
  actions.append(
    fresh,
    button('Back to the Mint', 'btn', () => handlers.onMenu()),
  );
  body.append(actions);
  return body;
}

export interface ContractChoiceHandlers {
  onContinue(): void;
  onNewContract(): void;
}

/**
 * Starting a Contract from the Mint. `saved` summarises the Contract that can be continued, or
 * is null. Contracts and the Mint keep separate books: brass never buys Contract power.
 */
export function contractBody(saved: string | null, handlers: ContractChoiceHandlers): HTMLElement {
  const body = el('div', 'modal-body contract-choice');
  body.append(
    el(
      'p',
      'confirm-text',
      `Clear ${ROUNDS.length} rounds to unlock Endless. Each cleared quota earns seals for the Mint’s seal shop. Round 1 pays 2 seals, rising to 10 per clear.`,
    ),
  );
  const actions = el('div', 'contract-actions');
  if (saved) {
    const resume = button('', 'btn btn-primary btn-wide contract-continue', () =>
      handlers.onContinue(),
    );
    resume.append(el('span', '', 'Continue'), el('small', 'contract-saved', saved));
    resume.dataset.autofocus = '';
    actions.append(resume);
  }
  const fresh = button('New run', saved ? 'btn btn-wide' : 'btn btn-primary btn-wide', () =>
    handlers.onNewContract(),
  );
  if (!saved) fresh.dataset.autofocus = '';
  actions.append(fresh);
  body.append(actions);
  return body;
}
