import {
  STAGES,
  stageQuota,
  formatMilli,
  HAZARD_IDS,
  HAZARDS,
  PARTS,
  PLAIN_PEG,
  ROUNDS,
  SEAM_CROSSING,
  STAMPS,
  STARTER_CABINET,
  type HazardId,
  type PartId,
  type StampId,
} from '../core/index.ts';
import { button, el } from './dom.ts';
import { narrate, tutorialLettering } from './narration.ts';
import { itemArt } from './workshopArt.ts';

/**
 * The tutorial: ten short steps, each a small moving diagram of the board and two or three
 * sentences. Figures are drawn on a 240 × 150 board in the cabinet's own colours; they move with
 * SVG motion, which is stripped (leaving each figure at its telling pose) under reduced motion.
 * Every number is read from core content, so the tutorial cannot drift from the rules.
 */

const COBALT = '#6da8d9';
const VERMILION = '#d9815e';
const GOLD = '#dfb459';
const STEEL = '#b9b3ab';
const INK = '#efeae2';
const MUTED = '#716c63';
const BOARD = '#19150f';
const MONEY = '#65b893';

export interface TutorialColours {
  readonly hazard: (id: HazardId) => string;
}

interface Step {
  readonly title: string;
  readonly text: string;
  readonly figure: () => SVGSVGElement | HTMLElement;
}

const SVG = 'http://www.w3.org/2000/svg';

function figure(markup: string, label: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 240 150');
  svg.setAttribute('class', 'tut-figure');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.innerHTML = markup;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const node of svg.querySelectorAll('animate, animateMotion, animateTransform'))
      node.remove();
  }
  return svg;
}

/** The board: rails (red left, blue right), a peg field and a row of bins top and bottom. */
function board(rows = 4): string {
  let pegs = '';
  for (let r = 0; r < rows; r++) {
    const y = 42 + r * (66 / Math.max(1, rows - 1));
    const count = r % 2 ? 7 : 6;
    for (let c = 0; c < count; c++) {
      const x = r % 2 ? 72 + c * 16 : 80 + c * 16;
      pegs += `<circle cx="${x}" cy="${y.toFixed(1)}" r="2.6" fill="${STEEL}"/>`;
    }
  }
  const bins = (y: number) =>
    Array.from(
      { length: 6 },
      (_, i) =>
        `<rect x="${72 + i * 16.3}" y="${y}" width="15" height="10" rx="1.5" fill="none" stroke="${MUTED}"/>`,
    ).join('');
  return (
    `<rect x="64" y="14" width="112" height="122" rx="4" fill="${BOARD}" stroke="${MUTED}"/>` +
    `<rect x="58" y="14" width="6" height="122" rx="2" fill="${VERMILION}" opacity="0.8"/>` +
    `<rect x="176" y="14" width="6" height="122" rx="2" fill="${COBALT}" opacity="0.8"/>` +
    bins(18) +
    bins(122) +
    pegs
  );
}

/** A disc: blue (one dot) or red (two bars), as on the board. */
const disc = (face: 0 | 1, x = 0, y = 0, r = 5.5): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${face ? VERMILION : COBALT}" stroke="${INK}" stroke-width="1"/>` +
  (face
    ? `<path d="M${x - 2} ${y - 2.4}V${y + 2.4}M${x + 2} ${y - 2.4}V${y + 2.4}" stroke="${INK}" stroke-width="1.2"/>`
    : `<circle cx="${x}" cy="${y}" r="1.4" fill="${INK}"/>`);

const motion = (path: string, dur: number, extra = ''): string =>
  `<animateMotion dur="${dur}s" repeatCount="indefinite" path="${path}" ${extra}/>`;

const text = (x: number, y: number, s: string, colour = INK, size = 9, anchor = 'middle') =>
  `<text x="${x}" y="${y}" fill="${colour}" font-size="${size}" text-anchor="${anchor}">${tutorialLettering(s)}</text>`;

const chips = PLAIN_PEG.cobaltChips;
const mult = formatMilli(PLAIN_PEG.vermilionMultMilli);
const crossChips = SEAM_CROSSING.chips;
const crossMult = formatMilli(SEAM_CROSSING.multMilli);

/** The first sentence of a summary, for a caption: "+35 chips". */
const lead = (summary: string): string => summary.split(/\.(\s|$)/)[0]!;

/** A row of item cards (part, stamp) with a caption under each. */
function shelf(items: readonly { id: PartId | StampId; caption: string }[]): HTMLElement {
  const row = el('div', 'tut-shelf');
  for (const item of items) {
    const card = el('div', 'tut-item');
    const name = item.id in PARTS ? PARTS[item.id as PartId].name : STAMPS[item.id as StampId].name;
    card.append(
      itemArt(item.id),
      el('b', '', tutorialLettering(name)),
      el('span', 'item-description', tutorialLettering(item.caption)),
    );
    row.append(card);
  }
  return row;
}

function steps(colours: TutorialColours): Step[] {
  const bins = STARTER_CABINET.bins.map((b) => b.label);
  const first = ROUNDS[0]!;
  return [
    {
      title: 'Blue falls, red rises',
      text: 'Blue falls. Red rises.',
      figure: () =>
        figure(
          board() +
            `<g>${disc(0)}${motion('M104 10 L100 50 L108 82 L102 126', 3.2)}</g>` +
            `<g>${disc(1)}${motion('M140 140 L144 100 L136 70 L142 24', 3.2)}</g>` +
            `<path d="M30 50V100" stroke="${COBALT}" stroke-width="2"/><path d="M25 94L30 102L35 94" fill="none" stroke="${COBALT}" stroke-width="2"/>` +
            text(30, 40, 'blue', COBALT) +
            `<path d="M210 100V50" stroke="${VERMILION}" stroke-width="2"/><path d="M205 56L210 48L215 56" fill="none" stroke="${VERMILION}" stroke-width="2"/>` +
            text(210, 112, 'red', VERMILION),
          'A blue PLONK falls to the bottom bins while a red PLONK rises to the top bins.',
        ),
    },
    {
      title: 'Go off the side to switch',
      text: `Cross a side rail to flip faces. Earn +${crossChips} PLONKS and +${crossMult} multiplier.`,
      figure: () =>
        figure(
          board() +
            // The band behind: from the left rail round the back to the right rail.
            `<path d="M58 70 C20 70 20 4 120 4 C220 4 220 70 182 70" fill="none" stroke="${MUTED}" stroke-dasharray="3 3"/>` +
            `<g>${disc(0)}${motion('M110 30 L80 60 L58 70 C20 70 20 4 120 4 C220 4 220 70 182 70', 3.6, 'keyPoints="0;1" keyTimes="0;1" calcMode="linear"')}<animate attributeName="opacity" values="1;1;0;0" keyTimes="0;0.5;0.5;1" dur="3.6s" repeatCount="indefinite"/></g>` +
            `<g opacity="0">${disc(1)}${motion('M110 30 L80 60 L58 70 C20 70 20 4 120 4 C220 4 220 70 182 70', 3.6)}<animate attributeName="opacity" values="0;0;1;1" keyTimes="0;0.5;0.5;1" dur="3.6s" repeatCount="indefinite"/></g>` +
            text(120, 146, `+${crossChips} PLONKS  +${crossMult} mult`, GOLD),
          'A blue PLONK leaves through the left rail, rides round the back and returns through the right rail as a red PLONK.',
        ),
    },
    {
      title: 'PLONKS × multiplier',
      text: `Blue hits add ${chips} PLONKS. Red hits add ${mult} multiplier. Score = PLONKS × multiplier.`,
      figure: () =>
        figure(
          `<circle cx="50" cy="40" r="6" fill="${STEEL}"/>` +
            `<g>${disc(0, 36, 26)}<animateTransform attributeName="transform" type="translate" values="0 0;8 6;0 0" dur="1.6s" repeatCount="indefinite"/></g>` +
            text(50, 62, `+${chips} PLONKS`, COBALT) +
            `<circle cx="190" cy="40" r="6" fill="${STEEL}"/>` +
            `<g>${disc(1, 204, 54)}<animateTransform attributeName="transform" type="translate" values="0 0;-8 -6;0 0" dur="1.6s" repeatCount="indefinite"/></g>` +
            text(190, 70, `+${mult} mult`, VERMILION) +
            `<rect x="14" y="92" width="64" height="40" rx="5" fill="none" stroke="${MUTED}"/>` +
            text(46, 106, 'PLONKS', MUTED, 8) +
            text(46, 124, '40', COBALT, 14) +
            text(88, 118, '×', MUTED, 12) +
            `<rect x="98" y="92" width="56" height="40" rx="5" fill="none" stroke="${MUTED}"/>` +
            text(126, 106, 'Mult', MUTED, 8) +
            text(126, 124, '2.50', VERMILION, 14) +
            text(164, 118, '=', MUTED, 12) +
            `<rect x="174" y="92" width="56" height="40" rx="5" fill="${GOLD}"/>` +
            text(202, 106, 'Pays', BOARD, 8) +
            text(202, 124, '100', BOARD, 14),
          'A blue PLONK hitting a peg adds PLONKS and a red PLONK adds multiplier; 40 PLONKS times 2.50 pays 100.',
        ),
    },
    {
      title: 'Where it lands',
      text: 'Land in a bin to gain PLONKS, multiplier, or cash.',
      figure: () =>
        figure(
          bins
            .map((label, i) => {
              const x = 20 + i * 35;
              const colour = label.startsWith('×')
                ? VERMILION
                : label.includes('$')
                  ? MONEY
                  : COBALT;
              return (
                `<rect x="${x}" y="96" width="32" height="26" rx="3" fill="none" stroke="${colour}" stroke-width="1.5"/>` +
                text(x + 16, 113, label, colour, 9)
              );
            })
            .join('') +
            `<g>${disc(0)}${motion('M90 10 L82 40 L96 70 L88 108', 2.4, 'fill="freeze"')}</g>` +
            text(120, 142, 'PLONKS × multiplier, then the bin', MUTED, 8),
          'A PLONK falls into one of six bins labelled with what each adds.',
        ),
    },
    {
      title: 'Aim with the meter',
      text: 'Press Drop, Space, or tap the board. Hit the gold notch to launch from both ends at the same spot.',
      figure: () =>
        figure(
          `<rect x="20" y="60" width="200" height="30" rx="6" fill="none" stroke="${MUTED}"/>` +
            `<rect x="70" y="61" width="14" height="28" fill="${GOLD}"/>` +
            text(77, 104, '+1 PLONK', GOLD, 8) +
            `<g>${disc(0, 0, 75, 8)}${motion('M28 0 L212 0 L28 0', 3)}</g>` +
            text(120, 40, 'stop it where you want it to fall', MUTED, 8),
          'A PLONK sweeps back and forth over the gold notch.',
        ),
    },
    {
      title: 'Parts build your engine',
      text: 'Install parts between rounds to boost PLONKS or multiplier.',
      figure: () =>
        shelf([
          { id: 'mint', caption: lead(PARTS.mint.summary) },
          { id: 'furnace', caption: lead(PARTS.furnace.summary) },
          { id: 'glassPeg', caption: lead(PARTS.glassPeg.summary) },
        ]),
    },
    {
      title: 'Combos',
      text: 'Chain Bell triggers nearby pegs. Echo Chamber doubles the next part’s score. Tracing Peg copies its right neighbor.',
      figure: () =>
        shelf([
          { id: 'chainBell', caption: 'Fires its neighbours' },
          { id: 'echoChamber', caption: 'Next part scores twice' },
          { id: 'tracingPeg', caption: 'Copies the part to its right' },
        ]),
    },
    {
      title: 'Motifs',
      text: 'Give any peg a motif: a style of art or mathematics. It stays when you swap the part.',
      figure: () =>
        shelf([
          { id: 'euclidean', caption: '+30 PLONKS on every hit' },
          { id: 'abstract', caption: '×1.25 first hit, then +0.25 mult' },
          { id: 'minimalist', caption: 'Pays when PLONKS go round it' },
        ]),
    },
    {
      title: 'The house fights back',
      text: 'Avoid red-ringed hazards. Rounds 5 and 10 have boss rules.',
      figure: () => {
        const list = el('div', 'tut-hazards');
        for (const id of HAZARD_IDS) {
          const row = el('div', 'tut-hazard');
          const gem = el('span', 'codex-gem codex-hazard');
          gem.style.setProperty('--part', colours.hazard(id));
          const words = el('div', '');
          words.append(
            el('b', '', tutorialLettering(HAZARDS[id].name)),
            el('span', 'item-description', tutorialLettering(HAZARDS[id].summary)),
          );
          row.append(gem, words);
          list.append(row);
        }
        return list;
      },
    },
    {
      title: 'Clear the quota',
      text: `Beat Preview, Gala and Closing with 2, 3 and 4 drops. Shop after Closing. Clear all ${ROUNDS.length} rounds to win.`,
      figure: () =>
        figure(
          text(20, 40, 'Quota', MUTED, 9, 'start') +
            text(220, 40, stageQuota(first.quota, 1, 1).toLocaleString('en-US'), INK, 9, 'end') +
            `<rect x="20" y="48" width="200" height="10" rx="5" fill="none" stroke="${MUTED}"/>` +
            `<rect x="20" y="48" width="0" height="10" rx="5" fill="${GOLD}"><animate attributeName="width" values="0;60;60;120;120;200;200" keyTimes="0;0.15;0.3;0.45;0.6;0.75;1" dur="4s" repeatCount="indefinite"/></rect>` +
            Array.from(
              { length: STAGES[1].drops },
              (_, i) =>
                `<rect x="${78 + i * 18}" y="78" width="12" height="18" rx="3" fill="${INK}"><animate attributeName="opacity" values="1;1;0.2;0.2" keyTimes="0;${(0.15 + i * 0.3).toFixed(2)};${(0.16 + i * 0.3).toFixed(2)};1" dur="4s" repeatCount="indefinite"/></rect>`,
            ).join('') +
            text(120, 112, 'drops', MUTED, 8) +
            text(120, 136, 'opening cleared → raise', GOLD, 9),
          'The quota bar fills with each drop until the stage is cleared, with drops to spare.',
        ),
    },
  ];
}

/** The tutorial as a dialog body: one step at a time, with Back, Next and dots. */
export function tutorialBody(colours: TutorialColours, onDone: () => void): HTMLElement {
  const all = steps(colours);
  const body = el('div', 'modal-body tutorial');
  const stage = el('div', 'tut-stage');
  const title = el('h3', 'tut-title');
  const copy = el('p', 'tut-text');
  const count = el('span', 'tut-count');
  const dots = el('div', 'tut-dots');
  dots.setAttribute('aria-hidden', 'true');
  const back = button('BACK', 'btn', () => show(index - 1));
  const next = button('NEXT', 'btn btn-primary', () =>
    index === all.length - 1 ? onDone() : show(index + 1),
  );
  next.dataset.autofocus = '';
  const nav = el('div', 'tut-nav');
  nav.append(back, dots, next);
  const live = el('div', 'tut-live tutorial-glass');
  live.setAttribute('aria-live', 'polite');
  live.append(count, title, copy);
  body.append(stage, live, nav);
  body.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' && index < all.length - 1) show(index + 1);
    else if (event.key === 'ArrowLeft' && index > 0) show(index - 1);
    else return;
    event.preventDefault();
    event.stopPropagation();
  });

  let index = 0;
  const show = (i: number): void => {
    index = Math.max(0, Math.min(all.length - 1, i));
    const step = all[index]!;
    stage.replaceChildren(step.figure());
    title.textContent = tutorialLettering(step.title);
    narrate(copy, step.text);
    count.textContent = tutorialLettering(`${index + 1} of ${all.length}`);
    dots.replaceChildren(...all.map((_, j) => el('i', j === index ? 'tut-dot is-on' : 'tut-dot')));
    back.disabled = index === 0;
    next.textContent = index === all.length - 1 ? 'PLAY' : 'NEXT';
  };
  show(0);
  return body;
}
