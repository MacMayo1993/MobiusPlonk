import { BOARD_IDS, BOARDS, LADDER, TOP_RUNG, type BoardId } from '../core/index.ts';
import { hardestOpen, highestWon, type LadderMarks } from '../app/ladder.ts';
import { cardName, rewardFor } from '../app/unlocks.ts';
import { button, el } from './dom.ts';

/** The board and ladder step a new run starts on. */
export interface RunChoice {
  readonly board: BoardId;
  readonly rung: number;
}

interface Option<T> {
  readonly value: T;
  readonly text: string;
  readonly small: string;
}

function choices<T extends string | number>(
  label: string,
  className: string,
  options: readonly Option<T>[],
  onPick: (value: T) => void,
) {
  const row = el('div', `setting run-choice ${className}`);
  const group = el('div', 'segmented');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);
  const keys = options.map(({ value, text, small }) => {
    const key = button('', 'segment', () => onPick(value));
    key.setAttribute('role', 'radio');
    const mark = el('small', '', small);
    key.append(el('span', '', text), mark);
    return { value, key, mark };
  });
  group.append(...keys.map((k) => k.key));
  row.append(el('span', 'setting-name', label), group);
  return { row, keys };
}

/**
 * Board, step and Play for a new run. A locked step can still be read, so the player sees what is
 * ahead, but only an open one can be played. `openAll` opens every step, for testing.
 */
export function runPicker(
  first: RunChoice,
  marks: LadderMarks,
  openAll: boolean,
  onPlay: (choice: RunChoice) => void,
): { nodes: HTMLElement[]; play: HTMLButtonElement } {
  let { board, rung } = first;
  const limit = (id: BoardId): number => (openAll ? TOP_RUNG : hardestOpen(marks, id));
  rung = Math.min(rung, limit(board));

  const boards = choices(
    'Board',
    'run-boards',
    BOARD_IDS.map((id) => ({
      value: id,
      text: BOARDS[id].name,
      small: `${highestWon(marks, id)} of ${TOP_RUNG} won`,
    })),
    (id) => {
      board = id;
      rung = Math.min(rung, limit(id));
      paint();
    },
  );
  const steps = choices(
    'Difficulty',
    'run-steps',
    LADDER.map((_, i) => ({ value: i + 1, text: String(i + 1), small: '' })),
    (n) => {
      rung = n;
      paint();
    },
  );
  const boardNote = el('p', 'run-note');
  const stepNote = el('p', 'run-note');
  for (const note of [boardNote, stepNote]) note.setAttribute('aria-live', 'polite');
  const play = button('Play', 'btn contract-btn-standard btn-wide', () => onPlay({ board, rung }));
  const where = el('small', 'contract-progress');
  play.append(where);

  function paint(): void {
    const open = limit(board);
    const won = highestWon(marks, board);
    for (const { value, key } of boards.keys)
      key.setAttribute('aria-checked', String(value === board));
    for (const { value, key, mark } of steps.keys) {
      const state = value <= won ? 'won' : value <= open ? 'open' : 'locked';
      key.setAttribute('aria-checked', String(value === rung));
      key.setAttribute('aria-label', `Step ${value}, ${LADDER[value - 1]!.name}, ${state}`);
      key.dataset.state = state;
      mark.textContent = state === 'won' ? '✓' : state === 'locked' ? '–' : '';
    }
    const { name, rule } = LADDER[rung - 1]!;
    const locked = rung > open;
    const reward = rewardFor({ ladder: marks }, board, rung);
    boardNote.textContent = BOARDS[board].summary;
    stepNote.replaceChildren(
      el('strong', '', `${name}.`),
      ` ${rule}`,
      rung === 3
        ? ' Step 2 still applies.'
        : rung > 3
          ? ` Steps 2 to ${rung - 1} still apply.`
          : '',
      reward ? ` Earns ${cardName(reward)}.` : '',
    );
    play.disabled = locked;
    where.textContent = locked
      ? `Win step ${rung - 1} on ${BOARDS[board].name} first`
      : `${BOARDS[board].name} · Step ${rung}`;
  }
  paint();
  return { nodes: [boards.row, boardNote, steps.row, stepNote, play], play };
}
