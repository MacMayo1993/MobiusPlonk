import { BOARDS, boardIdOf, LADDER, TOP_RUNG, type BoardId, type RunState } from '../core/index.ts';

/** The highest ladder step won on each board. A board nobody has won is absent. */
export type LadderMarks = Readonly<Partial<Record<BoardId, number>>>;

export const highestWon = (marks: LadderMarks, board: BoardId): number => marks[board] ?? 0;

/** The hardest step a player may start on this board: one above the last they won. */
export const hardestOpen = (marks: LadderMarks, board: BoardId): number =>
  Math.min(TOP_RUNG, highestWon(marks, board) + 1);

export const stepName = (rung: number): string => `Step ${rung} · ${LADDER[rung - 1]!.name}`;

/** Which board and step a run is on, or '' for the first step of the first board. */
export function runTag(run: RunState): string {
  const board = boardIdOf(run.cabinetId);
  return [
    board !== 'starter' && BOARDS[board].name,
    run.rung !== undefined && run.rung > 1 && `Step ${run.rung}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** What a win leads to: the step it opened, or null once this board's ladder is finished. */
export function stepAfter(run: RunState): number | null {
  const next = (run.rung ?? 1) + 1;
  return next <= TOP_RUNG ? next : null;
}
