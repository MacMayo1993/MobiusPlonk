import { PARTS, type PartId, type Peg, type PlacementPreview } from '../core/index.ts';

/** One line, under the board while placing, saying what the highlighted links mean. */
export function placementNote(
  part: PartId,
  preview: PlacementPreview,
  pegs: readonly Peg[],
  pegId: number,
  /** Parts each candidate socket of the placement would replace (pairs name both). */
  replaced: readonly PartId[],
  sourceRank = 0,
): string {
  const here = pegs[pegId];
  const parts: string[] = [];
  const name = (id: PartId) => PARTS[id].name;
  const fallback = (chips: number) => `nothing to copy, so +${chips} PLONKS`;
  switch (part) {
    case 'tracingPeg':
    case 'mirrorPeg': {
      const source = preview.sourceId === undefined ? undefined : pegs[preview.sourceId];
      const location = source ? `row ${source.row + 1}, peg ${source.col + 1}` : 'empty socket';
      const wraps = part === 'tracingPeg' && source && here && source.col < here.col;
      if (preview.copies) {
        const direction = part === 'mirrorPeg' ? ' · opposite face' : wraps ? ' · wraps right' : '';
        parts.push(
          `${name(preview.copies)} at ${location}${direction}. ${sourceRank ? 'Base effect · ' : ''}${PARTS[preview.copies].summary}`,
        );
      } else {
        const target =
          part === 'mirrorPeg' && preview.sourceId === pegId ? 'Center mirrors itself' : location;
        parts.push(`${target} · ${fallback(PARTS[part].params.chips)}`);
      }
      break;
    }
    case 'keystone': {
      const n = preview.neighbourParts ?? 0;
      parts.push(`${n} part${n === 1 ? '' : 's'} beside it`);
      break;
    }
    case 'furnace':
      parts.push(`On a red hit, pulses ${preview.links.length} neighbours`);
      break;
    case 'chainBell':
      parts.push(`Pulses ${preview.links.length} neighbours`);
      break;
    case 'quotientPeg':
      parts.push(`Calms hazards on ${preview.links.length} neighbours`);
      break;
    case 'relay':
      parts.push(
        preview.links.length > 1
          ? 'Triggers the peg ahead (the PLONK’s heading picks)'
          : 'Triggers the peg ahead',
      );
      break;
    case 'wormholePair':
      parts.push('Warps to its mirrored partner');
      break;
    case 'stitchPair':
      parts.push('Pairs across the rails');
      break;
    case 'vaneMagnet':
      parts.push('Pulls PLONKS in from its cone');
      break;
    case 'seamMagnet':
      parts.push('Pulls inward, kicks toward the rail');
      break;
    default:
      break;
  }
  if (replaced.length > 0) parts.push(`replaces ${replaced.map(name).join(' and ')}`);
  return parts.join('; ');
}
