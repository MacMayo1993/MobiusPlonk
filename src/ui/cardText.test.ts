import { describe, expect, it } from 'vitest';
import { DISCS, PARTS, RELICS, STAMPS } from '../core/index.ts';
import { inkText, ruleLines } from './cardText.ts';

const inked = (text: string) =>
  inkText(text)
    .filter((piece) => piece.ink)
    .map((piece) => [piece.text, piece.ink]);

describe('card text', () => {
  it('inks each figure in the colour the board pays it in', () => {
    expect(inked('Hit → +60 PLONKS if no face change; +10 otherwise.')).toEqual([
      ['+60 PLONKS', 'points'],
      ['+10', 'points'],
    ]);
    expect(inked('Peg: +0.40 multiplier every time the peg is hit.')).toEqual([
      ['+0.40 multiplier', 'mult'],
    ]);
    expect(inked('Clear a level → +$3. Landing pays +25%. Then ×1.5 mult.')).toEqual([
      ['+$3', 'cash'],
      ['+25%', 'landing'],
      ['×1.5 mult', 'mult'],
    ]);
    expect(inked('Blue or red hits count.')).toEqual([
      ['Blue', 'blue'],
      ['red', 'red'],
    ]);
  });

  it('leaves counts of chips and speeds in plain ink', () => {
    expect(inked('Launch 2 PLONKS at 8× speed for 0.6s.')).toEqual([]);
  });

  it('gives each rule a line without breaking a decimal', () => {
    expect(ruleLines('Hit → +0.60 mult. Hold for 0.6s. Then stop.')).toEqual([
      'Hit → +0.60 mult.',
      'Hold for 0.6s.',
      'Then stop.',
    ]);
  });

  it('never changes a word of any card', () => {
    const cards = [RELICS, PARTS, DISCS, STAMPS].flatMap((set) => Object.values(set));
    expect(cards.length).toBeGreaterThan(140);
    for (const { summary } of cards) {
      const lines = ruleLines(summary);
      const printed = lines.map((line) =>
        inkText(line)
          .map((piece) => piece.text)
          .join(''),
      );
      expect(printed.join(' ')).toBe(summary);
    }
  });
});
