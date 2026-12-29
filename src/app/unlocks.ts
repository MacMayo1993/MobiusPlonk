import {
  BOARD_IDS,
  boardIdOf,
  CARD_UNLOCKS,
  DISCS,
  LADDER,
  lockedCards,
  PARTS,
  RELICS,
  ROUNDS,
  STAMPS,
  stepCard,
  type BoardId,
  type CollectibleId,
  type Feats,
  type RunState,
} from '../core/index.ts';
import { highestWon } from './ladder.ts';

const NAMES = { ...PARTS, ...RELICS, ...DISCS, ...STAMPS } as Readonly<
  Record<CollectibleId, { readonly name: string }>
>;
export const cardName = (id: CollectibleId): string => NAMES[id].name;

/** "Washer, Turnstile and Polarity Polish". */
export function cardNames(ids: readonly CollectibleId[]): string {
  const names = ids.map(cardName);
  return names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
}

/** The level that earns a card. Ladder steps come after every level. */
function levelOf(id: CollectibleId): number {
  const earn = CARD_UNLOCKS[id].earn;
  return earn && 'level' in earn ? earn.level : ROUNDS.length + 1;
}

/** Cards one set of feats has that another had not. */
export function earnedBetween(before: Feats, after: Feats): CollectibleId[] {
  const still = new Set(lockedCards(after));
  return lockedCards(before).filter((id) => !still.has(id));
}

/** Cards that were locked when this run began and are ready for the next one, hardest earned first. */
export function readyNext(run: Pick<RunState, 'locked'>, feats: Feats): CollectibleId[] {
  const still = new Set(lockedCards(feats));
  return (run.locked ?? []).filter((id) => !still.has(id)).sort((a, b) => levelOf(b) - levelOf(a));
}

export interface NextCards {
  /** What to do, as the Card Index words it. */
  readonly how: string;
  readonly ids: readonly CollectibleId[];
}

/** The closest cards still to earn: the lowest level, then this board's next step, then another's. */
export function nextCards(feats: Feats, cabinetId: string): NextCards | null {
  const locked = lockedCards(feats);
  const level = Math.min(...locked.map(levelOf));
  if (level <= ROUNDS.length)
    return { how: `Clear Level ${level}.`, ids: locked.filter((id) => levelOf(id) === level) };
  const here = boardIdOf(cabinetId);
  for (const board of [here, ...BOARD_IDS.filter((id) => id !== here)]) {
    const card = rewardFor(feats, board, highestWon(feats.ladder, board) + 1);
    if (card) return { how: CARD_UNLOCKS[card].requirement, ids: [card] };
  }
  return null;
}

/** The card a win on this step would earn, or null once it is earned. */
export function rewardFor(
  feats: Pick<Feats, 'ladder'>,
  board: BoardId,
  rung: number,
): CollectibleId | null {
  if (rung > LADDER.length || rung <= highestWon(feats.ladder, board)) return null;
  return stepCard(board, rung) ?? null;
}
