import {
  ALL_RELIC_IDS,
  VISITORS,
  MACHINES,
  PLANS,
  DRAWING,
  HARD_CLOSING_COLUMNS,
  BETA_ALL_UNLOCKED,
  CARD_UNLOCKS,
  DISCS,
  DISC_IDS,
  itemRarity,
  RARITY_LABEL,
  stageQuota,
  HAZARD_IDS,
  HAZARD_PLAN,
  HAZARDS,
  MINT,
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
  type HazardId,
} from '../core/index.ts';
import { DROP_SPEEDS } from '../app/settings.ts';
import { itemArt, type WorkshopItem } from './workshopArt.ts';
import { button, el, money, score } from './dom.ts';
import { createPlonkWordmark } from './menu.ts';
import { mobileFullscreenSetting } from './mobileFullscreen.ts';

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
    ...mobileFullscreenSetting(),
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
      'Feel peg taps, seam crossings and catcher impacts on supported devices',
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
  item(
    'Drop',
    'Press Drop, Space, or tap the board. Hit the gold notch to launch from both ends at the same spot.',
  );
  item('Flip', 'Blue falls. Red rises. Cross a side rail to switch faces.');
  item(
    'Score',
    'Blue peg hits add PLONKS. Red hits add multiplier. The drop pays PLONKS × multiplier. Each multiplier slab pays its printed factor on the first landing per drop, then +0.50 mult on each repeat.',
  );
  item(
    'Rounds',
    `Clear Preview, Gala and Closing with 2, 3 and 4 drops respectively. Each stage starts at zero. Each starting socket above the starter board adds 15% to all targets, up to 4×. Beat round ${ROUNDS.length} to unlock Endless.`,
  );
  item(
    'Flip loops',
    `After ${RESOLUTION.rapidFlipCount} flips in ${RESOLUTION.rapidFlipSeconds} seconds or ${RESOLUTION.maxFlipsPerDisc} total, the PLONK keeps its face and bounces off the rails. Gates count toward the limit. Pegs still score.`,
  );
  item(
    'Workshop',
    'After Closing, open the free Peg Pack and keep one of its three pegs. Buy as many Relic Packs, PLONK Packs and single cards as your cash allows; each pack shows three cards and you keep one. A reroll restocks the shelf and paid packs. You may reroll the free pack’s choices until you take a peg.',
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

function buildIndexCard(entry: IndexEntry, number: number): HTMLElement {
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
    unlockHead.append(el('span', 'catalog-badge is-base', 'Base Card'));
  } else {
    unlockHead.append(
      el('span', 'catalog-badge is-req', 'Unlock'),
      ...(BETA_ALL_UNLOCKED ? [el('span', 'catalog-badge is-beta', 'Beta · Open')] : []),
    );
  }
  footer.append(unlockHead, el('p', 'catalog-req-text', unlock.requirement));

  card.append(top, stage, body, footer);
  return card;
}

function catalogSection(entries: readonly IndexEntry[], intro?: string): HTMLElement {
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

  const summaryBar = el('div', 'catalog-summary-bar');
  summaryBar.append(
    el(
      'span',
      'catalog-count',
      `${sorted.length} / ${sorted.length} Unlocked${BETA_ALL_UNLOCKED ? ' · Beta Mode (All Active)' : ''}`,
    ),
    el('span', 'catalog-base-count', `${baseCount} Base · ${sorted.length - baseCount} Unlockable`),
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
    grid.replaceChildren(...visible.map(({ entry, num }) => buildIndexCard(entry, num)));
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

function houseSection(): HTMLElement {
  const section = el('div', 'help-rules');
  function item(name: string, text: string) {
    const block = el('div', 'help-item');
    block.append(el('h3', '', name), el('p', '', text));
    section.append(block);
  }
  item(
    'The House Always Wins',
    'A visitor joins rounds 4 and 8, then every fifth round starting at 13. Tap the lower left badge before a drop to inspect the rule.',
  );
  for (const v of Object.values(VISITORS)) item(v.name, v.text);
  item('Moving hazards', 'One device runs during Gala and Closing from round 3 onward.');
  for (const v of Object.values(MACHINES)) item(v.name, v.text);
  return section;
}

function plansSection(): HTMLElement {
  const section = el('div', 'help-rules');
  section.append(
    el(
      'p',
      'codex-intro',
      `Choose Constructions in the Workshop. Join two pegs and preview the path. Fit up to ${DRAWING.slots} for ${DRAWING.life} drops each. Each chip can ride a path once.`,
    ),
  );
  for (const plan of Object.values(PLANS)) {
    const block = el('div', 'help-item');
    block.append(el('h3', '', plan.name + ' · ' + money(plan.price)), el('p', '', plan.text));
    section.append(block);
  }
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
    'PLONKS in the rack drop on their own, down the chute you choose. Tap the board, press Space or Drop to release the next one now. A PLONK comes back to the rack when it lands.',
  );
  item(
    'Brass',
    `A drop pays its score × the PLONK's value ÷ ${MINT.pointsPerBrass}, doubled if the PLONK crossed the seam. Brass buys PLONKS, rack slots, a faster hopper, Polish and Night shift. Clearing rounds in a run pays seals. Open the Avante Garde Carde Shoppe in the Mint to unseal Peg Packs, buy PLONK stamps, finishes or a two-hour Double PLONKS or 4× Brass boost.`,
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
        label: 'Index',
        build: () =>
          catalogSection(
            [...allPartEntries(), ...allRelicEntries(), ...allDiscEntries(), ...allStampEntries()],
            'Complete Card Index. Every card is currently unlocked for beta testing; future progression uses the unlock conditions listed on each card.',
          ),
      },
      {
        label: 'PLONKS',
        build: () => catalogSection(allDiscEntries()),
      },
      {
        label: 'Parts',
        build: () => catalogSection(allPartEntries()),
      },
      {
        label: 'Motifs',
        build: () =>
          catalogSection(
            allStampEntries(),
            'Motif cards set a style of art or mathematics on a peg or a gallery card. Buy them in the workshop shop. One per peg; they stay when parts change, and sleep under a hazard.',
          ),
      },
      {
        label: 'Relics',
        build: () => catalogSection(allRelicEntries()),
      },
      { label: 'Hazards', build: () => hazardsSection(colours) },
      { label: 'Rounds', build: roundsSection },
      { label: 'House', build: houseSection },
      { label: 'Constructions', build: plansSection },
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

export function cardIndexBody(): HTMLElement {
  const body = el('div', 'modal-body help');
  body.append(
    tabs([
      {
        label: 'All Cards',
        build: () =>
          catalogSection(
            [...allPartEntries(), ...allRelicEntries(), ...allDiscEntries(), ...allStampEntries()],
            'Complete Card Index. Every card is currently unlocked for beta testing; future progression uses the unlock conditions listed on each card.',
          ),
      },
      { label: 'Parts', build: () => catalogSection(allPartEntries()) },
      { label: 'Relics', build: () => catalogSection(allRelicEntries()) },
      { label: 'Constructions', build: plansSection },
      { label: 'PLONKS', build: () => catalogSection(allDiscEntries()) },
      {
        label: 'Motifs',
        build: () =>
          catalogSection(
            allStampEntries(),
            'Motif cards set a style of art or mathematics on a peg or a gallery card. Buy them in the workshop shop. One per peg; they stay when parts change, and sleep under a hazard.',
          ),
      },
    ]),
  );
  return body;
}

export function recordsBody(rows: readonly StatRow[], onIndex?: () => void): HTMLElement {
  const body = el('div', 'modal-body');
  body.append(statGrid(rows));
  if (onIndex) body.append(button('Card Index', 'btn btn-wide', onIndex));
  body.append(el('p', 'setting-note', 'Records are kept on this device.'));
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
export function mintMenuBody(stats: readonly StatRow[], handlers: MintMenuHandlers): HTMLElement {
  const body = el('div', 'modal-body pause');
  const resume = button('Resume', 'btn btn-primary btn-wide', handlers.onResume);
  resume.dataset.autofocus = '';
  const links = el('div', 'pause-links');
  links.append(
    button('Settings', 'btn', handlers.onSettings),
    button('Records', 'btn', handlers.onRecords),
  );
  const indexBtn = button('Card Index', 'btn btn-wide', handlers.onIndex);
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
    button('Card Index', 'btn', handlers.onIndex),
    button('Save to Mint', 'btn', handlers.onMenu),
  );
  const details = pauseDetails('Run details');
  details.append(
    statGrid([
      { label: 'Cash', value: money(info.cash) },
      { label: 'Seals', value: String(info.seals) },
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
    button('Abandon run', 'btn pause-abandon', handlers.onAbandon),
  );
  details.append(more);
  body.append(el('p', 'end-detail', info.round), resume, toggles, details);
  return body;
}

export interface EndModel {
  readonly won: boolean;
  readonly headline: string;
  readonly detail: string;
  readonly stats: readonly StatRow[];
  readonly hint: string | null;
  readonly canEndless: boolean;
  readonly hardClosing?: boolean;
}

export interface EndHandlers {
  onEndless(): void;
  onNewContract(): void;
  onMenu(): void;
}

export function endBody(model: EndModel, handlers: EndHandlers): HTMLElement {
  const body = el('div', `modal-body end end-${model.won ? 'won' : 'lost'}`);
  body.append(el('p', 'end-detail', model.detail));
  body.append(statGrid(model.won ? model.stats : model.stats.slice(0, 1)));
  const actions = el('div', 'modal-actions end-actions');
  if (model.canEndless) {
    const endless = button('Continue to Endless', 'btn pause-resume btn-wide', () =>
      handlers.onEndless(),
    );
    endless.dataset.autofocus = '';
    actions.append(endless);
  }
  const fresh = button(
    model.hardClosing ? 'New Hard Closing' : 'New Game',
    model.canEndless ? 'btn pause-chip' : 'btn btn-primary',
    () => handlers.onNewContract(),
  );
  if (!model.canEndless) fresh.dataset.autofocus = '';
  actions.append(
    fresh,
    button('Mint', model.won ? 'btn pause-chip' : 'btn', () => handlers.onMenu()),
  );
  body.append(actions);
  if (!model.won) {
    const details = el('details', 'end-breakdown');
    const summary = el('summary', '', 'Run details');
    summary.tabIndex = 0;
    details.append(summary, statGrid(model.stats.slice(1)));
    if (model.hint) details.append(el('p', 'end-detail', model.hint));
    body.append(details);
  }
  return body;
}

export interface ContractChoiceHandlers {
  onContinue(): void;
  onNewContract(hardClosing: boolean): void;
}

export function contractBody(saved: string | null, handlers: ContractChoiceHandlers): HTMLElement {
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
        document.body.dataset.motion === 'reduced' ||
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
  const fresh = button('Standard', 'btn contract-btn-standard btn-wide', () =>
    handlers.onNewContract(false),
  );
  if (!saved) {
    fresh.dataset.autofocus = '';
  }
  const hard = button('Hard Closing', 'btn contract-btn-hard btn-wide', () =>
    handlers.onNewContract(true),
  );
  hard.append(
    el(
      'small',
      'contract-progress',
      `Final stage · Meet the goal and light ${HARD_CLOSING_COLUMNS} columns`,
    ),
  );
  actions.append(fresh, hard);

  body.append(stage, actions);
  return body;
}
