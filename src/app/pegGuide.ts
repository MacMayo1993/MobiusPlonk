import {
  PART_TABLES,
  upgradeText,
  PARTS,
  PLONK_RANK,
  slabCount,
  sugarChips,
  crucibleOps,
  type PartId,
  type RunState,
  type DropResult,
} from '../core/index.ts';
import { compactScore } from '../ui/dom.ts';

/** Placement advice is separate from the arithmetic printed on the card. */
export function pegGuide(
  id: PartId,
  run: RunState,
  last?: DropResult,
  socket?: number,
  rank = 0,
): string {
  const table = PART_TABLES[rank]!;
  const memory = socket === undefined ? 0 : (run.boardMemory?.pegs[socket] ?? 0);

  const max = rank === PLONK_RANK;
  if (
    max &&
    [
      'wetPaintPeg',
      'compoundPeg',
      'splitterPrism',
      'tracingPeg',
      'mirrorPeg',
      'quotientPeg',
      'equalizerPeg',
      'brassBumper',
      'oddPeg',
      'plumbBob',
    ].includes(id)
  )
    return upgradeText(id, rank)[1];
  switch (id) {
    case 'rubberBandPeg':
      return (
        'Aim between the anchors to bounce back through the pegs above. Each rebound adds +' +
        table.rubberBandPeg.params.landingMilli / 10 +
        '% at landing.'
      );
    case 'stencilPeg': {
      const print = run.boardMemory?.stencilPrint;
      return print
        ? 'Ready to copy ' + PARTS[print.part].name + ' on the first hit.'
        : 'Score on another special peg this drop to prepare a print for the next one.';
    }
    case 'badPressPeg': {
      const bank = run.boardMemory?.pressBank;
      return bank
        ? 'Banked · ' + bank.chips + ' base and ' + bank.multMilli / 1000 + ' mult. Hit to collect.'
        : 'Place after a drain. A blocked or reversed drain contributes nothing.';
    }
    case 'vanishingPointPeg':
      return 'Open a lane straight through a cluster of specials. Each chip can pulse them once here.';
    case 'supernovaPeg': {
      if (socket !== undefined && last) {
        for (const e of last.ledger) {
          if (e.kind !== 'transfer') continue;
          const burst = e.novaBursts?.find((b) => b.pegId === socket);
          if (burst)
            return `Fired last drop · +${burst.bonusMilli / 10}% at landing · +${compactScore(burst.points)} pts for PLONK ${e.discId + 1}. Charge reset.`;
        }
      }
      return (
        'Charge · ' +
        memory +
        '/' +
        table.supernovaPeg.params.threshold +
        '. A single hit can fill it. Firing resets it until the next drop.'
      );
    }
    case 'wetPaintPeg':
      return 'Surround with busy pegs. Paint dries between drops and stays on the sockets for the run.';

    case 'inheritancePeg':
      return 'Place before Splitter Prism. A fresh twin gets the bonus without draining its parent.';
    case 'compoundPeg':
      return 'Build mult first, then bank it here before a second run through mult pegs.';
    case 'vampirePeg':
      return 'Route a chip with high mult here while another chip has more base points.';
    case 'equalizerPeg':
      return 'Use with red launches to put base points under their mult.';
    case 'conductorPeg':
      return (
        'Place where paths meet. Share mult within ' + table.conductorPeg.params.rows + ' rows.'
      );
    case 'mint':
      return 'Aim for repeat contacts. A neighbor pulse gives points only.';
    case 'ledgerPeg':
      return (
        'Wallet now · +' +
        run.cash * table.ledgerPeg.params.chipsPerCash +
        ' before purchases. Save cash for bigger hits.'
      );
    case 'tollPeg':
      return 'Trade points for cash. Put it after a rail crossing for the higher toll.';
    case 'scalingCore':
      return (
        'Next hit · +' +
        (table.scalingCore.params.chips +
          table.scalingCore.params.chipsPerClearedRound * run.roundsCleared) +
        ' PLONKS and +' +
        table.scalingCore.params.multMilli / 1000 +
        ' mult.'
      );
    case 'sugarPeg':
      return (
        '+' +
        sugarChips(memory, table.sugarPeg.params) +
        ' left. ' +
        (max ? 'No more melting.' : 'Even a miss melts it. Max rank stops the melt.')
      );
    case 'plumbBob':
      return 'Place near the launch, before the first gate or rail flip.';
    case 'inverterGate':
      return 'Open on it for bonus points or place late to send a chip back through scoring rows.';
    case 'seamMagnet':
      return 'Use it near a rail before your first crossing. A quick flip near the start can cut the route short.';
    case 'vaneMagnet':
      return 'Tap the installed arrow to turn the field and the exit together.';
    case 'chiralBumper':
      return 'Blue ←  ·  Red →. Put a paying peg on each side.';
    case 'turnstile':
      return memory ? 'Next kick → right for +0.40 mult.' : 'Next kick ← left for +24 PLONKS.';
    case 'brassBumper':
      return 'Put this just below a group of paying pegs for a second pass.';
    case 'springCup':
      return 'Blue ↑  ·  Red ↓. Catch beside scoring pegs to pulse them before the return trip.';
    case 'blackHole':
      return 'Place late. A second touch by the same chip pays points without another orbit.';
    case 'oneSidedPeg':
      return 'Blue ↓ straight through  ·  Red ↘ rebound.';
    case 'wormholePair':
      return 'Check both ends. An early warp can skip most of the board.';
    case 'splitterPrism':
      return 'Put it early for a second route. Pulses cannot split.';
    case 'ballast':
      return 'The extra gravity stays with that chip. Try it before a dense group of pegs.';
    case 'furnace':
      return max ? 'Both faces pulse.' : 'Place near scoring neighbors. Max rank adds blue pulses.';
    case 'chainBell':
      return 'Surround with scoring pegs. Pulses cannot spawn chips or earn direct-hit cash.';
    case 'echoChamber':
      return 'Set up a valuable next hit. Plain pegs do not consume the echo.';
    case 'relay':
      return 'Blue looks down, red looks up. Check the highlighted receivers before placing.';
    case 'tracingPeg':
      return 'Copy right, wrapping at the rail. Without a source, keep the plain hit plus the fallback.';
    case 'mirrorPeg':
      return 'Check the reflected partner. A blank or self-mirror keeps the plain hit plus the fallback.';
    case 'stitchPair':
      return 'Blue → rail → red partner. One chip must complete the route.';
    case 'escrowPeg':
      return memory
        ? 'Bank · ' +
            Math.abs(memory) +
            ' PLONKS. Collect on ' +
            (memory > 0 ? 'red.' : 'blue.') +
            (max ? ' +100% at landing.' : '')
        : 'Empty pot. Use a socket reached from both ends.';
    case 'bankShot':
      return 'Place beside an outward kick, close enough to cross before the timer runs out.';
    case 'parityAmplifier':
      return 'Try the exit from an Inverter Gate. A rail or gate counts as a flip.';
    case 'mobiusKnot':
      return last
        ? 'Last drop · ' +
            last.stats.physicalCrossings +
            ' rail crossings across all chips. Only the hitting chip’s crossings count.'
        : 'Place on a return path. Gate flips do not count.';
    case 'antipode':
      return 'Right half · blue. Left half · red. The center earns the fallback.';
    case 'glassPeg':
      return 'Use several sockets. After three factors here, the same chip earns half the extra factor.';
    case 'fusePeg':
      return (
        table.fusePeg.params.drops -
        memory +
        ' drops left, including misses. Place late in the route.'
      );
    case 'duskLamp':
      return run.workshop
        ? 'Clearing a round early can skip the ×3.'
        : run.dropsLeft === 1
          ? 'Lit for this attempt.'
          : run.dropsLeft - 1 + ' drops before it lights. Clearing early skips it.';
    case 'evenPeg':
      return 'Pair with Odd Peg. Try the second contact after launch.';
    case 'oddPeg':
      return 'The first contact qualifies. Try a socket near launch.';
    case 'monolith':
    case 'ouroboros': {
      const params = id === 'monolith' ? table.monolith.params : table.ouroboros.params;
      const every = id === 'monolith' ? 1 : table.ouroboros.params.crossingsPerStack;
      const cap = max ? params.plonkCapMilli : params.capMilli;
      const factor = Math.min(cap, 1000 + Math.floor(memory / every) * params.gainMilli);
      return (
        (factor === 1000 ? '+' + params.baseChips + ' PLONKS' : '×' + factor / 1000) +
        ' · ' +
        (factor === cap
          ? 'at cap.'
          : id === 'monolith'
            ? 'Grow it with peg work. Gallery motifs do not count.'
            : every - (memory % every) + ' crossings to next increase.')
      );
    }
    case 'bellows':
      return (
        memory +
        ' collision stacks. ' +
        (last ? (last.stats.collisions ?? 0) : 0) +
        ' qualifying collisions last drop. Pair with Solar Inversion.'
      );
    case 'debtCollector':
      return (
        memory +
        ' losses stored · +' +
        (table.debtCollector.params.baseMultMilli +
          memory * table.debtCollector.params.multPerDebtMilli) /
          1000 +
        ' mult per hit.'
      );
    case 'pendulumWeight':
      return (
        'Place early to paint later hits. ' +
        Object.keys(run.boardMemory?.painted ?? {}).length +
        ' sockets painted.'
      );
    case 'abacusPeg':
      return (
        'Bank · ' +
        memory +
        '/' +
        table.abacusPeg.params.bankCap +
        (memory >= table.abacusPeg.params.bankCap
          ? ' · hit for +50% at landing.'
          : ' · direct hits grow it.')
      );
    case 'tallyPeg':
      return (
        'Stored · +' +
        memory +
        ' PLONKS. Red pays the bank and resets it.' +
        (max ? ' +25% per stack at landing, up to +200%.' : '')
      );
    case 'emberPeg':
      return (
        'Next hit · +' +
        (table.emberPeg.params.multMilli + memory) / 1000 +
        ' mult. ' +
        (max
          ? 'Heat is locked in.'
          : 'A miss cools it by ' + table.emberPeg.params.coolMilli / 1000 + '.')
      );
    case 'lantern':
      return memory
        ? slabCount(memory) + ' distinct catchers lit. Their mult stacks on the plain hit.'
        : 'No catchers yet. Keep a plain hit while waiting.';
    case 'crucible': {
      const hit = crucibleOps(memory, table.crucible.params);
      return memory
        ? 'Melted $' +
            memory +
            ' · +' +
            hit.chips +
            ' PLONKS and +' +
            hit.multMilli / 1000 +
            ' mult.'
        : 'Check the left socket. Melting destroys its part, including a paired partner.';
    }
    case 'jackpotPeg':
      return 'Aim for the linked bottom catcher. Collecting leaves its bank intact.';
    case 'keystone':
      return 'Fill four neighboring sockets to earn +50% at landing. The center pays even when alone.';
    case 'climber':
      return 'Put above a rebound or spring so a rising chip has time to earn rows.';
    case 'twoFacedPeg':
      return 'Either color earns both bonuses. A reliable opening hit.';
    case 'aegisPeg':
      return (
        'Place early on a busy route. The shield travels with that chip and absorbs one Rust or Leech hit, including Double Drain. +' +
        table.aegisPeg.params.landingMilli / 10 +
        '% on the first save.'
      );
    case 'fastPassPeg':
      return (
        'Fit beside the toll post or Crowd Control. Even the third visitor passes straight through. +' +
        table.fastPassPeg.params.landingMilli / 10 +
        '% on the first save.'
      );
    case 'skeletonKeyPeg':
      return (
        'Fit beside the Wet Ink post to free all three marked sockets, or beside The Shutter for unlimited repeat payouts. +' +
        table.skeletonKeyPeg.params.landingMilli / 10 +
        '% on the first save.'
      );
    case 'gyroscopePeg':
      return (
        'Fit beside the marked Counterweight to stabilize both pans, or beside the Rift to shut off its pull and dive. +' +
        table.gyroscopePeg.params.landingMilli / 10 +
        '% on the first save.'
      );
    case 'quotientPeg':
      return 'Check the highlighted neighborhood for Rust, Leech and Rifts.';
    case 'shadowPeg':
      return 'Use a Rift exit. A deliberate negative launch alone cannot trigger the double.';
  }
}
