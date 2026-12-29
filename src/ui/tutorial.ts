import {
  DISC_IDS,
  DISCS,
  formatMilli,
  GALLERY_SLOTS,
  HARD_CLOSING_COLUMNS,
  HAZARD_IDS,
  HAZARDS,
  PAIR_IDS,
  PAIR_RULES,
  PART_IDS,
  PARTS,
  PLAIN_PEG,
  RELIC_IDS,
  RELICS,
  ROUNDS,
  SAVANT_IDS,
  SEAM_CROSSING,
  STAGES,
  STAMP_IDS,
  STAMPS,
  type HazardId,
  type RelicId,
} from '../core/index.ts';
import { bookMargin } from './bookMargin.ts';
import { guideCompass } from './propOne.ts';
import { button, el } from './dom.ts';
import { bookInk, printBookText, tutorialLettering, type BookText } from './narration.ts';
import { itemArt, type WorkshopItem } from './workshopArt.ts';

/**
 * Euclid's Elements · Book III — Field Guide.
 * An open two-page book spread whose left leaf cuts a recessed, transparent Magritte window
 * straight into the live 3D cabinet so every page — and every card and hazard —
 * plays as a living, looping Harry Potter-style illustration right inside the parchment folio.
 */

export interface TutorialColours {
  readonly hazard: (id: HazardId) => string;
}

export type TutorialItemKind = 'part' | 'relic' | 'disc' | 'stamp' | 'hazard';

export interface TutorialDemoInfo {
  readonly title: string;
  readonly subtitle: string;
}

export interface TutorialDemoHost {
  readonly board: HTMLElement;
  onIndex(): void;
  onShowPage(pageKey: string): TutorialDemoInfo;
  onShowItem(kind: TutorialItemKind, id: string): TutorialDemoInfo;
  onReplay(): void;
  onTogglePause(): boolean;
}

type ChapterId = 'basics' | 'cards' | 'combos' | 'savants' | 'house';

interface Chapter {
  readonly id: ChapterId;
  readonly label: string;
  readonly running: string;
}

interface PlateChip {
  readonly id: WorkshopItem;
  readonly kind: Exclude<TutorialItemKind, 'hazard'>;
  readonly note: string;
}

interface PickerGroup {
  readonly label: string;
  readonly kind: TutorialItemKind;
  readonly ids: readonly string[];
}

export interface BookPage {
  readonly key: string;
  readonly chapter: ChapterId;
  readonly plate: string;
  readonly image: string;
  readonly caption: string;
  readonly heading: BookText;
  readonly text: BookText;
  readonly actionLabel: string;
  readonly action: BookText;
  readonly chips?: readonly PlateChip[];
  readonly picker?: PickerGroup;
  readonly hazards?: boolean;
}

const CHAPTERS: readonly Chapter[] = [
  { id: 'basics', label: 'I · Basics', running: 'Ch. I · The Drop' },
  { id: 'cards', label: 'II · Cards', running: 'Ch. II · Types of Cards' },
  { id: 'combos', label: 'III · Combos', running: 'Ch. III · Combos' },
  { id: 'savants', label: 'IV · Savants', running: 'Ch. IV · Avante Savants' },
  { id: 'house', label: 'V · House', running: 'Ch. V · Hazards & Bosses' },
];

const plainChips = PLAIN_PEG.cobaltChips;
const plainMult = formatMilli(PLAIN_PEG.vermilionMultMilli);
const crossChips = SEAM_CROSSING.chips;
const crossMult = formatMilli(SEAM_CROSSING.multMilli);

function plainBookText(text: BookText): string {
  if (typeof text === 'string') return text;
  if ('text' in text) return text.text;
  return text.map((part) => (typeof part === 'string' ? part : part.text)).join('');
}

function labelFor(kind: TutorialItemKind, id: string): string {
  switch (kind) {
    case 'part':
      return PARTS[id as keyof typeof PARTS].name;
    case 'relic':
      return RELICS[id as RelicId].name;
    case 'disc':
      return DISCS[id as keyof typeof DISCS].name;
    case 'stamp':
      return STAMPS[id as keyof typeof STAMPS].name;
    case 'hazard':
      return HAZARDS[id as HazardId].name;
  }
}

export function buildTutorialPages(): readonly BookPage[] {
  return [
    // Chapter I · Basics ------------------------------------------------------------------------
    {
      key: '01-drop-flip',
      chapter: 'basics',
      plate: 'Plate I',
      image: '01-drop-flip.jpg',
      caption: 'Live drop: blue falls for PLONKS, crosses the side rail, and rises red for mult.',
      heading: [bookInk('blue', 'Blue falls'), ', ', bookInk('red', 'red rises')],
      text: [
        'Tap the board or press Space. Each PLONK starts at 8 × 1. On plain pegs, ',
        bookInk('blue', `blue adds ${plainChips} points`),
        ' and ',
        bookInk('red', `red adds ${plainMult} mult`),
        '.\n\n',
        `A rail flip adds ${crossChips} points and ${crossMult} mult. Both carry over when you flip back. Each catcher pays that PLONK’s own base × mult.`,
      ],
      actionLabel: 'Aim for gold',
      action:
        'Tap when the chip grows gold wings to launch from both ends. Tap Replay on the results to watch a journey again.',
    },
    {
      key: '02-workshop',
      chapter: 'basics',
      plate: 'Plate II',
      image: '02-workshop.jpg',
      caption: 'The Workshop opens after Closing: open the free Peg Pack, then buy packs or cards.',
      heading: 'Rounds & the Workshop',
      text: [
        `Each level gives you ${STAGES[1].drops} drops in ${STAGES[1].name}, ${STAGES[2].drops} in ${STAGES[2].name} and ${STAGES[3].drops} in ${STAGES[3].name}. The score resets each stage.\n\n`,
        'Check the final paths and Round stats after a clear. Finish Closing to visit the Workshop. Clear level ',
        String(ROUNDS.length),
        ' to unlock Endless.\n\nOverkill · Beat the Closing target by 2× for a Seal, 10× for two more, 100× for a free upgrade, 1,000× for a Rare or better Peg Pack and 1,000,000× to choose a Savant. Rewards stack once per level. Use them before leaving the Workshop.\n\nEndless · Every five levels form a cycle. Clear the second for an upgrade, the fourth for a Rare Peg Pack and the boss for a Savant. Matching Overkill prizes pay two extra seals. Each new cycle adds one seal per clear, up to three extra.',
      ],
      actionLabel: 'Free Peg Pack',
      action:
        'Keep one free peg per visit. Reroll before picking to change your options. After level 3, you can trade the unopened pack for a Mint peg before rerolling.',
    },

    // Chapter II · Types of Cards ---------------------------------------------------------------
    {
      key: '03-peg-parts',
      chapter: 'cards',
      plate: 'Plate III',
      image: '03-peg-parts.jpg',
      caption: 'Pick a medallion or peg card to watch it fire on the board.',
      heading: `Peg Parts (${PART_IDS.length})`,
      text: [
        'Direct hits grow with each PLONK. At 10,000 base, a blue +8 pays +80. At ×200, a red +0.15 pays +1.50. Each socket can boost three hits per PLONK. Many relics scale the same way.\n\n',
        'Open Compare on a peg card to test sockets. A colored line with a diamond links neighboring partners. Move either peg away to break the link.\n\n',
        ...PAIR_IDS.map((key) => {
          const p = PAIR_RULES[key];
          return (
            p.name + ' · ' + PARTS[p.a].name + ' + ' + PARTS[p.b].name + '\n' + p.detail + '\n\n'
          );
        }),
      ],
      actionLabel: 'Try a transfer',
      action:
        'Hit Escrow on one face and collect on the other. Compound turns a PLONK’s score into base points and resets its mult to ×1.',
      chips: [
        { id: 'mint', kind: 'part', note: '+$2 · +35' },
        { id: 'furnace', kind: 'part', note: '+0.60 mult' },
        { id: 'escrowPeg', kind: 'part', note: 'Bank & collect' },
        { id: 'compoundPeg', kind: 'part', note: 'Reset mult' },
      ],
      picker: {
        label: `Watch any Peg Part (${PART_IDS.length})`,
        kind: 'part',
        ids: [...PART_IDS].sort((a, b) => PARTS[a].name.localeCompare(PARTS[b].name)),
      },
    },
    {
      key: '04-relics-gallery',
      chapter: 'cards',
      plate: 'Plate IV',
      image: '04-relics-gallery.jpg',
      caption:
        'The 6-frame Gallery Vitrine: blue › reads left to right, red ‹ reads right to left.',
      heading: `Relics & the Gallery (${RELIC_IDS.length})`,
      text: [
        `The gallery starts with ${GALLERY_SLOTS} frames. `,
        bookInk('blue', 'Blue reads left to right.'),
        ' ',
        bookInk('red', 'Red reads right to left.'),
        ' Drag cards between drops to change the order.\n\n',
        'Some relics change the flight itself. Moon Dust slows the fall. Redshift speeds up the red climb and pays +6 base for each new row hit while red.',
      ],
      actionLabel: 'Watch the rim',
      action:
        'Velvet Rim adds +0.60 mult for each of the first three pairs of hard hits per PLONK. Rail Jet pays +20 then +40 base for slow rail exits.',
      chips: [
        { id: 'moonDust', kind: 'relic', note: 'Less gravity' },
        { id: 'redshift', kind: 'relic', note: '+6 per red row' },
        { id: 'velvetRim', kind: 'relic', note: '+0.60 per pair' },
        { id: 'railJet', kind: 'relic', note: '+20 / +40' },
      ],
      picker: {
        label: `Watch any Relic (${RELIC_IDS.length})`,
        kind: 'relic',
        ids: [...RELIC_IDS].sort((a, b) => RELICS[a].name.localeCompare(RELICS[b].name)),
      },
    },
    {
      key: '05-special-plonks',
      chapter: 'cards',
      plate: 'Plate V',
      image: '05-special-plonks.jpg',
      caption:
        'Keep three special PLONKs in your rack. Tap Rack beside the zoom controls to choose one.',
      heading: `Special PLONKS (${DISC_IDS.length})`,
      text: 'Choose a special for the lead chip or use Standard to save it. Each copy lasts one drop. Upgrades last the Contract and apply to every copy of that design.',
      actionLabel: 'Aim the first hit',
      action: 'With Carbon Copy loaded, aim at the part you want to score twice.',
      chips: [
        { id: 'seamTwin', kind: 'disc', note: 'Flip to split' },
        { id: 'carbonCopy', kind: 'disc', note: 'Repeats 1st peg' },
        { id: 'loadedDie', kind: 'disc', note: 'Six pays +150%' },
        { id: 'switchback', kind: 'disc', note: 'Cross +150%' },
      ],
      picker: {
        label: `Watch any Special PLONK (${DISC_IDS.length})`,
        kind: 'disc',
        ids: [...DISC_IDS].sort((a, b) => DISCS[a].name.localeCompare(DISCS[b].name)),
      },
    },
    {
      key: '06-motifs',
      chapter: 'cards',
      plate: 'Plate VI',
      image: '06-motifs.jpg',
      caption: 'Six socket shapes and a seventh gallery frame.',
      heading: 'Peg & card motifs',
      text: 'The pattern stays when you swap parts. Euclidean has paired silver bars. Abstract has diagonal stripes. Its pins turn after ×1.25, then hits add +0.25.',
      actionLabel: 'Seventh frame',
      action: 'Non-Euclidean goes on a card. Keep that card to hold the extra gallery frame.',
      chips: [
        { id: 'euclidean', kind: 'stamp', note: `+${STAMPS.euclidean.params.chips} PLONKS` },
        { id: 'abstract', kind: 'stamp', note: '×1.25 first' },
        { id: 'surreal', kind: 'stamp', note: '+0.40 mult' },
        { id: 'renaissance', kind: 'stamp', note: '+$1 per hit' },
        { id: 'fractal', kind: 'stamp', note: 'Scores twice' },
        { id: 'minimalist', kind: 'stamp', note: '×1.2 if missed' },
      ],
      picker: {
        label: `Watch any Motif (${STAMP_IDS.length})`,
        kind: 'stamp',
        ids: [...STAMP_IDS],
      },
    },

    // Chapter III · Potential Combos ------------------------------------------------------------
    {
      key: '07-combo-chains',
      chapter: 'combos',
      plate: 'Plate VII',
      image: '07-combo-chains.jpg',
      caption:
        'Cluster combo: Echo Chamber, Chain Bell, Tracing Peg, and Glass Peg multiplying in one zone.',
      heading: 'Peg Chains & Copiers',
      text: 'Echo Chamber doubles the next part. A direct hit on Chain Bell triggers its neighbors at full strength.\n\nSpread multiplier pegs out. After three factor hits on one socket, that PLONK gets half the extra boost there. A ×2 becomes ×1.5.',
      actionLabel: 'Try this',
      action:
        'Put Tracing Peg just left of your best part. It copies the part on its right, even across the rail.',
      chips: [
        { id: 'echoChamber', kind: 'part', note: 'Next part ×2' },
        { id: 'chainBell', kind: 'part', note: 'Pulses ring' },
        { id: 'tracingPeg', kind: 'part', note: 'Copies right' },
        { id: 'fractal', kind: 'stamp', note: 'Doubles peg' },
      ],
    },
    {
      key: '08-combo-gallery',
      chapter: 'combos',
      plate: 'Plate VIII',
      image: '08-combo-gallery.jpg',
      caption:
        'Positional gallery: Frontispiece leads, Ditto Mark echoes, Hinge stacks, Colophon closes.',
      heading: 'Gallery Order Combos',
      text: 'Frontispiece pays +0.40 mult when read first. Colophon gives ×1.25 when read last. Ditto Mark repeats the previous card’s reward. Hinge adds +0.15 per earlier trigger.',
      actionLabel: 'Order matters',
      action:
        'From ×1, adding 0.40 before multiplying by 1.25 gives ×1.75. Reverse those operations for ×1.65.',
      chips: [
        { id: 'frontispiece', kind: 'relic', note: 'Read 1st' },
        { id: 'dittoMark', kind: 'relic', note: 'Repeats prior' },
        { id: 'hinge', kind: 'relic', note: 'Scales chain' },
        { id: 'colophon', kind: 'relic', note: '×1.25 last' },
      ],
    },
    {
      key: '09-combo-swarm',
      chapter: 'combos',
      plate: 'Plate IX',
      image: '09-combo-swarm.jpg',
      caption: 'Watch blue and red collide to make purple.',
      heading: 'Multiball & Violet Fusion',
      text: 'Sidecar adds a PLONK on the first drop of a round. Wishbone splits an opposite-face twin on a solid middle-row hit. Each PLONK builds its own score.',
      actionLabel: 'Watch the collision',
      action:
        'With Violet Fusion, blue and red merge into purple. Their scores combine at ×1, then gain 50 points and +0.50 mult. Kingmaker doubles the best PLONK after all landings.',
      chips: [
        { id: 'sidecar', kind: 'relic', note: 'Extra launch' },
        { id: 'wishbone', kind: 'relic', note: 'Split' },
        { id: 'violetFusion', kind: 'relic', note: 'Merge' },
        { id: 'kingmaker', kind: 'relic', note: 'Best ×2' },
      ],
    },

    // Chapter IV · Avante Savants ---------------------------------------------------------------
    {
      key: '10-savants-cards',
      chapter: 'savants',
      plate: 'Plate X',
      image: '10-savants-cards.jpg',
      caption: 'Orange-framed Legendary Avante Savants hang in your Gallery and rewrite the board.',
      heading: [bookInk('points', `Avante Savants (${SAVANT_IDS.length})`)],
      text: 'Savants are legendary gallery cards. Select one to see how it changes a drop. Try Möbius for rail flips, Miró for linked hits or Dalí for extra catcher payouts.',
      actionLabel: 'Make room',
      action: 'Sell a relic in the Workshop to free a frame before buying a Savant.',
      chips: [
        { id: 'savantMobius', kind: 'relic', note: 'Topology' },
        { id: 'savantEuclid', kind: 'relic', note: 'Geometry' },
        { id: 'savantMiro', kind: 'relic', note: 'Abstract' },
        { id: 'savantDali', kind: 'relic', note: 'Oneiric' },
      ],
      picker: {
        label: `Watch any Avante Savant (${SAVANT_IDS.length})`,
        kind: 'relic',
        ids: [...SAVANT_IDS],
      },
    },
    {
      key: '11-savants-swarm',
      chapter: 'savants',
      plate: 'Plate XI',
      image: '11-savants-swarm.jpg',
      caption: 'Swarm & Flip Savants live: Magritte, Escher, Galton, and Möbius in the vitrine.',
      heading: 'Swarm & Flip Savants',
      text: [
        `Magritte splits on a rail or gate flip, or hit ${RELICS.savantMagritte.params.hits}. The twin copies base and mult. Both land for ×2. Two pairs per drop.\n\n`,
        'Möbius boosts mult on flips. Escher returns one chip with up to ×5. Galton forks twice and pays ×1.25 in slots 3 and 4.',
      ],
      actionLabel: 'Pair them',
      action: 'Use a gold launch to give Magritte two chips to split.',
      chips: [
        { id: 'savantMagritte', kind: 'relic', note: '×2 twins' },
        { id: 'savantEscher', kind: 'relic', note: 'Carry mult' },
        { id: 'savantGalton', kind: 'relic', note: 'Forks · ×4' },
        { id: 'savantMobius', kind: 'relic', note: '+30% / flip' },
      ],
    },
    {
      key: '12-savants-geometry',
      chapter: 'savants',
      plate: 'Plate XII',
      image: '12-savants-geometry.jpg',
      caption:
        'Geometry & Splash Savants live: Miró’s glowing 6-peg web with Euclid, de Chirico, and Dalí.',
      heading: 'Geometry & Splash Savants',
      text: [
        'Miró links 6 pegs. From link 3, revisit each once for double. Hit both halves of a de Chirico pair to earn both colors.\n\n',
        'Euclid replays the path backward on a rail flip, skipping drains and boosting up to 10 hits. Dalí splashes both neighbors, even at the edges.',
      ],
      actionLabel: 'Try this',
      action: 'Aim for slot 1 to splash slots 2 and 6 with Dalí.',
      chips: [
        { id: 'savantMiro', kind: 'relic', note: '6-peg web' },
        { id: 'savantEuclid', kind: 'relic', note: 'Reverse proof' },
        { id: 'savantChirico', kind: 'relic', note: 'Mirror pegs' },
        { id: 'savantDali', kind: 'relic', note: 'Bin splash' },
      ],
    },

    // Chapter V · House Hazards & Bosses --------------------------------------------------------
    {
      key: '13-hazards-boss',
      chapter: 'house',
      plate: 'Plate XIII',
      image: '13-hazards-boss.jpg',
      caption: 'House hazards live: click any hazard pill to watch how it strikes the cabinet.',
      heading: [bookInk('red', 'Hazards'), ' & Boss Levels'],
      text: 'See board reveals the next hazards. Tap one to find its counter. Install on it to move it, or beside it to protect the route. Turnabout reverses all eight hazard types.',
      actionLabel: 'Difficulty steps',
      action: `Win a step to open the next on that board. From step 2, Hard Closing, meet the final quota and light ${HARD_CLOSING_COLUMNS} different columns. Top and bottom landings in the same column count once.`,
      chips: [
        { id: 'quotientPeg', kind: 'part', note: 'Flips hazards' },
        { id: 'groundingStrap', kind: 'relic', note: 'Cleanses Rift' },
        { id: 'turnabout', kind: 'relic', note: 'Reverses all eight' },
        { id: 'aegisPeg', kind: 'part', note: 'Carry a shield' },
      ],
      picker: {
        label: `Watch any Hazard (${HAZARD_IDS.length})`,
        kind: 'hazard',
        ids: [...HAZARD_IDS],
      },
      hazards: true,
    },
  ];
}

export interface TutorialBookHandle {
  readonly body: HTMLElement;
  setLiveReadout(text: string): void;
  restoreBoard(): void;
}

/**
 * Full-page Euclid's Elements Field Guide (Book III).
 * Reparents the live Three.js `#board` into a transparent recessed Magritte window on the left
 * leaf so every page and every individual card/hazard plays live in 3D, like a moving portrait.
 */
export function tutorialBody(
  colours: TutorialColours,
  host: TutorialDemoHost,
  onDone: () => void,
): TutorialBookHandle {
  const pages = buildTutorialPages();
  const boardHome = document.createComment('tutorial cabinet position');
  host.board.after(boardHome);

  const book = el('section', 'run-guide tut-book is-index');

  const header = el('header', 'guide-running-head');
  const headLeft = el('span', '', tutorialLettering('Euclid’s Elements'));
  const headRight = el('span', '');
  header.append(headLeft, headRight);

  const tabs = el('nav', 'tut-chapters');
  tabs.setAttribute('aria-label', 'Field Guide chapters');
  const indexTab = button(tutorialLettering('Index'), 'tut-chapter-tab is-index-tab', () => {
    showIndex();
  });
  indexTab.setAttribute('aria-label', 'Index');
  tabs.append(indexTab);
  const chapterButtons = new Map<ChapterId, HTMLButtonElement>();
  for (const chapter of CHAPTERS) {
    const firstIndex = pages.findIndex((p) => p.chapter === chapter.id);
    const tab = button(tutorialLettering(chapter.label), 'tut-chapter-tab', () => {
      if (firstIndex >= 0) turn(firstIndex);
    });
    tab.setAttribute('aria-label', chapter.label);
    chapterButtons.set(chapter.id, tab);
    tabs.append(tab);
  }

  // Full-screen Euclid's Elements Index / Table of Contents leaf.
  const indexLeaf = el('div', 'tut-index-leaf');
  const indexHero = el('header', 'tut-index-hero');
  const indexTitle = el('h1', 'tut-index-title');
  indexTitle.append(el('span', 'tut-index-main', tutorialLettering('Field Guide')));
  const indexCompass = guideCompass();
  indexCompass.classList.add('tut-index-compass');
  indexHero.append(indexTitle, indexCompass);

  const indexGrid = el('div', 'tut-index-grid');
  for (const chapter of CHAPTERS) {
    const chapterPages = pages
      .map((page, pageIndex) => ({ page, pageIndex }))
      .filter(({ page }) => page.chapter === chapter.id);
    if (chapterPages.length === 0) continue;
    const section = el('section', 'tut-index-section');
    const secHead = button('', 'tut-index-chapter', () => turn(chapterPages[0]!.pageIndex));
    secHead.append(el('span', 'tut-index-chapter-label', tutorialLettering(chapter.label)));
    const list = el('ol', 'tut-index-list');
    for (const { page, pageIndex } of chapterPages) {
      const li = el('li');
      const row = button('', 'tut-index-entry', () => turn(pageIndex));
      row.append(
        el('span', 'tut-index-plate', tutorialLettering(page.plate)),
        el('span', 'tut-index-entry-title', plainBookText(page.heading)),
        el('span', 'tut-index-dots'),
        el('span', 'tut-index-folio', `p. ${pageIndex + 1}`),
      );
      li.append(row);
      list.append(li);
    }
    section.append(secHead, list);
    indexGrid.append(section);
  }
  indexLeaf.append(indexHero, indexGrid);

  // Left leaf: surreal recessed Magritte window opening straight onto the live 3D board!
  const leftLeaf = el('div', 'tut-plate-leaf');

  const windowBox = el('div', 'tut-magritte-window');
  const aperture = el('div', 'tut-magritte-aperture');
  aperture.append(host.board);

  const moulding = el('div', 'tut-magritte-moulding');
  moulding.setAttribute('aria-hidden', 'true');
  const plaque = el('span', 'tut-magritte-plaque');
  const liveDot = el('i', 'tut-live-dot');
  const plaqueText = el('span', '');
  plaque.append(liveDot, plaqueText);

  const sill = el('div', 'tut-magritte-sill');
  const sillInfo = el('div', 'tut-sill-info');
  const sillTitle = el('strong', 'tut-sill-title');
  const sillReadout = el('span', 'tut-sill-readout');
  sillInfo.append(sillTitle, sillReadout);

  const sillControls = el('div', 'tut-sill-controls');
  const replayBtn = button('↻', 'tut-sill-btn', () => {
    host.onReplay();
    showPaused(false);
  });
  replayBtn.title = 'Replay demonstration';
  replayBtn.setAttribute('aria-label', 'Replay demonstration');
  const pauseBtn = button('', 'tut-sill-btn tut-sill-pause', () =>
    showPaused(host.onTogglePause()),
  );
  function showPaused(paused: boolean) {
    pauseBtn.setAttribute('aria-label', paused ? 'Resume demonstration' : 'Pause demonstration');
    windowBox.classList.toggle('is-paused', paused);
  }
  pauseBtn.title = 'Pause or resume demonstration';
  pauseBtn.setAttribute('aria-label', 'Pause demonstration');
  sillControls.append(replayBtn, pauseBtn);
  sill.append(sillInfo, sillControls);

  windowBox.append(aperture, moulding, plaque, sill);

  const plateCaption = el('p', 'tut-plate-caption');

  // Interactive controls for the featured medallions and live picker.
  const chipStrip = el('div', 'tut-chip-strip');
  const pickerRow = el('div', 'tut-picker-row');
  const pickerSelect = el('select', 'tut-demo-picker');
  pickerSelect.setAttribute('aria-label', 'Demonstrate any card live');
  const resetDemoBtn = button(tutorialLettering('Scene'), 'tut-picker-reset', () => {
    selectPageDemo();
    if (pickerSelect.hidden) chipStrip.querySelector<HTMLButtonElement>('button')?.focus();
    else pickerSelect.focus();
  });
  resetDemoBtn.title = 'Return to this page’s featured scene';
  resetDemoBtn.hidden = true;
  pickerRow.append(pickerSelect, resetDemoBtn);

  leftLeaf.append(windowBox);

  // Keep all the controls and notes together so long descriptions can scroll without shrinking the cabinet.
  const rightLeaf = el('div', 'tut-text-leaf');
  const folioHead = el('span', 'guide-page-number');
  const heading = el('h1', 'tut-book-heading');
  heading.id = 'tut-book-heading';
  const copy = el('p', 'tut-book-copy');
  const actionBox = el('aside', 'tut-action-box');
  const actionKicker = el('span', 'tut-action-label');
  const actionCopy = el('p', 'tut-action-copy');
  actionBox.append(actionKicker, actionCopy);
  const hazardLegend = el('div', 'tut-hazard-legend');
  const margins: HTMLDetailsElement[] = [];
  // Each plate opens like the first page of Book I: blackletter title, book and plate lines.
  rightLeaf.append(
    plateCaption,
    chipStrip,
    pickerRow,
    folioHead,
    heading,
    copy,
    actionBox,
    hazardLegend,
  );

  const actions = el('nav', 'run-guide-actions tut-book-actions');
  actions.setAttribute('aria-label', 'Field Guide navigation');
  const folio = el('span', 'mint-folio');
  const back = button('Back', 'btn', () => {
    if (index <= 0) showIndex();
    else turn(index - 1);
  });
  const next = button('Next', 'btn btn-primary', () => {
    if (index < 0) turn(0);
    else turn(index + 1);
  });
  const done = button(tutorialLettering('Play'), 'btn', onDone);
  done.setAttribute('aria-label', 'Play');
  actions.append(folio, back, next, done);

  book.append(header, tabs, indexLeaf, leftLeaf, rightLeaf, actions);

  book.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement | null;
    if (
      target?.tagName === 'TEXTAREA' ||
      target?.tagName === 'INPUT' ||
      target?.tagName === 'SELECT'
    )
      return;
    if (event.key === 'ArrowRight' && index < pages.length - 1) turn(index + 1);
    else if (event.key === 'ArrowLeft' && index >= 0) {
      if (index === 0) showIndex();
      else turn(index - 1);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  });

  let index = -1;
  let activeDemoKey: string | null = null;

  function applyDemoInfo(info: TutorialDemoInfo, isCustom: boolean): void {
    sillTitle.textContent = tutorialLettering(info.title);
    plateCaption.textContent = info.subtitle;
    pickerSelect.hidden = !pages[index]?.picker;
    pickerRow.hidden = pickerSelect.hidden && !isCustom;
    resetDemoBtn.hidden = !isCustom;
    showPaused(false);
    rightLeaf.scrollTop = 0;
  }

  function highlightActiveButtons(): void {
    rightLeaf.querySelectorAll<HTMLButtonElement>('[data-demo-key]').forEach((node) => {
      const active = node.dataset.demoKey === activeDemoKey;
      node.classList.toggle('is-active', active);
      node.setAttribute('aria-pressed', String(active));
    });
  }

  function selectPageDemo(): void {
    const page = pages[index]!;
    activeDemoKey = null;
    pickerSelect.value = '';
    const info = host.onShowPage(page.key);
    applyDemoInfo(info, false);
    highlightActiveButtons();
  }

  function selectItemDemo(kind: TutorialItemKind, id: string): void {
    activeDemoKey = `${kind}:${id}`;
    pickerSelect.value = pages[index]?.picker?.kind === kind ? activeDemoKey : '';
    const info = host.onShowItem(kind, id);
    applyDemoInfo(info, true);
    highlightActiveButtons();
  }

  pickerSelect.addEventListener('change', () => {
    const val = pickerSelect.value;
    if (!val) {
      selectPageDemo();
      return;
    }
    const [kind, id] = val.split(':') as [TutorialItemKind, string];
    if (kind && id) selectItemDemo(kind, id);
  });

  function showIndex(): void {
    host.onIndex();
    const returnToIndex =
      book.contains(document.activeElement) && !tabs.contains(document.activeElement);
    index = -1;
    book.classList.add('is-index');
    book.classList.remove('is-magritte');
    indexLeaf.hidden = false;
    leftLeaf.hidden = true;
    rightLeaf.hidden = true;
    headRight.textContent = tutorialLettering('Book III · Index');
    indexTab.classList.add('is-active');
    indexTab.setAttribute('aria-current', 'true');
    for (const [, tab] of chapterButtons) {
      tab.classList.remove('is-active');
      tab.setAttribute('aria-current', 'false');
    }
    back.hidden = true;
    back.disabled = true;
    next.hidden = false;
    next.textContent = tutorialLettering('Open Plate I');
    next.setAttribute('aria-label', 'Open Plate I');
    done.classList.remove('btn-primary');
    done.textContent = tutorialLettering('Close');
    done.setAttribute('aria-label', 'Close');
    folio.textContent = `Index · ${pages.length} Plates`;
    indexLeaf.scrollTop = 0;
    if (returnToIndex) indexTab.focus();
  }

  function turn(targetIndex: number): void {
    const active = document.activeElement;
    const leavingPage =
      indexLeaf.contains(active) || leftLeaf.contains(active) || rightLeaf.contains(active);
    const nextIndex = Math.max(0, Math.min(pages.length - 1, targetIndex));
    book.classList.remove('is-index');
    book.classList.add('is-magritte');
    indexLeaf.hidden = true;
    leftLeaf.hidden = false;
    rightLeaf.hidden = false;
    rightLeaf.classList.toggle('turn-back', index >= 0 && nextIndex < index);
    index = nextIndex;
    const page = pages[index]!;
    const chapter = CHAPTERS.find((c) => c.id === page.chapter)!;

    headRight.textContent = tutorialLettering(`Book III · ${chapter.running}`);
    indexTab.classList.remove('is-active');
    indexTab.setAttribute('aria-current', 'false');
    for (const [id, tab] of chapterButtons) {
      const active = id === page.chapter;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-current', active ? 'true' : 'false');
    }

    plaqueText.textContent = tutorialLettering(`${page.plate} · Live`);

    // Featured clickable medallions under the Magritte window.
    chipStrip.classList.toggle('is-motifs', page.key === '06-motifs');
    if (page.chips?.length) {
      chipStrip.hidden = false;
      chipStrip.replaceChildren(
        ...page.chips.map((chip) => {
          const btn = el('button', 'tut-chip');
          btn.type = 'button';
          btn.dataset.demoKey = `${chip.kind}:${chip.id}`;
          btn.title = `Watch ${labelFor(chip.kind, chip.id)} live`;
          btn.append(
            itemArt(chip.id),
            el('b', '', labelFor(chip.kind, chip.id)),
            el('span', '', chip.note),
          );
          btn.addEventListener('click', () => {
            selectItemDemo(chip.kind, chip.id);
          });
          return btn;
        }),
      );
    } else {
      chipStrip.hidden = true;
      chipStrip.replaceChildren();
    }

    // Inline live demo dropdown when this page introduces a card category or hazards.
    if (page.picker) {
      pickerRow.hidden = false;
      const placeholder = el('option', '', page.picker.label);
      placeholder.value = '';
      pickerSelect.replaceChildren(
        placeholder,
        ...page.picker.ids.map((id) => {
          const opt = el('option', '', labelFor(page.picker!.kind, id));
          opt.value = `${page.picker!.kind}:${id}`;
          return opt;
        }),
      );
      pickerSelect.value = '';
    } else {
      pickerRow.hidden = true;
      pickerSelect.replaceChildren();
    }

    // Update right text leaf with Byrne figure ornament + copy.
    folioHead.style.setProperty('--figure-column', (index % 6) * 20 + '%');
    folioHead.style.setProperty('--figure-row', index % 12 < 6 ? '0%' : '100%');
    folioHead.textContent = `III · ${index + 1}`;
    folioHead.setAttribute('aria-label', `Book three, page ${index + 1}`);

    printBookText(heading, page.heading);
    printBookText(copy, page.text);
    actionKicker.textContent = tutorialLettering(page.actionLabel);
    printBookText(actionCopy, page.action);

    if (page.hazards) {
      hazardLegend.hidden = false;
      const summaryRow = el('div', 'tut-hazard-pills');
      for (const id of HAZARD_IDS) {
        const pill = el('button', 'tut-hazard-pill');
        pill.type = 'button';
        pill.dataset.demoKey = `hazard:${id}`;
        const dot = el('i', 'tut-hazard-dot');
        dot.style.background = colours.hazard(id);
        pill.append(dot, document.createTextNode(HAZARDS[id].name));
        pill.title = `Watch ${HAZARDS[id].name} live — ${HAZARDS[id].summary}`;
        pill.addEventListener('click', () => {
          selectItemDemo('hazard', id);
        });
        summaryRow.append(pill);
      }
      hazardLegend.replaceChildren(summaryRow);
    } else {
      hazardLegend.hidden = true;
      hazardLegend.replaceChildren();
    }

    rightLeaf.querySelector('.book-margin')?.remove();
    rightLeaf.append((margins[index] ??= bookMargin()));

    rightLeaf.getAnimations().forEach((animation) => {
      if (animation instanceof CSSAnimation && animation.animationName === 'leaf-turn') {
        animation.currentTime = 0;
      }
    });

    back.hidden = false;
    back.disabled = false;
    back.textContent = tutorialLettering(index === 0 ? 'Index' : 'Back');
    back.setAttribute('aria-label', index === 0 ? 'Index' : 'Back');
    next.hidden = index === pages.length - 1;
    next.textContent = tutorialLettering('Next');
    next.setAttribute('aria-label', 'Next');
    done.classList.toggle('btn-primary', next.hidden);
    done.textContent = tutorialLettering(next.hidden ? 'Play' : 'Close');
    done.setAttribute('aria-label', next.hidden ? 'Play' : 'Close');
    folio.textContent = `${index + 1} / ${pages.length}`;
    selectPageDemo();
    if (leavingPage) chapterButtons.get(page.chapter)?.focus();
    else if (next.hidden && active === next) done.focus();
  }

  showIndex();

  return {
    body: book,
    setLiveReadout(text: string) {
      sillReadout.textContent = text;
    },
    restoreBoard() {
      if (boardHome.isConnected) boardHome.replaceWith(host.board);
    },
  };
}
