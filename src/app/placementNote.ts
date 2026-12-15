import {
  PARTS,
  jackpotBin,
  HAZARD_COUNTER,
  HAZARD_IDS,
  HAZARDS,
  type HazardPlacement,
  type Cabinet,
  type DropResult,
  type PartId,
  type Peg,
  type PlacementPreview,
} from '../core/index.ts';

/** One line, under the board while placing, saying what the highlighted links mean. */
export function placementNote(
  part: PartId,
  preview: PlacementPreview,
  pegs: readonly Peg[],
  pegId: number,
  /** Parts each candidate socket of the placement would replace (pairs name both). */
  replaced: readonly PartId[],
  sourceRank = 0,
  before?: ReadonlyMap<number, PartId>,
  cab?: Cabinet,
  last?: DropResult,
  hazards: readonly HazardPlacement[] = [],
  guards?: ReadonlyMap<number, number>,
): string {
  const here = pegs[pegId];
  const parts: string[] = [];
  const name = (id: PartId) => PARTS[id].name;
  const fallback = (chips: number) => `plain hit +${chips} PLONKS without a copy`;
  const sockets = preview.links.map((l) => pegs[l.pegId]!);
  const destinations = sockets.map((p) => 'R' + (p.row + 1) + '·' + (p.col + 1)).join(', ');
  switch (part) {
    case 'crucible': {
      const victim = here?.col ? before?.get(pegId - 1) : undefined;
      const price = victim ? PARTS[victim].price : 0;
      const p = PARTS.crucible.params;
      parts.push(
        victim
          ? 'Melts ' +
              name(victim) +
              ' ($' +
              price +
              ') · +' +
              price * p.chipsPerCash +
              ' PLONKS and +' +
              (price * p.multPerCashMilli) / 1000 +
              ' mult. Paired parts lose both ends.'
          : 'Nothing to melt on the left',
      );
      break;
    }
    case 'jackpotPeg': {
      const bin = here && cab ? jackpotBin(cab, here.x) : null;
      if (bin !== null)
        parts.push(
          'Funds bottom ' +
            (bin + 1) +
            ' · bank +' +
            (last?.memory.jackpots?.[bin] ?? 0) +
            ' stays after collection',
        );
      break;
    }
    case 'evenPeg':
    case 'oddPeg': {
      const hits = last?.ledger.filter((e) => e.kind === 'contact') ?? [];
      const at = hits.findIndex((e) => e.pegId === pegId);
      parts.push(
        at < 0
          ? 'No recent hit here'
          : 'Last route · first hit #' +
              (at + 1) +
              ((at % 2 === 0) === (part === 'oddPeg')
                ? ' would pay the bonus'
                : ' would pay as plain'),
      );
      break;
    }
    case 'antipode':
      if (here && cab)
        parts.push(
          here.x * 2 === cab.width
            ? 'Center · fallback only'
            : (here.x * 2 > cab.width ? 'Blue' : 'Red') + ' earns ×1.5 here',
        );
      break;
    case 'inverterGate':
      parts.push(
        'Open the drop here for +100 PLONKS and +1 mult extra. A quick flip can end the route.',
      );
      break;
    case 'springCup':
      parts.push(`First catch · half pulse to ${preview.links.length} neighbors · blue ↑, red ↓`);
      break;
    case 'chiralBumper':
      parts.push('Blue ← · red → · neighbors ' + (destinations || 'none'));
      break;
    case 'brassBumper':
      parts.push('Rebound ↑ · nearby above ' + (destinations || 'none'));
      break;
    case 'glassPeg':
      parts.push('×2 on hit · 1 in 6 break risk. Prefer a late hit.');
      break;
    case 'bankShot':
      parts.push('+12 now · reach a rail before three more hits');
      break;
    case 'oneSidedPeg':
      parts.push('Blue ↓ through · red ↘ rebounds');
      break;
    case 'blackHole':
      parts.push('First orbit +0.75 mult · later hits +10');
      break;
    case 'mobiusKnot':
      parts.push('Prior rail crossings on the same chip count. Try a return path.');
      break;
    case 'parityAmplifier':
      parts.push('One flip ×1.5 · two or more ×2');
      break;
    case 'turnstile':
      parts.push('Left +24 PLONKS · right +0.40 mult · starts left');
      break;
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
      parts.push(
        `Self + ${n} neighbors · +${(1 + n) * PARTS.keystone.params.chipsPerNeighbour} PLONKS`,
      );
      break;
    }
    case 'furnace':
      parts.push(`On a red hit, pulses ${preview.links.length} neighbours`);
      break;
    case 'chainBell':
      parts.push(`Pulses ${preview.links.length} neighbours`);
      break;
    case 'aegisPeg':
      parts.push('Hit before Rust or Leech to carry one shield');
      break;
    case 'fastPassPeg':
    case 'skeletonKeyPeg':
    case 'gyroscopePeg': {
      const targets = hazards.filter(
        (h) => HAZARD_COUNTER[h.hazard] === part && sockets.some((p) => p.id === h.pegId),
      );
      const protectedHere = targets.filter((h) => !guards || guards.get(h.pegId) === pegId);
      parts.push(
        protectedHere.length
          ? 'Guards ' + protectedHere.map((h) => HAZARDS[h.hazard].name).join(' + ')
          : targets.length
            ? 'No new protection here'
            : 'Place beside ' +
              HAZARD_IDS.filter((h) => HAZARD_COUNTER[h] === part)
                .map((h) => HAZARDS[h].name)
                .join(' or '),
      );
      break;
    }
    case 'quotientPeg':
      parts.push(
        'Calms ' +
          (hazards
            .filter(
              (h) =>
                sockets.some((p) => p.id === h.pegId) &&
                ['rustPeg', 'leechPeg', 'rift'].includes(h.hazard),
            )
            .map((h) => HAZARDS[h.hazard].name)
            .join(', ') || 'future hazards on ' + sockets.length + ' sockets'),
      );
      break;
    case 'relay':
      parts.push(
        sockets
          .map((p) => {
            const other = before?.get(p.id);
            const blank =
              other &&
              [
                'turnstile',
                'springCup',
                'escrowPeg',
                'bankShot',
                'glassPeg',
                'fusePeg',
                'tollPeg',
                'jackpotPeg',
                'stitchPair',
              ].includes(other);
            return (
              (p.row > here!.row ? '↓ ' : '↑ ') +
              (other ? name(other) : 'Plain') +
              (blank ? ' · no pulse' : '')
            );
          })
          .join(' / ') || 'No receiver',
      );
      break;
    case 'rubberBandPeg':
      parts.push('Link anchors · ' + destinations + ' · aim between them');
      break;
    case 'wetPaintPeg':
      parts.push('Coat ' + sockets.length + ' neighbors for future drops');
      break;
    case 'vanishingPointPeg':
    case 'supernovaPeg':
      parts.push('Pulse ' + sockets.length + ' neighbors');
      break;
    case 'wormholePair':
      parts.push(destinations ? 'Exit · ' + destinations : 'No distinct exit');
      break;
    case 'stitchPair':
      parts.push('Blue → rail → red at ' + destinations);
      break;
    case 'vaneMagnet':
      if (preview.field && here) {
        const { x, y } = preview.field.arrow;
        const row = here.row + Math.sign(y);
        parts.push(
          (y < 0 ? '↑' : y > 0 ? '↓' : '') +
            (x < 0 ? '←' : x > 0 ? '→' : '') +
            ' toward ' +
            (row < 0 || row > (pegs.at(-1)?.row ?? 0) ? 'catchers' : 'row ' + (row + 1)) +
            ' · turn to preview',
        );
      }
      break;
    case 'seamMagnet':
      parts.push(
        'Kicks ' +
          ((preview.kick?.x ?? 0) < 0 ? '↖ left' : '↗ right') +
          ' toward the rail. Try a late row.',
      );
      break;
    default:
      break;
  }
  if (replaced.length > 0) parts.push(`replaces ${replaced.map(name).join(' and ')}`);
  return parts.join(' · ');
}
