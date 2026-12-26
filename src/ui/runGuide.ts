import { GOLD_INKS, middle, ripple, shower } from './sparkle.ts';
import type { Stage, endlessProgress } from '../core/index.ts';
import { button, compactScore, el, score } from './dom.ts';
import { signedScore } from './receiptView.ts';
import { bookMargin } from './bookMargin.ts';
import { guideCompass, PROP_ONE_VIEWBOX, propOneFigure } from './propOne.ts';
import { bookInk, narrate, printBookText, tutorialLettering, type BookText } from './narration.ts';

const bookName = 'Euclid’s Elements of PLÖNK Geometry';

function bookTitle() {
  const title = el('h1', 'guide-book-title');
  title.setAttribute('aria-label', bookName);
  for (const word of ['Euclid’s', 'Elements', 'of', 'PLÖNK Geometry']) {
    title.append(el('span', '', tutorialLettering(word)));
  }
  return title;
}

interface DropRecap {
  quota: number;
  delta: number;
  goal: string;
  left: number;
  remaining: string;
}

function recapHeading(page: HTMLElement, result: DropRecap & { heading: string; points: number }) {
  page.classList.add('drop-recap');
  const caption = el('div', 'recap-line');
  const gain = el('strong', 'recap-gain', `${signedScore(result.delta)} this drop`);
  gain.classList.toggle('is-loss', result.delta < 0);
  caption.append(el('h2', '', result.heading), gain);
  const goal = el('div', 'recap-line recap-goal');
  const left = el('strong', 'recap-left', result.remaining);
  left.classList.toggle('is-last', result.left === 1);
  goal.append(el('strong', '', result.goal), left);
  const progress = el('div', 'recap-line recap-progress');
  const track = el('span', 'recap-track');
  const fill = el('i');
  fill.style.width = `${Math.min(100, (100 * result.points) / result.quota)}%`;
  fill.dataset.goal = String(result.quota);
  track.append(fill);
  progress.append(
    el('span', '', score(result.points)),
    track,
    el('span', '', `Goal ${score(result.quota)}`),
  );
  page.append(caption, goal, progress);
}

/** Show the sheet's round score part way through a count. 1 restores the settled figures. */
export function recapScore(page: HTMLElement, from: number, to: number, progress: number): void {
  const value = Math.round(from + (to - from) * progress);
  // The sheet keeps the result to itself until the board has counted it.
  page.classList.toggle('is-counting', progress === 0);
  const total = page.querySelector('.stage-earned, .recap-progress > span:first-child');
  const text = score(value);
  if (total?.firstChild && total.firstChild.nodeValue !== text) total.firstChild.nodeValue = text;
  const fill = page.querySelector<HTMLElement>('.recap-track i');
  const goal = Number(fill?.dataset.goal);
  if (fill && goal) fill.style.width = `${Math.min(100, (100 * value) / goal)}%`;
}

/** One leaf beneath the settled board for either a continuing drop or a clear. */
export function dropSummaryPage(
  result: {
    heading: string;
    points: number;
    nextLabel: string;
    adjustment: string | null;
    /** Where the PLONKS landed and the cash the drop earned. */
    landed: string | null;
    objective?: string | null;
    milestone?: string;
  } & (DropRecap | { stage: Stage; detail: string }),
  onNext: () => void,
  onStats: () => void,
  onReceipt: () => void,
  featured?: { number: number; points: number; play: () => void; share?: () => void },
) {
  const page = el('section', 'stage-summary');
  if ('quota' in result) recapHeading(page, result);
  else {
    const figure = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    figure.setAttribute('viewBox', PROP_ONE_VIEWBOX);
    figure.setAttribute('aria-hidden', 'true');
    figure.innerHTML = propOneFigure(result.stage);
    const headline = el('div', 'stage-summary-heading');
    const total = score(result.points);
    const earned = el('strong', 'stage-earned', total);
    earned.style.setProperty('--score-length', String(total.length));
    earned.append(el('small', '', ' pts'));
    headline.append(figure, el('h2', '', result.heading), earned);
    page.append(headline);
  }
  if (result.landed) page.append(el('p', 'recap-landed', result.landed));
  if (featured) {
    const replay = button('', 'recap-feature', featured.play);
    const title = 'Top PLONK #' + featured.number;
    const amount = score(featured.points);
    replay.setAttribute(
      'aria-label',
      `Replay ${title}, ${amount} personal points before drop bonuses`,
    );
    replay.title = amount + ' personal points';
    replay.append(
      el('span', '', title),
      el('strong', '', compactScore(featured.points) + ' pts'),
      el('span', 'recap-watch', 'Replay'),
    );
    page.append(replay);
    if (featured.share) {
      const row = el('div', 'recap-row');
      replay.before(row);
      row.append(replay, button('Share clip', 'btn recap-share', featured.share));
    }
  }
  if (result.adjustment) page.append(el('p', 'stage-summary-goal', result.adjustment));
  if (result.objective) page.append(el('p', 'stage-summary-goal', result.objective));
  if (result.milestone) page.append(el('p', 'stage-summary-goal', result.milestone));
  const actions = el('div', 'stage-summary-actions');
  const next = button(result.nextLabel, 'btn btn-primary', onNext);
  next.dataset.autofocus = '';
  if ('detail' in result) next.append(el('small', '', result.detail));
  actions.append(
    button('Receipt', 'btn receipt-open', onReceipt),
    button('Round stats', 'btn', onStats),
    next,
  );
  page.append(actions);
  return page;
}

export interface RoundIntro {
  readonly endless?: ReturnType<typeof endlessProgress>;
  /** Stage within the current level. */
  readonly round: Stage;
  readonly target: number;
  readonly drops: number;
  /** A second requirement beside the score (Hard Closing's columns), or null. */
  readonly objective: string | null;
}

/** One opaque page for the level name, quota and active rules. */
/** The inks of the figure's three steps (propOne.ts). */
const INTRO_INKS = ['#bf5132', '#326c90', '#dfa635'];

export function roundIntroPage(
  intro: RoundIntro & { label: string; title: string; detail: string },
  onBegin: () => void,
) {
  const page = el('section', 'run-guide is-cover round-intro-page');
  const drops = `points in ${intro.drops} ${intro.drops === 1 ? 'drop' : 'drops'}`;
  const begin = button('', 'round-intro-begin', onBegin);
  if (intro.label) begin.append(el('span', 'round-intro-level', intro.label));
  begin.append(el('strong', 'round-intro-name', intro.title));
  const figure = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  figure.setAttribute('class', 'round-intro-figure');
  figure.setAttribute('viewBox', PROP_ONE_VIEWBOX);
  figure.setAttribute('aria-hidden', 'true');
  figure.innerHTML = propOneFigure(intro.round);
  const target = el('span', 'round-intro-target');
  const total = score(intro.target);
  target.style.setProperty('--score-length', String(total.length));
  target.append(el('strong', '', total), el('span', '', drops));
  begin.append(figure, target);
  const cycle = intro.endless;
  if (cycle) {
    const progress = el('span', 'endless-progress');
    const steps = el('span', 'endless-steps', 'Cycle ' + cycle.cycle);
    for (let i = 1; i <= cycle.length; i++) {
      const mark = el(
        'span',
        i === cycle.step ? 'is-current' : i < cycle.step ? 'is-clear' : '',
        String(i),
      );
      mark.setAttribute('aria-hidden', 'true');
      steps.append(mark);
    }
    steps.setAttribute(
      'aria-label',
      `Cycle ${cycle.cycle}, level ${cycle.step} of ${cycle.length}`,
    );
    progress.append(
      steps,
      el(
        'span',
        '',
        `Closing reward · ${cycle.seals} seals${cycle.label ? ' + ' + cycle.label : ''}`,
      ),
    );
    begin.append(progress);
  }
  if (intro.objective) begin.append(el('span', 'round-intro-objective', intro.objective));
  if (intro.detail) begin.append(el('span', 'round-intro-detail', intro.detail));
  begin.append(el('span', 'round-intro-action', 'Begin'));
  page.append(begin);
  // One clock owns both ink and foil. A skipped or cancelled drawing has no ending.
  const stroke = figure.querySelector(intro.round === 3 ? '.prop-one-fill' : '.prop-one-draw');
  stroke?.addEventListener(
    'animationend',
    () => {
      if (figure.closest('[inert]')) return;
      const at = middle(figure.isConnected ? figure : null);
      if (!at) return;
      ripple(at.x, at.y, INTRO_INKS[(intro.round - 1) % 3]!, at.w * 0.42, 0.6);
      const colours = [INTRO_INKS[(intro.round - 1) % 3]!, ...GOLD_INKS];
      shower({ ...at, count: 30, colours, shape: 'foil', speed: 380, wide: at.w * 0.2 });
    },
    { once: true },
  );
  return { page, begin };
}

export interface GuideAnswer {
  readonly label: string;
  /** Optional screen reader explanation for the two cover answers. */
  readonly detail?: string;
  readonly tone?: 'blue' | 'gold' | 'red';
  readonly onChoose: () => void;
}

function coverButton(answer: GuideAnswer): HTMLButtonElement {
  const tile = button(
    tutorialLettering(answer.label),
    answer.tone ? `guide-tile guide-answer tone-${answer.tone}` : 'btn',
    answer.onChoose,
  );
  tile.setAttribute('aria-label', answer.label);
  if (answer.detail) tile.setAttribute('aria-description', answer.detail);
  return tile;
}

/** The live cabinet becomes the illustration on the open page. */
export function mountRunGuide(
  root: HTMLElement,
  board: HTMLElement,
  onMint: () => void,
  onIndex?: () => void,
) {
  const boardHome = document.createComment('cabinet position');
  board.after(boardHome);
  const rail = el('div', 'practice-rail');
  rail.hidden = true;
  const panel = el('section', 'run-guide is-cover');
  panel.setAttribute('aria-label', bookName);
  const cover = el('header', 'guide-title-page');
  // The cover scrolls independently of the choices on short landscape screens.
  cover.tabIndex = 0;
  const title = bookTitle();
  const compass = guideCompass();
  const preface = el('p', 'guide-preface');
  cover.append(title, compass, preface);

  const plate = el('div', 'guide-plate');
  plate.append(rail);
  const runningHead = el('header', 'guide-running-head');
  runningHead.append(
    el('span', '', tutorialLettering('Euclid’s Elements')),
    el('span', '', tutorialLettering('PLÖNK Geometry')),
  );
  const leaves = el('div', 'guide-leaves');
  leaves.setAttribute('aria-label', 'Walkthrough notes');
  leaves.tabIndex = 0;
  const notes = el('ol', 'guide-notes');
  const folio = el('span', 'guide-page-number');
  leaves.append(folio, notes);
  let opened = false;
  let current = -1;
  let label = '';
  let action: (() => void) | null = null;
  let practicePage = false;
  function turn(index: number) {
    const previous = notes.children[current];
    if (previous) {
      (previous as HTMLElement).hidden = true;
    }
    const entry = notes.children[index] as HTMLElement;
    entry.hidden = false;
    entry.classList.toggle('turn-back', index < current);
    current = index;
    folio.style.setProperty('--figure-column', (current % 6) * 20 + '%');
    folio.style.setProperty('--figure-row', current % 12 < 6 ? '0%' : '100%');
    folio.textContent = 'I · ' + (current + 1);
    folio.setAttribute('aria-label', 'Book one, page ' + (current + 1));
    leaves.scrollTop = 0;
    const reviewing = current < notes.children.length - 1;
    const active = document.activeElement;
    back.disabled = current <= 0;
    back.hidden = false;
    next.hidden = !reviewing && practicePage;
    next.textContent = tutorialLettering(reviewing ? 'Next page' : label);
    next.setAttribute('aria-label', reviewing ? 'Next page' : label);
    next.setAttribute('aria-disabled', String(!reviewing && !action));
    if (active === back && back.disabled) next.focus();
    if (active === next && next.hidden) leaves.focus();
  }
  function inscribe(heading: BookText, text: BookText) {
    const entry = el('li');
    const headingNode = el('h2');
    printBookText(headingNode, heading);
    const line = el('p');
    entry.append(headingNode, line, bookMargin());
    notes.append(entry);
    printBookText(line, text);
    turn(notes.children.length - 1);
  }
  const back = button('Back', 'btn', () => turn(current - 1));
  back.hidden = true;
  const next = button('', 'btn btn-primary', () => {
    if (current < notes.children.length - 1) {
      turn(current + 1);
      return;
    }
    if (!action) return;
    const advance = action;
    action = null;
    next.setAttribute('aria-disabled', 'true');
    if (!opened) {
      opened = true;
      panel.classList.remove('is-cover');
      plate.append(board);
    }
    advance();
  });
  const actions = el('div', 'run-guide-actions');
  actions.append(
    back,
    next,
    ...(onIndex ? [button(tutorialLettering('Index'), 'btn', onIndex)] : []),
    button(tutorialLettering('Mint'), 'btn', onMint),
  );
  folio.setAttribute('aria-live', 'polite');
  notes.setAttribute('aria-live', 'polite');
  // Cover questions: their own row of answers in place of the page controls.
  const choices = el('nav', 'run-guide-actions guide-choices is-tiles');
  choices.hidden = true;
  panel.append(cover, runningHead, plate, leaves, actions, choices);
  root.append(panel);
  return {
    rail,
    next,
    close() {
      boardHome.replaceWith(board);
      panel.remove();
    },
    ask(text: BookText, answers: readonly GuideAnswer[], headline = false) {
      action = null;
      preface.classList.toggle('is-headline', headline);
      preface.hidden = false;
      narrate(preface, text);
      actions.hidden = true;
      choices.hidden = false;
      choices.setAttribute('aria-label', 'Answers');
      choices.replaceChildren(...answers.map(coverButton));
      choices.querySelector('button')?.focus();
    },
    show(heading: BookText, text: BookText, nextLabel: string, advance: () => void) {
      preface.hidden = false;
      preface.classList.remove('is-headline');
      actions.hidden = false;
      choices.hidden = true;
      action = advance;
      label = nextLabel;
      practicePage = false;
      if (opened) inscribe(heading, text);
      else narrate(preface, text);
      next.textContent = tutorialLettering(label);
      next.setAttribute('aria-label', label);
      next.setAttribute('aria-disabled', 'false');
    },
    prompt(heading: BookText, text: BookText) {
      action = null;
      practicePage = true;
      inscribe(heading, text);
    },
  };
}

// Copperplate-style figures for the Mint chapter.
const bronze = '<circle r="15"/><circle r="12"/><circle r="6"/><circle r="2.5"/>';
const mintPages = [
  {
    title: 'Earn brass',
    figure: `<path d="M54 18v16l34 29v13h24V63l34-29V18m-92 5h92"/><g transform="translate(84 16) scale(.8)">${bronze}</g><g transform="translate(116 16) scale(.8)">${bronze}</g><path d="M100 79v10" stroke-dasharray="2 3"/><g transform="translate(100 105) scale(.75)">${bronze}</g>`,
    text: [
      'Automatic drops earn ',
      bookInk('points', 'brass'),
      '. Collect your earnings when you return.',
    ],
  },
  {
    title: 'Buy & merge',
    figure: `<g transform="translate(53 31)">${bronze}</g><g transform="translate(147 31)">${bronze}</g><path d="m54 51 36 23m56-23-36 23" stroke-dasharray="3 3"/><g transform="translate(100 94)"><circle r="22"/><circle r="18"/><path d="M4-12a12 12 0 1 0 8 16A13 13 0 0 1 4-12Z"/></g>`,
    text: ['Spend ', bookInk('points', 'brass'), ' on PLONKS.\nMerge two of the same tier.'],
  },
  {
    title: 'Upgrade your board',
    figure:
      '<g><circle cx="58" cy="36" r="6"/><circle cx="100" cy="36" r="6"/><circle cx="142" cy="36" r="6"/><circle cx="58" cy="92" r="6"/><circle cx="100" cy="92" r="6"/><circle cx="142" cy="92" r="6"/><circle cx="79" cy="64" r="6"/><circle cx="121" cy="64" r="15"/><circle cx="121" cy="64" r="12"/><path d="m115 68 6-5 6 5m-12-6 6-5 6 5"/></g>',
    text: [
      'Spend ',
      bookInk('points', 'brass'),
      ' on rack slots, a faster hopper or peg upgrades.',
    ],
  },
  {
    title: 'Earn seals',
    figure:
      '<g transform="translate(100 48)"><path d="M-19 24l-12 39 15-8 8 13 8-40M19 24l12 39-15-8-8 13-8-40"/><circle r="32"/><circle r="27"/><circle r="23" stroke-dasharray="1 4"/><path d="m0-16 5 11 13 2-10 9 2 13L0 12l-10 7 2-13-10-9 13-2Z"/></g>',
    text: [
      'Clear levels in ',
      bookInk('blue', 'PLÖNK'),
      ' for seals. Spend 10 in the ',
      bookInk('red', 'Shoppe'),
      ' for a Peg Pack.',
    ],
  },
  {
    title: 'Bring a Mint peg',
    figure:
      '<circle cx="48" cy="62" r="23"/><path d="M78 62h44m-12-12 12 12-12 12"/><rect x="132" y="32" width="52" height="60" rx="5"/><circle cx="158" cy="62" r="14"/>',
    text: [
      'Start a Contract with one invention. A single peg raises goals by 15%, a pair by 30%. After level 3, trade the free pack for a Mint peg before rerolling.',
    ],
  },
] as const;

export function mintIntroBody(
  payout: number,
  awayBrass: string | null,
  onDone: () => void,
  onGuide?: () => void,
) {
  const book = el('section', 'run-guide mint-intro');
  const header = el('header', 'guide-running-head');
  header.append(
    el('span', '', tutorialLettering('Euclid’s Elements')),
    el('span', '', tutorialLettering('Book II · The Mint')),
  );
  const reader = el('div', 'mint-reader');
  reader.tabIndex = 0;
  reader.dataset.autofocus = '';
  reader.setAttribute('role', 'region');
  reader.setAttribute('aria-labelledby', 'mint-chapter-heading');
  const leaf = el('article', 'mint-leaf');
  const heading = el('h1');
  heading.id = 'mint-chapter-heading';
  const figure = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  figure.setAttribute('viewBox', '0 0 200 120');
  figure.setAttribute('aria-hidden', 'true');
  const copy = el('p', 'guide-preface');
  const record = el('p', 'mint-book-record');
  printBookText(record, [
    'Practice drop · ',
    bookInk('points', `${payout.toLocaleString('en-US')} PLONKS`),
    awayBrass ? `\nAway earnings · +${awayBrass} brass` : '',
  ]);
  const margins = mintPages.map(() => bookMargin());
  leaf.append(heading, figure, copy, record);
  reader.append(leaf);
  const actions = el('nav', 'run-guide-actions');
  actions.setAttribute('aria-label', 'Mint chapter navigation');
  let index = 0;
  const back = button('Back', 'btn', () => turn(index - 1));
  const next = button('Next', 'btn btn-primary', () => turn(index + 1));
  const guide = onGuide ? button(tutorialLettering('Field Guide'), 'btn', onGuide) : null;
  if (guide) guide.setAttribute('aria-label', 'Field Guide');
  const done = button(tutorialLettering('Explore Mint'), 'btn', onDone);
  done.setAttribute('aria-label', 'Explore Mint');
  const folio = el('span', 'mint-folio');
  actions.append(folio, back, next, ...(guide ? [guide] : []), done);
  book.append(header, reader, actions);
  function turn(page: number) {
    leaf.classList.toggle('turn-back', page < index);
    index = page;
    const chapter = mintPages[index]!;
    heading.textContent = tutorialLettering(chapter.title);
    figure.innerHTML = `<g fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${chapter.figure}</g>`;
    printBookText(copy, chapter.text);
    leaf.querySelector('.book-margin')?.remove();
    leaf.append(margins[index]!);
    leaf.getAnimations().forEach((animation) => {
      if (animation instanceof CSSAnimation && animation.animationName === 'leaf-turn') {
        animation.currentTime = 0;
      }
    });
    record.hidden = index !== 0;
    back.hidden = index === 0;
    next.hidden = index === mintPages.length - 1;
    if (guide) guide.hidden = !next.hidden;
    done.classList.toggle('btn-primary', next.hidden);
    folio.textContent = `${index + 1} / ${mintPages.length}`;
    reader.scrollTop = 0;
    reader.focus({ preventScroll: true });
  }
  turn(0);
  return book;
}
