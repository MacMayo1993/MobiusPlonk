import {
  ALL_RELIC_IDS,
  VISITORS,
  CARD_UNLOCKS,
  DISCS,
  DISC_IDS,
  itemRarity,
  RARITY_LABEL,
  stageQuota,
  HAZARD_PLAN,
  LADDER_RULES,
  HAZARDS,
  MINT,
  MAX_TILT,
  TIERS,
  PART_IDS,
  RESOLUTION,
  PARTS,
  RELICS,
  STAMP_IDS,
  CARD_STAMP_EFFECT,
  STAMPS,
  ROUNDS,
  type CardRarity,
  type CollectibleId,
  type HazardId,
} from '../core/index.ts';
import { cardName } from '../app/unlocks.ts';
import { DROP_SPEEDS, type Settings, type SteeringMode } from '../app/settings.ts';
import { itemArt, type WorkshopItem } from './workshopArt.ts';
import { runPicker, type RunChoice } from './runPicker.ts';
import type { LadderMarks } from '../app/ladder.ts';
import { button, el, money, score } from './dom.ts';
import { createPlonkWordmark } from './menu.ts';
import { mobileFullscreenSetting } from './mobileFullscreen.ts';
import { GOLD_INKS, middle, PLONK_INKS, rays, shower } from './sparkle.ts';

/** Bodies for the dialogs: settings, help and codex, records, pause, and the end of a Contract. */

export type SettingsView = Settings;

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
  text.append(el('span', 'setting-name', label));
  row.title = detail;
  const input = el('input', 'switch');
  input.type = 'checkbox';
  input.checked = on;
  input.setAttribute('role', 'switch');
  input.setAttribute('aria-description', detail);
  input.addEventListener('change', () => onChange(input.checked));
  row.append(text, input);
  return row;
}

export function settingsBody(
  current: SettingsView,
  onChange: (next: SettingsView) => void,
  controls: {
    select(mode: SteeringMode, gesture: boolean): Promise<void>;
    recenter(): void;
    observe(fn: (text: string, force?: number) => void): void;
  },
): HTMLElement {
  let settings = current;
  const set = (patch: Partial<SettingsView>): void => {
    settings = { ...settings, ...patch };
    onChange(settings);
  };
  const body = el('div', 'modal-body settings');
  const status = el('p', 'setting-note');
  status.setAttribute('role', 'status');
  const center = button('Recenter', 'segment', controls.recenter);
  const gauge = el('span', 'meter-balance');
  gauge.setAttribute('role', 'meter');
  gauge.setAttribute('aria-label', 'Live tilt');
  gauge.setAttribute('aria-valuemin', String(-MAX_TILT));
  gauge.setAttribute('aria-valuemax', String(MAX_TILT));
  gauge.append(el('i', 'balance-bead'));
  const help = el('div', 'steering-help');
  const calibration = el('div', 'steering-calibration');
  calibration.append(gauge, center);
  help.append(status, calibration);
  controls.observe((text, force) => {
    if (text !== status.textContent) status.textContent = text;
    calibration.hidden = force === undefined;
    if (force === undefined || gauge.getAttribute('aria-valuenow') === String(force)) return;
    gauge.setAttribute('aria-valuenow', String(force));
    gauge.setAttribute(
      'aria-valuetext',
      force === 0
        ? 'Centered'
        : Math.abs(force) / 10 + '% gravity ' + (force < 0 ? 'left' : 'right'),
    );
    gauge.style.setProperty('--pull', (force / MAX_TILT).toFixed(3));
  });
  const steering = segmented<SteeringMode>(
    'Steering',
    [
      { value: 'off', label: 'Off' },
      { value: 'touch', label: 'Touch' },
      { value: 'tilt', label: 'Tilt' },
    ],
    current.steering,
    (mode) => {
      void controls.select(mode, true);
      set({ steering: mode });
    },
  );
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
    ...mobileFullscreenSetting(),
    segmented(
      'Drop speed',
      DROP_SPEEDS.map((value) => ({ value, label: `${value}×` })),
      current.speed,
      (speed) => set({ speed }),
    ),
    toggle(
      'Full results page',
      'Stop on the results after every drop. Off, you aim again at once',
      current.fullResults,
      (fullResults) => set({ fullResults }),
    ),
    steering,
    help,
    toggle(
      'Sound',
      'Synthesised plucks, seam chimes and the ticket punch',
      current.sound,
      (sound) => set({ sound }),
    ),
    toggle(
      'Music',
      'A quiet bed under each drop that builds as you near the goal',
      current.music,
      (music) => set({ music }),
    ),
    volumeRow,
    toggle(
      'Vibration',
      'Feel peg taps, seam crossings and catcher impacts on supported devices',
      current.haptics,
      (haptics) => set({ haptics }),
    ),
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
      'Reduced motion keeps the camera still and skips rides, sparks and slow motion.',
    ),
    toggle(
      'Screen flashes',
      'Colour washes when a PLONK crosses the seam',
      current.flashes,
      (flashes) => set({ flashes }),
    ),
    toggle('Score popups', 'PLONKS rising from pegs and bins', current.popups, (popups) =>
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
  item('Drop', 'Tap the board, press Drop or hit Space. The gold notch launches from both ends.');
  item('Flip', 'Blue falls. Red rises. Cross a side rail to switch faces.');
  item(
    'Score',
    'Each PLONK starts at 8 × 1 and keeps its points (blue) and mult (red) across flips. Catchers multiply each PLONK separately. Drop bonuses apply to the sum.',
  );
  item(
    'Steering',
    'Hold either side of the board while a Contract drop falls, or use the arrow keys. Settings can switch to Tilt or turn steering off. The blue level shows your pull. Skip finishes with no more steering.',
  );
  item(
    'Levels',
    `Preview gives you 2 drops, Gala 3 and Closing 4. Scores reset each round. A starting Mint peg raises goals by 15%, a pair by 30%. Clear level ${ROUNDS.length} for Endless.`,
  );
  item(
    'Flip loops',
    `After ${RESOLUTION.rapidFlipCount} flips in ${RESOLUTION.rapidFlipSeconds} seconds or ${RESOLUTION.maxFlipsPerDisc} total, the PLONK keeps its face and bounces off the rails. Gates count toward the limit. Pegs still score.`,
  );
  item(
    'Workshop',
    'After Closing, claim one free Peg Pack. Keep one of three cards per pack. Rerolls refresh the shelf, paid packs and any unclaimed free pack.',
  );
  const keys = el('div', 'help-item');
  keys.append(el('h3', '', 'Keys'));
  const list = el('dl', 'keys');
  for (const [key, what] of [
    ['Space', 'Drop from the meter, or skip to the result'],
    ['← →', 'Steer during a drop when enabled, or choose a socket while placing'],
    ['Enter', 'Place the part on the chosen socket'],
    ['Esc', 'Pause, or cancel a placement'],
    ['Tap', 'Turn a Vane Magnet 45° between drops or in the workshop'],
  ] as const) {
    list.append(el('dt', '', key), el('dd', '', what));
  }
  keys.append(list);
  section.append(keys);
  return section;
}

const RARITY_ORDER: Readonly<Record<CardRarity, number>> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
};

interface IndexEntry {
  readonly id: WorkshopItem;
  readonly kind: 'part' | 'relic' | 'disc' | 'stamp';
  readonly kindLabel: string;
  readonly name: string;
  readonly summary: string;
  readonly price: number;
  readonly rarity: CardRarity;
}

function buildIndexCard(
  entry: IndexEntry,
  number: number,
  locked: ReadonlySet<CollectibleId>,
): HTMLElement {
  const unlock = CARD_UNLOCKS[entry.id];
  const card = el('article', `catalog-card kind-${entry.kind} rarity-${entry.rarity}`);
  if (entry.kind === 'part') card.dataset.part = entry.id;
  if (unlock.starter) card.classList.add('is-starter');

  const top = el('div', 'catalog-card-top');
  top.append(
    el('span', 'catalog-num', `#${String(number).padStart(2, '0')}`),
    el('span', `catalog-rarity rarity-${entry.rarity}`, RARITY_LABEL[entry.rarity]),
    el('span', 'catalog-price', money(entry.price)),
  );

  const stage = el('div', 'catalog-art-stage');
  stage.append(itemArt(entry.id), el('span', 'catalog-kind', entry.kindLabel));

  const body = el('div', 'catalog-body');
  body.append(el('h4', 'catalog-name', entry.name), el('p', 'catalog-desc', entry.summary));

  const footer = el('div', 'catalog-unlock');
  const unlockHead = el('div', 'catalog-unlock-head');
  if (unlock.starter) {
    footer.append(el('span', 'catalog-badge is-base', 'Base card'));
  } else {
    unlockHead.append(
      el(
        'span',
        `catalog-badge ${unlock.earn && !locked.has(entry.id) ? 'is-base' : 'is-req'}`,
        !unlock.earn ? 'Open · Future unlock' : locked.has(entry.id) ? 'Locked' : 'Earned',
      ),
    );
    footer.append(unlockHead, el('p', 'catalog-req-text', unlock.requirement));
  }

  card.append(top, stage, body, footer);
  return card;
}

function catalogSection(
  entries: readonly IndexEntry[],
  locked: ReadonlySet<CollectibleId>,
  intro?: string,
): HTMLElement {
  const sorted = [...entries].sort((a, b) => {
    const aBase = CARD_UNLOCKS[a.id].starter ? 0 : 1;
    const bBase = CARD_UNLOCKS[b.id].starter ? 0 : 1;
    if (aBase !== bBase) return aBase - bBase;
    const rDiff = RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity];
    if (rDiff !== 0) return rDiff;
    return a.name.localeCompare(b.name);
  });

  const wrap = el('div', 'catalog-collection');
  const baseCount = sorted.filter((e) => CARD_UNLOCKS[e.id].starter).length;

  const lockedCount = sorted.filter((e) => locked.has(e.id)).length;

  const summaryBar = el('div', 'catalog-summary-bar');
  summaryBar.append(
    el('span', 'catalog-count', `${sorted.length} cards`),
    el('span', 'catalog-base-count', lockedCount ? `${lockedCount} still to earn` : 'All open'),
  );
  wrap.append(summaryBar);
  if (intro) wrap.append(el('p', 'codex-intro', intro));

  const presentRarities = new Set(sorted.map((e) => e.rarity));
  const filters: { key: 'all' | 'base' | CardRarity; label: string }[] = [
    { key: 'all', label: `All (${sorted.length})` },
    ...(baseCount > 0 ? [{ key: 'base' as const, label: `Base (${baseCount})` }] : []),
    ...(['common', 'uncommon', 'rare', 'epic', 'legendary'] as const)
      .filter((r) => presentRarities.has(r))
      .map((r) => ({
        key: r,
        label: `${RARITY_LABEL[r]} (${sorted.filter((e) => e.rarity === r).length})`,
      })),
  ];

  const filterBar = el('div', 'catalog-filters');
  const grid = el('div', 'catalog-grid');

  const render = (active: 'all' | 'base' | CardRarity): void => {
    filterBar.querySelectorAll('.catalog-filter').forEach((node) => {
      node.classList.toggle('is-active', (node as HTMLElement).dataset.filter === active);
    });
    const visible = sorted
      .map((entry, idx) => ({ entry, num: idx + 1 }))
      .filter(({ entry }) =>
        active === 'all'
          ? true
          : active === 'base'
            ? Boolean(CARD_UNLOCKS[entry.id].starter)
            : entry.rarity === active,
      );
    grid.replaceChildren(...visible.map(({ entry, num }) => buildIndexCard(entry, num, locked)));
  };

  for (const f of filters) {
    const btn = button(
      f.label,
      `catalog-filter${f.key !== 'all' && f.key !== 'base' ? ` rarity-${f.key}` : ''}`,
      () => render(f.key),
    );
    btn.dataset.filter = f.key;
    filterBar.append(btn);
  }

  wrap.append(filterBar, grid);
  render('all');
  return wrap;
}

function allPartEntries(): IndexEntry[] {
  return PART_IDS.map((id) => ({
    id,
    kind: 'part',
    kindLabel: 'Peg',
    name: PARTS[id].name,
    summary: PARTS[id].summary,
    price: PARTS[id].price,
    rarity: itemRarity('part', id),
  }));
}

function allRelicEntries(): IndexEntry[] {
  return ALL_RELIC_IDS.map((id) => ({
    id,
    kind: 'relic',
    kindLabel: itemRarity('relic', id) === 'legendary' ? 'Savant' : 'Relic',
    name: RELICS[id].name,
    summary: RELICS[id].summary,
    price: RELICS[id].price,
    rarity: itemRarity('relic', id),
  }));
}

function allDiscEntries(): IndexEntry[] {
  return DISC_IDS.map((id) => ({
    id,
    kind: 'disc',
    kindLabel: 'PLONK',
    name: DISCS[id].name,
    summary: DISCS[id].summary,
    price: DISCS[id].price,
    rarity: itemRarity('disc', id),
  }));
}

function allStampEntries(): IndexEntry[] {
  return STAMP_IDS.map((id) => ({
    id,
    kind: 'stamp',
    kindLabel: 'Motif',
    name: STAMPS[id].name,
    summary:
      id === 'nonEuclidean'
        ? CARD_STAMP_EFFECT[id]
        : `Peg: ${STAMPS[id].summary} Card: ${CARD_STAMP_EFFECT[id]}`,
    price: STAMPS[id].price,
    rarity: itemRarity('stamp', id),
  }));
}

function hazardsSection(colours: CodexColours): HTMLElement {
  const wrap = el('div', 'codex-wrap');
  wrap.append(
    el(
      'p',
      'codex-intro',
      `Level 1 is clear. Each level adds one hazard in the order below. Endless keeps all ${HAZARD_PLAN.endless}. From difficulty step ${LADDER_RULES.hazards.from}, each arrives one level sooner. Check See board before buying. A part in a planned spot moves that hazard to a nearby open peg.`,
    ),
  );
  const list = el('div', 'codex');
  for (const [index, { hazard: id }] of HAZARD_PLAN.sequence.entries()) {
    const hazard = HAZARDS[id];
    const row = el('div', 'codex-row');
    const gem = el('span', 'codex-gem codex-hazard');
    gem.style.setProperty('--part', colours.hazard(id));
    const text = el('div', 'codex-text');
    text.append(
      el('div', 'codex-name', `Level ${index + 2} · ${hazard.name}`),
      el('p', 'item-description', hazard.summary),
    );
    row.append(gem, text);
    list.append(row);
  }
  wrap.append(list);
  return wrap;
}

function houseSection(): HTMLElement {
  const section = el('div', 'help-rules');
  function item(name: string, text: string) {
    const block = el('div', 'help-item');
    block.append(el('h3', '', name), el('p', '', text));
    section.append(block);
  }
  item(
    'The House Always Wins',
    'Visitors arrive at levels 4 and 8, then every fifth level starting at 13. Tap the lower left badge before a drop to inspect the rule.',
  );
  for (const v of Object.values(VISITORS)) item(v.name, v.text);
  return section;
}

function roundsSection(): HTMLElement {
  const list = el('ol', 'round-list');
  list.setAttribute('aria-label', 'Base quotas for Preview, Gala and Closing');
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
    'Choose a chute for automatic drops. Tap the board, Space or Drop to launch early. PLONKS return to the rack on landing.',
  );
  item(
    'Brass',
    `Score × PLONK value ÷ ${MINT.pointsPerBrass}. Crossing the seam doubles the payout. Spend brass on PLONKS and Mint upgrades.`,
  );
  item(
    'Seals',
    `Clear levels to earn seals. The Shoppe sells Peg Packs, stamps, finishes and two-hour boosts (Double PLONKS or 4× Brass).`,
  );
  item(
    'Merging',
    `Pay brass to merge two matching PLONKS. The Merge button shows the fee for the pair. Drag one onto the other, tap both, or use Merge. The new PLONK is worth three times as much. ${TIERS.map((tier) => tier.name).join(' → ')}.`,
  );
  item(
    'Levels',
    `All the brass you mint raises the Mint's level. Each level adds ${MINT.levelBonusMilli / 10}% to every drop and opens a new tier or upgrade.`,
  );
  item(
    'While you are away',
    `Outside the Mint, the hopper runs at ${MINT.away.efficiencyMilli / 10}% for up to ${MINT.away.capHours} hours. Each Night shift level adds an hour.`,
  );
  return section;
}

/** `locked` holds the cards still to earn. */
export function helpBody(colours: CodexColours, locked: ReadonlySet<CollectibleId>): HTMLElement {
  const body = el('div', 'modal-body help');
  body.append(
    tabs([
      { label: 'Rules', build: rulesSection },
      { label: 'Mint', build: mintSection },
      {
        label: 'Index',
        build: () =>
          catalogSection(
            [...allPartEntries(), ...allRelicEntries(), ...allDiscEntries(), ...allStampEntries()],
            locked,
          ),
      },
      {
        label: 'PLONKS',
        build: () => catalogSection(allDiscEntries(), locked),
      },
      {
        label: 'Parts',
        build: () => catalogSection(allPartEntries(), locked),
      },
      {
        label: 'Motifs',
        build: () =>
          catalogSection(
            allStampEntries(),
            locked,
            'Buy motifs for pegs or gallery cards in the workshop. One per peg. They survive part swaps and pause under hazards.',
          ),
      },
      {
        label: 'Relics',
        build: () => catalogSection(allRelicEntries(), locked),
      },
      { label: 'Hazards', build: () => hazardsSection(colours) },
      { label: 'Levels', build: roundsSection },
      { label: 'House', build: houseSection },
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

/** The Card Index button says how many cards are waiting to be looked at. */
function indexButton(className: string, news: number, onIndex: () => void): HTMLButtonElement {
  return button(`Card Index${news ? ` · ${news} new` : ''}`, className, onIndex);
}

export function recordsBody(rows: readonly StatRow[], news = 0, onIndex?: () => void): HTMLElement {
  const body = el('div', 'modal-body');
  body.append(statGrid(rows));
  if (onIndex) body.append(indexButton('btn btn-wide', news, onIndex));
  body.append(el('p', 'setting-note', 'Saved on this device.'));
  return body;
}

export interface MintMenuHandlers {
  onResume(): void;
  onTutorial(): void;
  onHelp(): void;
  onSettings(): void;
  onRecords(): void;
  onIndex(): void;
  onTitle(): void;
}

function pauseDetails(label: string): HTMLDetailsElement {
  const details = el('details', 'pause-details');
  const summary = el('summary', '', label);
  summary.tabIndex = 0;
  details.append(summary);
  return details;
}

/** Behind the Mint's menu button: everything the title screen no longer carries. */
export function mintMenuBody(
  stats: readonly StatRow[],
  news: number,
  handlers: MintMenuHandlers,
): HTMLElement {
  const body = el('div', 'modal-body pause');
  const resume = button('Resume', 'btn btn-primary btn-wide', handlers.onResume);
  resume.dataset.autofocus = '';
  const links = el('div', 'pause-links');
  links.append(
    button('Settings', 'btn', handlers.onSettings),
    button('Records', 'btn', handlers.onRecords),
  );
  const indexBtn = indexButton('btn btn-wide', news, handlers.onIndex);
  const details = pauseDetails('Mint details');
  details.append(statGrid(stats));
  const more = el('div', 'pause-links');
  more.append(
    button('Tutorial Book', 'btn', handlers.onTutorial),
    button('How to play', 'btn', handlers.onHelp),
    button('Title screen', 'btn', handlers.onTitle),
  );
  details.append(more);
  body.append(resume, links, indexBtn, details);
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
  /** Cards collected since the player last looked. */
  readonly indexNews: number;
  /** The daily board saves itself and cannot be abandoned. */
  readonly daily: boolean;
}

export interface PauseHandlers {
  /** Shown and hidden by the caller: a new version can turn up while the sheet is open. */
  readonly update: HTMLElement;
  readonly onReceipt: (() => void) | null;
  readonly onRelics: (() => void) | null;
  onResume(): void;
  onToggleSpeed(): number;
  onToggleSound(): boolean;
  onTutorial(): void;
  onHelp(): void;
  onSettings(): void;
  onRecords(): void;
  onIndex(): void;
  onMenu(): void;
  onAbandon(): void;
}

export function pauseBody(info: PauseInfo, handlers: PauseHandlers): HTMLElement {
  const body = el('div', 'modal-body pause');

  const resume = button('Resume', 'btn btn-primary btn-wide', handlers.onResume);
  resume.dataset.autofocus = '';

  // Instant utility toggles directly inside Pause (zero extra modal hops).
  const toggles = el('div', 'pause-links');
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
    soundBtn.setAttribute('aria-pressed', String(on));
  });
  soundBtn.classList.toggle('is-on', info.sound);
  soundBtn.setAttribute('aria-pressed', String(info.sound));
  soundBtn.append(el('span', '', 'Sound'), soundVal);
  toggles.append(speedBtn, soundBtn);

  toggles.append(
    button('Settings', 'btn', handlers.onSettings),
    button('Records', 'btn', handlers.onRecords),
    indexButton('btn', info.indexNews, handlers.onIndex),
    button(info.daily ? 'Title screen' : 'Save to Mint', 'btn', handlers.onMenu),
  );
  const details = pauseDetails('Run details');
  details.append(
    statGrid([
      ...(info.daily
        ? []
        : [
            { label: 'Cash', value: money(info.cash) },
            { label: 'Seals', value: String(info.seals) },
          ]),
      { label: 'Seed', value: String(info.seed) },
    ]),
  );
  if (info.rule) details.append(el('p', 'pause-rule', info.rule));
  const more = el('div', 'pause-links');
  if (handlers.onRelics) more.append(button('Relics', 'btn', handlers.onRelics));
  if (handlers.onReceipt) more.append(button('Last receipt', 'btn', handlers.onReceipt));
  more.append(
    button('Tutorial Book', 'btn', handlers.onTutorial),
    button('How to play', 'btn', handlers.onHelp),
  );
  if (!info.daily) more.append(button('Abandon run', 'btn pause-abandon', handlers.onAbandon));
  details.append(more);
  body.append(el('p', 'end-detail', info.round), resume, handlers.update, toggles, details);
  return body;
}

export interface EndModel {
  readonly won: boolean;
  readonly headline: string;
  readonly detail: string;
  readonly stats: readonly StatRow[];
  /** What the last level's drops showed about this board. */
  readonly lesson?: string | null;
  readonly hint: string | null;
  readonly canEndless: boolean;
  /** After a win: the next step of this board's ladder, or that all of them are won. */
  readonly ladder?: { readonly rung: number | null; readonly text: string };
  /** Cards this run earned, or after a loss without any, the closest ones to earn. */
  readonly cards?: { readonly label: string; readonly ids: readonly CollectibleId[] };
}

export interface EndHandlers {
  print?: HTMLElement;
  onEndless(): void;
  onNewContract(): void;
  /** After a win: start again one step up the ladder. */
  onStep(rung: number): void;
  /** Start again on the same seed: the same bosses, hazards and offers. */
  onRetry(): void;
  onMenu(): void;
}

/** Two rows of cards, so a first win does not push the buttons off the page. */
const END_CARDS = 6;

/** The score of a won Contract lands in light and a throw of PLONKS. */
function celebrate(body: HTMLElement): void {
  const at = middle(body.isConnected ? body.querySelector('.stat-grid dd') : null);
  if (!at) return;
  rays(at.x, at.y, '#ffcf5c', 230, 1.4, true);
  const colours = [...PLONK_INKS, ...GOLD_INKS];
  shower({ ...at, count: 70, colours, shape: 'disc', speed: 560, wide: at.w / 3 });
}

export function endBody(model: EndModel, handlers: EndHandlers): HTMLElement {
  const body = el('div', `modal-body end end-${model.won ? 'won' : 'lost'}`);
  if (model.won) window.setTimeout(() => celebrate(body), 260);
  if (handlers.print) body.append(handlers.print);
  body.append(el('p', 'end-detail', model.detail));
  body.append(statGrid(model.stats.slice(0, 1)));
  if (!model.won && (model.lesson || model.hint)) {
    const lesson = el('div', 'end-lesson');
    if (model.lesson) lesson.append(el('p', '', model.lesson));
    if (model.hint) lesson.append(el('p', '', model.hint));
    body.append(lesson);
  }
  if (model.cards) {
    const cards = el('div', 'end-cards');
    cards.append(el('p', '', model.cards.label));
    const { ids } = model.cards;
    for (const id of ids.slice(0, END_CARDS)) {
      const card = el('span', 'end-card');
      card.append(itemArt(id), el('b', '', cardName(id)));
      cards.append(card);
    }
    if (ids.length > END_CARDS)
      cards.append(el('p', '', `and ${ids.length - END_CARDS} more in the Card Index`));
    body.append(cards);
  }
  const actions = el('div', 'modal-actions end-actions');
  if (model.canEndless) {
    body.append(
      el(
        'p',
        'end-detail',
        'Each five-level cycle offers a free upgrade, a Rare Peg Pack and a Savant choice. Seal rewards rise through cycle four.',
      ),
    );
    const endless = button('Continue to Endless', 'btn btn-primary btn-wide', () =>
      handlers.onEndless(),
    );
    endless.dataset.autofocus = '';
    actions.append(endless);
  }
  const fresh = button('New Game', model.canEndless ? 'btn' : 'btn btn-primary', () =>
    handlers.onNewContract(),
  );
  if (!model.canEndless) fresh.dataset.autofocus = '';
  const next = model.ladder?.rung;
  if (model.ladder) {
    const line = el('p', 'end-detail end-ladder');
    if (next) line.append(el('strong', '', 'Next: '), model.ladder.text);
    else line.textContent = model.ladder.text;
    body.append(line);
  }
  if (next) actions.append(button(`Play step ${next}`, 'btn', () => handlers.onStep(next)));
  actions.append(fresh);
  if (!model.won) actions.append(button('Retry seed', 'btn', () => handlers.onRetry()));
  actions.append(button('Mint', 'btn', () => handlers.onMenu()));
  body.append(actions);
  if (model.stats.length > 1) {
    const details = el('details', 'end-breakdown');
    const summary = el('summary', '', 'Run details');
    summary.tabIndex = 0;
    details.append(summary, statGrid(model.stats.slice(1)));
    body.append(details);
  }
  return body;
}

export interface ContractChoiceHandlers {
  onContinue(): void;
  onNewContract(choice: RunChoice): void;
}

/** `last` is the board and step last played; `marks` are the steps won. */
export function contractBody(
  saved: string | null,
  last: RunChoice,
  marks: LadderMarks,
  openAll: boolean,
  handlers: ContractChoiceHandlers,
): HTMLElement {
  const body = el('div', 'modal-body contract-body');

  // Centered title-screen PLÖNK wordmark with the spinning 3D chip and exact title shadows.
  const stage = el('div', 'contract-stage');
  const { logo } = createPlonkWordmark();
  stage.append(logo);

  const actions = el('div', 'contract-actions');
  const wirePortal = (btn: HTMLButtonElement) => {
    const reset = () => {
      btn.style.setProperty('--mx', '0');
      btn.style.setProperty('--my', '0');
      btn.style.setProperty('--px', '50%');
      btn.style.setProperty('--py', '50%');
    };
    btn.addEventListener('pointermove', (e) => {
      if (
        document.documentElement.dataset.motion === 'reduced' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      const r = btn.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      btn.style.setProperty('--mx', nx.toFixed(3));
      btn.style.setProperty('--my', ny.toFixed(3));
      btn.style.setProperty('--px', `${(((nx + 1) / 2) * 100).toFixed(1)}%`);
      btn.style.setProperty('--py', `${(((ny + 1) / 2) * 100).toFixed(1)}%`);
    });
    btn.addEventListener('pointerleave', reset);
    reset();
  };

  if (saved) {
    const resume = button('Continue', 'btn contract-btn-portal btn-wide', () =>
      handlers.onContinue(),
    );
    resume.append(el('small', 'contract-progress', saved));
    resume.dataset.autofocus = '';
    wirePortal(resume);
    actions.append(resume);
  }
  const picker = runPicker(last, marks, openAll, (choice) => handlers.onNewContract(choice));
  if (!saved) picker.play.dataset.autofocus = '';
  actions.append(...picker.nodes);

  body.append(stage, actions);
  return body;
}
