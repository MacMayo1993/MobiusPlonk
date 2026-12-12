import { expect, it } from 'vitest';
import {
  buildPegs,
  placementPreview,
  STARTER_CABINET as cabinet,
  type PartId,
} from '../core/index.ts';
import { placementNote } from './placementNote.ts';

it('previews the exact copy socket, its effect and the fallback before placing', () => {
  const pegs = buildPegs(cabinet);
  const id = pegs.find((peg) => peg.row === 0 && peg.col === 0)!.id;
  for (const part of ['tracingPeg', 'mirrorPeg'] as const) {
    const empty = placementPreview(cabinet, new Map(), [id], part);
    const source = pegs[empty.sourceId!]!;
    const location = `row ${source.row + 1}, peg ${source.col + 1}`;
    const note = placementNote(part, empty, pegs, id, []);
    expect(note).toContain(location);
    expect(note).toContain('+5 PLONKS');
    const preview = placementPreview(
      cabinet,
      new Map<number, PartId>([[source.id, 'mint']]),
      [id],
      part,
    );
    const filled = placementNote(part, preview, pegs, id, []);
    expect(filled).toContain('Mint Peg at ' + location);
    expect(filled).toContain('$2');
    if (part === 'mirrorPeg') expect(filled).toContain('opposite face');
  }
});
