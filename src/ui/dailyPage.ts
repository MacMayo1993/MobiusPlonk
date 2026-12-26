import { GOLD_INKS, middle, PLONK_INKS, rays, shower } from './sparkle.ts';
import type { RelicId } from '../core/index.ts';
import { button, el, score } from './dom.ts';
import { cardFace } from './workshop.ts';
import './daily.css';

export interface DailyIntro {
  readonly relics: readonly { readonly id: RelicId; readonly name: string }[];
  readonly drops: number;
}

/** The day's cards and rules. The goal arrives a moment later; `ready` lights the button. */
export function dailyIntroBody(
  intro: DailyIntro,
  handlers: { onCard(id: RelicId): void; onPlay(): void },
): { body: HTMLElement; ready(goal: number): void } {
  const body = el('div', 'modal-body daily-intro');
  const cards = el('div', 'daily-cards');
  for (const { id, name } of intro.relics) {
    const card = button('', 'daily-card', () => handlers.onCard(id));
    card.setAttribute('aria-label', `${name}, details`);
    card.append(cardFace('relic', id));
    cards.append(card);
  }
  const goal = el('p', 'daily-goal', 'Setting the goal…');
  goal.setAttribute('role', 'status');
  const play = button('Play today’s try', 'btn btn-primary btn-wide', handlers.onPlay);
  play.disabled = true;
  play.dataset.autofocus = '';
  body.append(
    cards,
    goal,
    el(
      'p',
      'daily-rules',
      `${intro.drops} drops, one try. Everyone gets this board today. Cash does not count.`,
    ),
    play,
  );
  return {
    body,
    ready(target) {
      goal.textContent = `Goal ${score(target)}`;
      play.disabled = false;
    },
  };
}

export interface DailyResultModel {
  readonly score: number;
  readonly goal: number;
  readonly drops: readonly number[];
  readonly streak: number;
  readonly played: number;
  readonly beaten: number;
  /** Until the next board, "5 h 12 min". */
  readonly next: string;
}

export interface DailyResultHandlers {
  /** Make a clip of the best PLONK, while its replay is still held. */
  readonly onClip: (() => void) | null;
  onShare(note: (text: string) => void): void;
  onDone(): void;
}

export function dailyResultBody(model: DailyResultModel, handlers: DailyResultHandlers) {
  const body = el('div', 'modal-body daily-result');
  const won = model.score >= model.goal;
  body.classList.toggle('is-won', won);
  body.append(
    el('strong', 'daily-score', score(model.score)),
    el(
      'p',
      'daily-goal',
      won
        ? `Goal ${score(model.goal)} beaten`
        : `${score(model.goal - model.score)} short of ${score(model.goal)}`,
    ),
  );
  const most = Math.max(1, ...model.drops);
  const bars = el('ol', 'daily-bars');
  model.drops.forEach((points, i) => {
    const row = el('li');
    row.setAttribute('aria-label', `Drop ${i + 1}: ${score(points)}`);
    const bar = el('i');
    bar.style.setProperty('--share', String(Math.max(0, points / most)));
    row.append(el('span', '', `Drop ${i + 1}`), bar, el('b', '', score(points)));
    bars.append(row);
  });
  const stats = el('p', 'daily-stats');
  stats.append(
    el('span', '', `${model.streak} ${model.streak === 1 ? 'day' : 'days'} in a row`),
    el('span', '', `${model.beaten} of ${model.played} goals beaten`),
  );
  const note = el('p', 'daily-rules', `Next board in ${model.next}`);
  note.setAttribute('role', 'status');
  const actions = el('div', 'modal-actions daily-actions');
  const share = button('Share result', 'btn btn-primary', () =>
    handlers.onShare((text) => (note.textContent = text)),
  );
  share.dataset.autofocus = '';
  actions.append(share);
  if (handlers.onClip) actions.append(button('Share clip', 'btn', handlers.onClip));
  actions.append(button('Done', 'btn', handlers.onDone));
  body.append(bars, stats, note, actions);
  // The goal is beaten as the last bar fills (daily-bar in daily.css).
  if (won)
    window.setTimeout(() => {
      const at = middle(body.isConnected ? body.querySelector('.daily-score') : null);
      if (!at) return;
      rays(at.x, at.y, '#ffcf5c', 190, 1, true);
      const colours = [...PLONK_INKS, ...GOLD_INKS];
      shower({ ...at, count: 60, colours, shape: 'disc', speed: 520, wide: at.w / 3 });
    }, 700);
  return body;
}
