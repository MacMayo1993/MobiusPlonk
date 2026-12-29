import { el } from './dom.ts';

/**
 * Card text with its numbers inked. Mult, PLONKS, cash and landing bonuses each keep one colour,
 * the ones the board pays them in, so a card can be read by its figures alone. Only spans are
 * added: the words, and what a screen reader says, are the card's own summary.
 */
export type Ink = 'mult' | 'points' | 'cash' | 'landing' | 'blue' | 'red';
export interface Piece {
  readonly text: string;
  readonly ink?: Ink;
}

/** "PLONKS" also counts chips ("launch 2 PLONKS"), so a small bare number is left alone. */
const TOKEN =
  /([+−-]?\$\d+)|(×\d+(?:\.\d+)?(?: mult\b)?|[+−]\d+(?:\.\d+)? mult(?:iplier)?\b)|([+−]\d+(?:\.\d+)?%)|([+−]\d+(?:\.\d+)? (?:PLONKS|base)\b|(?:[5-9]|\d{2,}) (?:PLONKS|base)\b)|([+−]\d+(?:\.\d+)?)|\b(blue)\b|\b(red)\b/gi;
const INKS = ['cash', 'mult', 'landing', 'points', null, 'blue', 'red'] as const;

export function inkText(text: string): Piece[] {
  const pieces: Piece[] = [];
  let from = 0;
  for (const match of text.matchAll(TOKEN)) {
    const at = INKS.findIndex((_, i) => match[i + 1] !== undefined);
    // A signed number with no unit: the game writes mult with decimals and PLONKS without.
    const ink = INKS[at] ?? (match[0].includes('.') ? 'mult' : 'points');
    if (match.index > from) pieces.push({ text: text.slice(from, match.index) });
    pieces.push({ text: match[0], ink });
    from = match.index + match[0].length;
  }
  if (from < text.length) pieces.push({ text: text.slice(from) });
  return pieces;
}

/** One rule to a line. A full stop inside a number does not end one. */
export const ruleLines = (summary: string): string[] =>
  (summary.match(/.+?\.(?=\s|$)|.+$/g) ?? []).map((line) => line.trim()).filter(Boolean);

const ARROW = ' → ';

/** Set `summary` into `node`, one rule to a line, with what sets each rule off standing out. */
export function setCardText<T extends HTMLElement>(node: T, summary: string): T {
  node.replaceChildren();
  node.classList.add('effect');
  let figures = 0;
  const ink = (host: HTMLElement, text: string): void => {
    for (const piece of inkText(text)) {
      if (!piece.ink) {
        host.append(piece.text);
        continue;
      }
      const face = piece.ink === 'blue' || piece.ink === 'red';
      const value = el('strong', `effect-${face ? 'face' : 'value'} is-${piece.ink}`, piece.text);
      if (!face) value.style.setProperty('--nth', String(figures++));
      host.append(value);
    }
  };
  ruleLines(summary).forEach((line, i) => {
    if (i) node.append(' ');
    const row = el('span', 'effect-line');
    const at = line.indexOf(ARROW);
    if (at > 0) {
      const when = el('b', 'effect-when');
      ink(when, line.slice(0, at));
      row.append(when, el('span', 'effect-arrow', ARROW));
      ink(row, line.slice(at + ARROW.length));
    } else ink(row, line);
    node.append(row);
  });
  return node;
}
