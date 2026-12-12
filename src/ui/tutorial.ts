import {
  DISC_IDS,
  DISCS,
  formatMilli,
  GALLERY_SLOTS,
  HAZARD_IDS,
  HAZARDS,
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
import { button, el } from './dom.ts';
import { bookInk, narrate, printBookText, tutorialLettering, type BookText } from './narration.ts';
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
        'Drop from the top bar with Space or a tap. ',
        bookInk('blue', `Blue hits add +${plainChips} PLONKS`),
        '.\n\n',
        'Cross either side rail to flip faces, earn ',
        bookInk('points', `+${crossChips} PLONKS`),
        ' and ',
        bookInk('red', `+${crossMult} mult`),
        ', and climb back up. ',
        bookInk('red', `Red hits add +${plainMult} mult`),
        '.\n\n',
        'Each chip starts with 8 points and keeps its own ',
        { text: 'base × mult', bold: true },
        '. Catchers pay each chip separately. Add the scores to get the drop total.',
      ],
      actionLabel: 'Play it',
      action: [
        'Stop the meter on the ',
        bookInk('points', 'gold +1 notch'),
        ' to fire twin PLONKS from both ends at the same spot.',
      ],
    },
    {
      key: '02-workshop',
      chapter: 'basics',
      plate: 'Plate II',
      image: '02-workshop.jpg',
      caption: 'The Workshop opens after Closing: open the free Peg Pack, then buy packs or cards.',
      heading: 'Stages & the Workshop',
      text: [
        `Each round has three stages: ${STAGES[1].name} (${STAGES[1].drops} drops), ${STAGES[2].name} (${STAGES[2].drops} drops), and ${STAGES[3].name} (${STAGES[3].drops} drops).\n\n`,
        'Unused drops pay bonus ',
        bookInk('cash', 'cash'),
        '. Clear Closing to open the Avante Garde Carde Shoppe.\n\n',
        `Beat all ${ROUNDS.length} rounds to win the Contract and unlock Endless.`,
      ],
      actionLabel: 'Play it',
      action: [
        'Open your ',
        bookInk('cash', 'free Peg Pack'),
        ' and keep one peg. Buy as many packs and cards as your cash allows.\nYou get one free pick per visit. Reroll before picking to see different pegs.',
      ],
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
        'Peg Parts live directly on the board and build your scoring engine.\n\n',
        'Mix ',
        bookInk('blue', 'PLONK banks'),
        ' (Mint, Abacus, Jackpot), ',
        bookInk('red', 'mult builders'),
        ' (Furnace, Climber, Glass Peg), ',
        bookInk('points', 'routers'),
        ' (Seam Magnet, Black Hole), and ',
        bookInk('points', 'copiers'),
        ' (Tracing Peg, Mirror Peg).\n\n',
        'Upgrade any installed part three times to unlock its ',
        { text: 'PLÖNK capstone', bold: true },
        '.',
      ],
      actionLabel: 'Play it',
      action: [
        'Tap an installed peg between drops to ',
        { text: 'move it to a better socket', bold: true },
        ', upgrade it, or remove it.',
      ],
      chips: [
        { id: 'mint', kind: 'part', note: '+$2 · +35' },
        { id: 'furnace', kind: 'part', note: '+0.60 mult' },
        { id: 'blackHole', kind: 'part', note: 'Orbit fling' },
        { id: 'glassPeg', kind: 'part', note: '×2 mult' },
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
        `Relics hang in the ${GALLERY_SLOTS} brass frames above the board and reshape whole drops.\n\n`,
        'Watch the reading brackets on each end: ',
        bookInk('blue', 'blue PLONKS read left to right'),
        ', while ',
        bookInk('red', 'red PLONKS read right to left'),
        '.\n\n',
        'At 1.00 mult, +0.40 then ×1.25 gives 1.75. Reverse the cards and it gives 1.65.\n\nEnd-of-drop settlement follows the face of the last PLONK to land.',
      ],
      actionLabel: 'Order it',
      action: [
        { text: 'Drag cards freely between drops', bold: true },
        ' — it costs nothing. Place ',
        bookInk('red', '+mult'),
        ' ahead of ',
        bookInk('points', '×mult'),
        ' in the direction your drops finish.',
      ],
      chips: [
        { id: 'twistedRibbon', kind: 'relic', note: '+0.60 flip' },
        { id: 'prismCascade', kind: 'relic', note: 'Spawns copy' },
        { id: 'billiardResonance', kind: 'relic', note: 'Mid-air hits' },
        { id: 'lookingGlass', kind: 'relic', note: '×1.5 mirror' },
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
      caption: 'Special PLONKS load straight onto the lead PLONK of your next drop.',
      heading: `Special PLONKS (${DISC_IDS.length})`,
      text: [
        'Special PLONKS are single-use workshop tools loaded onto your very next drop.\n\n',
        'Use ',
        { text: 'Split PLONK', bold: true },
        ' to fork into two rising red PLONKS on a rail flip, ',
        { text: 'Carbon Copy', bold: true },
        ' to replay your first peg at the bin, or ',
        { text: 'Switchback', bold: true },
        ' to kick straight toward the rail.\n\n',
        'Loaded Die, Washer, Flywheel, Deadeye, and Honeycomb each turn one aimed shot into a spike.',
      ],
      actionLabel: 'Play it',
      action: [
        'Buy a Special PLONK before a tight ',
        { text: 'Closing or Boss stage', bold: true },
        ' — aim your first bounce onto your strongest peg.',
      ],
      chips: [
        { id: 'seamTwin', kind: 'disc', note: 'Flip to split' },
        { id: 'carbonCopy', kind: 'disc', note: 'Repeats 1st peg' },
        { id: 'loadedDie', kind: 'disc', note: 'Up to +80' },
        { id: 'switchback', kind: 'disc', note: 'Kick +0.75' },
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
      caption: 'All 7 Motifs live: stamped pegs on the glass and a 7-frame Non-Euclidean gallery.',
      heading: `Motifs (${STAMP_IDS.length})`,
      text: [
        'Motifs stamp a school of art or mathematics onto any peg or owned gallery card.\n\n',
        'Euclidean (+30 PLONKS), Surreal (+0.40 mult), Abstract (×1.25 mult), Renaissance (+$1), Fractal (scores twice), and Minimalist (×1.20 if untouched).\n\n',
        'Card-only ',
        { text: 'Non-Euclidean', bold: true },
        ' opens a ',
        bookInk('points', '7th gallery frame'),
        ' while held.',
      ],
      actionLabel: 'Play it',
      action: [
        'Stamp high-traffic sockets early — ',
        { text: 'peg motifs stay forever', bold: true },
        ' even when you swap out the part on top.',
      ],
      chips: [
        { id: 'euclidean', kind: 'stamp', note: `+${STAMPS.euclidean.params.chips} PLONKS` },
        { id: 'abstract', kind: 'stamp', note: '×1.25 mult' },
        { id: 'fractal', kind: 'stamp', note: 'Scores twice' },
        { id: 'nonEuclidean', kind: 'stamp', note: '+1 frame' },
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
      text: [
        'Scattered parts score linearly. Tight clusters multiply.\n\n',
        'Hit ',
        { text: 'Echo Chamber', bold: true },
        ' so your next part scores twice. Park ',
        { text: 'Chain Bell', bold: true },
        ' beside high-value pegs to pulse every neighbor at full strength.\n\n',
        'Place ',
        { text: 'Tracing Peg', bold: true },
        ' directly left of your strongest part — it copies its right neighbor, even wrapping through the rail.',
      ],
      actionLabel: 'Try this',
      action: [
        'Put ',
        { text: 'Tracing Peg → Glass Peg (Fractal)', bold: true },
        ' side by side under an ',
        { text: 'Echo Chamber', bold: true },
        ', then drop straight through the cluster.',
      ],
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
      text: [
        'Four positional relics turn frame order into a weapon.\n\n',
        { text: 'Frontispiece', bold: true },
        ' pays +0.40 mult when read first. ',
        { text: 'Ditto Mark', bold: true },
        ' repeats whatever the card just before it paid. ',
        { text: 'Hinge', bold: true },
        ' adds +0.15 mult per earlier trigger. ',
        { text: 'Colophon', bold: true },
        ' closes with ×1.25 mult.\n\n',
        'Remember: ',
        bookInk('red', 'red drops reverse the entire row'),
        '!',
      ],
      actionLabel: 'Order it',
      action: [
        bookInk('blue', 'Blue finish →'),
        ' Frontispiece · Engine · Ditto Mark · Hinge · Colophon.\n',
        bookInk('red', 'Red finish ←'),
        ' reverse the lineup so Colophon lands on the left.',
      ],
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
      caption: 'Multi-PLONK swarm: active PLONKS stacking Chorus Effect and Billiard Resonance.',
      heading: 'Flip & Swarm Engines',
      text: [
        'Two build lanes scale cleanly into late rounds and Endless.\n\n',
        bookInk('red', 'Flip Loop: '),
        'place Seam Magnet near a rail, add Aperture Shift and Twisted Ribbon, and feed Möbius Knot or Ouroboros.\n\n',
        bookInk('blue', 'PLONK Swarm: '),
        'combine Solar Inversion, Splitter Prism, or Prism Cascade with ',
        { text: 'Billiard Resonance', bold: true },
        ' and ',
        { text: 'Chorus Effect', bold: true },
        ' so every extra airborne PLONK boosts every hit.',
      ],
      actionLabel: 'Try this',
      action: [
        'Commit to ',
        { text: 'one core engine by Round 3', bold: true },
        '. Aim gold notches to launch extra PLONKS and kick-start Chorus immediately.',
      ],
      chips: [
        { id: 'solarInversion', kind: 'relic', note: 'Dual launch' },
        { id: 'billiardResonance', kind: 'relic', note: 'Collision pay' },
        { id: 'chorusEffect', kind: 'relic', note: '+mult/PLONK' },
        { id: 'mobiusKnot', kind: 'part', note: '×1.25/flip' },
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
      text: [
        'Eight Legendary masters of art and mathematics hang in your Gallery Vitrine.\n\n',
        'Unlike ordinary relics, each ',
        bookInk('points', 'Avante Savant'),
        ' rewrites a core law of the board — splitting drops, warping landings, linking webs, or replaying entire routes.\n\n',
        'Even one Savant anchors a winning run; two or three ignite multi-million-PLONK cascades.',
      ],
      actionLabel: 'Play it',
      action: [
        'Gallery full when a Savant shows up? ',
        { text: 'Sell a common relic for half price', bold: true },
        ' — selling costs zero shop picks and opens the frame immediately.',
      ],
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
        { text: 'René Magritte: ', bold: true },
        'a rail or gate flip splits an eligible chip into blue and red twins. Magritte recharges for 2s.\n',
        { text: 'M.C. Escher: ', bold: true },
        'one warp per drop, shared by all chips. A return keeps its used twin split.\n\n',
        { text: 'Francis Galton: ', bold: true },
        'the first two forks are shared across the drop. Each stage starts a fresh count of slots 3–4 for the closing bonus, up to ×4.\n',
        { text: 'August Möbius: ', bold: true },
        `a rail flip adds +${RELICS.savantMobius.params.growthMilli / 10}% of current mult (at least +0.60, up to +${RELICS.savantMobius.params.maxMultAddMilli / 1000}). Möbius recharges for 2s.`,
      ],
      actionLabel: 'Pair them',
      action: [
        'Chase ',
        { text: 'Galton + Escher', bold: true },
        ' (one fork gets another shot at slots 3–4) or ',
        { text: 'Magritte + Möbius', bold: true },
        ' (either twin can trigger the next mult gain once Möbius is ready).',
      ],
      chips: [
        { id: 'savantMagritte', kind: 'relic', note: 'Flip → twins' },
        { id: 'savantEscher', kind: 'relic', note: '1st bin warps' },
        { id: 'savantGalton', kind: 'relic', note: 'Forks · ×4' },
        { id: 'savantMobius', kind: 'relic', note: '+10% / flip' },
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
        { text: 'Joan Miró: ', bold: true },
        `links the first ${RELICS.savantMiro.params.maxLinks} distinct pegs — from link ${RELICS.savantMiro.params.minLinks}, hits pay +${RELICS.savantMiro.params.chipsPerLink} PLONKS and +${formatMilli(RELICS.savantMiro.params.multPerLinkMilli)} mult per link. Revisits pay half at six links.\n`,
        { text: 'G. de Chirico: ', bold: true },
        'a solid hit with an available mirror adds +24 PLONKS on blue or +0.40 mult on red.\n\n',
        { text: 'Euclid: ', bold: true },
        'a rail flip replays the route since that chip’s last crossing in reverse on its new face. Euclid recharges for 2s.\n',
        { text: 'Salvador Dalí: ', bold: true },
        'landings pay adjacent slots. Repeat multipliers and splashes by mid-drop copies add mult.',
      ],
      actionLabel: 'Pair them',
      action: [
        'Aim away from self-mirrored center pegs with ',
        { text: 'de Chirico', bold: true },
        ', feed ',
        { text: 'Euclid', bold: true },
        ' long pre-flip routes, and aim near outer ',
        bookInk('red', '×4.0 bins'),
        ' for ',
        { text: 'Dalí + Sympathetic Bins', bold: true },
        '.',
      ],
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
      heading: [bookInk('red', 'Hazards'), ' & Boss Rounds'],
      text: [
        'Level 1 is clear. Each level adds one fixed hazard, starting with Rust and Leech. Open See board in the Workshop to scout the next layout. Install a part on a marked socket to push the hazard to a nearby opening.\n\n',
        'Rounds 5 and 10 (and every 5th Endless round) enforce a ',
        bookInk('red', 'Boss rule'),
        ' previewed in the Workshop beforehand.',
      ],
      actionLabel: 'Counter it',
      action: [
        'Plant ',
        bookInk('cash', 'Quotient Peg'),
        ' beside Rust, Leech, or a Rift to turn penalties into payouts. Check the upcoming Boss in the Workshop before leaving.',
      ],
      chips: [
        { id: 'quotientPeg', kind: 'part', note: 'Flips hazards' },
        { id: 'groundingStrap', kind: 'relic', note: 'Cleanses Rift' },
        { id: 'shadowPeg', kind: 'part', note: 'Dark → ×2' },
        { id: 'debtCollector', kind: 'part', note: 'Grows on loss' },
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
  indexTitle.append(
    el('span', 'tut-index-kicker', tutorialLettering('Euclid’s Elements of PLÖNK Geometry')),
    el('span', 'tut-index-main', tutorialLettering('Index & Field Guide')),
  );
  const indexCompass = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  indexCompass.setAttribute('viewBox', '0 0 210 108');
  indexCompass.setAttribute('class', 'guide-compass tut-index-compass');
  indexCompass.setAttribute('aria-hidden', 'true');
  indexCompass.innerHTML =
    '<g fill="none" stroke="currentColor"><circle cx="80" cy="54" r="46"/><circle cx="126" cy="54" r="46"/><path d="M11 54h188M103 4v99" stroke-dasharray="2 4" opacity=".5"/><path d="m80 54 23-39.84L126 54Z" stroke-width="1.7"/></g><g fill="currentColor"><circle cx="80" cy="54" r="2"/><circle cx="126" cy="54" r="2"/><circle cx="103" cy="14.16" r="2"/></g>';
  const indexIntro = el(
    'p',
    'tut-index-intro',
    'Select any Book or Plate below to open its living demonstration on the board.',
  );
  indexHero.append(indexTitle, indexCompass, indexIntro);

  const indexGrid = el('div', 'tut-index-grid');
  for (const chapter of CHAPTERS) {
    const chapterPages = pages
      .map((page, pageIndex) => ({ page, pageIndex }))
      .filter(({ page }) => page.chapter === chapter.id);
    if (chapterPages.length === 0) continue;
    const section = el('section', 'tut-index-section');
    const secHead = button('', 'tut-index-chapter', () => turn(chapterPages[0]!.pageIndex));
    secHead.append(
      el('span', 'tut-index-chapter-label', tutorialLettering(chapter.label)),
      el('span', 'tut-index-chapter-sub', chapter.running.replace(/^Ch\.\s*[IVX]+\s*·\s*/, '')),
    );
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
  const replayBtn = button('↻', 'tut-sill-btn', () => host.onReplay());
  replayBtn.title = 'Replay demonstration';
  replayBtn.setAttribute('aria-label', 'Replay demonstration');
  const pauseBtn = button('⏸', 'tut-sill-btn', () => {
    const paused = host.onTogglePause();
    pauseBtn.textContent = paused ? '▶' : '⏸';
    pauseBtn.setAttribute('aria-label', paused ? 'Resume demonstration' : 'Pause demonstration');
    windowBox.classList.toggle('is-paused', paused);
  });
  pauseBtn.title = 'Pause or resume demonstration';
  pauseBtn.setAttribute('aria-label', 'Pause demonstration');
  sillControls.append(replayBtn, pauseBtn);
  sill.append(sillInfo, sillControls);

  windowBox.append(aperture, moulding, plaque, sill);

  const plateCaption = el('p', 'tut-plate-caption');

  // Interactive controls under the Magritte window: featured medallions + 111-item live picker.
  const chipStrip = el('div', 'tut-chip-strip');
  const pickerRow = el('div', 'tut-picker-row');
  const pickerSelect = el('select', 'tut-demo-picker');
  pickerSelect.setAttribute('aria-label', 'Demonstrate any card live');
  const resetDemoBtn = button(tutorialLettering('Scene'), 'tut-picker-reset', () => {
    selectPageDemo();
  });
  resetDemoBtn.title = 'Return to this page’s featured scene';
  resetDemoBtn.hidden = true;
  pickerRow.append(pickerSelect, resetDemoBtn);

  leftLeaf.append(windowBox, plateCaption, chipStrip, pickerRow);

  // Right leaf: aged parchment book leaf with Byrne ornament, paced fountain-pen copy & margin notes.
  const rightLeaf = el('div', 'tut-text-leaf');
  const folioHead = el('span', 'guide-page-number');
  const heading = el('h1', 'tut-book-heading');
  heading.id = 'tut-book-heading';
  const copy = el('p', 'tut-book-copy');
  copy.title = 'Click to finish writing';
  const actionBox = el('aside', 'tut-action-box');
  const actionKicker = el('span', 'tut-action-label');
  const actionCopy = el('p', 'tut-action-copy');
  actionBox.append(actionKicker, actionCopy);
  const hazardLegend = el('div', 'tut-hazard-legend');
  const margins = pages.map(() => bookMargin());
  // Each plate opens like the first page of Book I: blackletter title, book and plate lines.
  const opener = el('header', 'book-opener');
  opener.setAttribute('aria-hidden', 'true');
  const openerTitle = el('span', 'book-opener-title');
  const openerBook = el('span', 'book-opener-book');
  const openerProp = el('span', 'book-opener-prop');
  opener.append(openerTitle, openerBook, openerProp);
  rightLeaf.append(folioHead, opener, heading, copy, actionBox, hazardLegend);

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
    resetDemoBtn.hidden = !isCustom;
    pauseBtn.textContent = '⏸';
    pauseBtn.setAttribute('aria-label', 'Pause demonstration');
    windowBox.classList.remove('is-paused');
  }

  function highlightActiveButtons(): void {
    chipStrip.querySelectorAll<HTMLButtonElement>('.tut-chip').forEach((node) => {
      node.classList.toggle('is-active', node.dataset.demoKey === activeDemoKey);
    });
    hazardLegend.querySelectorAll<HTMLButtonElement>('.tut-hazard-pill').forEach((node) => {
      node.classList.toggle('is-active', node.dataset.demoKey === activeDemoKey);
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
  }

  function turn(targetIndex: number): void {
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
            el('b', '', tutorialLettering(labelFor(chip.kind, chip.id))),
            el('span', '', chip.note),
          );
          btn.addEventListener('click', () => {
            pickerSelect.value = '';
            selectItemDemo(chip.kind, chip.id);
          });
          return btn;
        }),
      );
    } else {
      chipStrip.hidden = true;
      chipStrip.replaceChildren();
    }

    // Inline 111-item live demo dropdown when this page introduces a card category or hazards.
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

    // Update right text leaf with Byrne figure ornament + paced fountain-pen copy.
    folioHead.style.setProperty('--figure-column', (index % 6) * 20 + '%');
    folioHead.style.setProperty('--figure-row', index % 12 < 6 ? '0%' : '100%');
    folioHead.textContent = `III · ${index + 1}`;
    folioHead.setAttribute('aria-label', `Book three, page ${index + 1}`);

    const chapterNumber = chapter.label.split(' · ')[0]!;
    openerTitle.textContent = chapter.running.replace(/^Ch\.\s*[IVX]+\s*·\s*/, '') + '.';
    openerBook.textContent = tutorialLettering(`Book III. Chapter ${chapterNumber}.`);
    openerProp.textContent = tutorialLettering(
      `${page.plate}. ${page.chapter === 'house' ? 'Theorem' : 'Problem'}.`,
    );
    printBookText(heading, page.heading);
    narrate(copy, page.text);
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
          pickerSelect.value = `hazard:${id}`;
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
    rightLeaf.append(margins[index]!);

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
    rightLeaf.scrollTop = 0;

    selectPageDemo();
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
