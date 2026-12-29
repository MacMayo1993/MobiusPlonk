import { isExhibit, EXHIBITS, tuningText, twistedRails } from '../core/index.ts';
import {
  AIM,
  stageOpener,
  sidecarCount,
  isMotionRelic,
  motionText,
  discPhysics,
  RELICS,
  buildPegs,
  chordEndpoints,
  encounter,
  fractalBlock,
  meterFor,
  meterX,
  PLONK_RANK,
  planHazards,
  turnaboutRate,
  neighbourSockets,
  unshieldedRift,
  roundInfo,
  type Cabinet,
  type DropResult,
  type Peg,
  type RelicId,
  type RunState,
} from '../core/index.ts';

const location = (peg: Peg) => 'R' + (peg.row + 1) + ' · ' + (peg.col + 1);
const slab = (i: number, n: number) => (i >= n ? 'top ' : 'bottom ') + ((i % n) + 1);

export function launchPreview(run: RunState, cab: Cabinet) {
  const hidden = run.workshop ? [] : encounter(run, cab).covered;
  const relics = run.relics.filter((_, i) => !hidden.includes(i));
  const has = (id: RelicId) => relics.includes(id);
  const red =
    !!cab.topBins &&
    cab.gravityFollowsFace &&
    (has('antipodeLauncher') && !run.launchTop) !==
      (has('pendulumDrop') && run.boardMemory?.dropParity === 1);
  const ghostX = has('ghostReel') ? run.boardMemory?.lastLaunchX : undefined;
  const ghostAt =
    ghostX === undefined
      ? undefined
      : (ghostX - meterX(cab, 0)) / (meterX(cab, AIM.span) - meterX(cab, 0));
  const opening = run.workshop || stageOpener(run);
  const riders = has('sidecar') && opening ? sidecarCount(run.relicRanks?.sidecar) : 0;
  const marked =
    has('bookmark') &&
    !run.exhibits?.used?.bookmark &&
    run.exhibits?.trace?.stops.some((h) => h.event === run.exhibits?.choices?.bookmark?.[0]);
  const critExtra =
    1 + (has('goldNotchMitosis') ? (run.relicRanks?.goldNotchMitosis === PLONK_RANK ? 2 : 1) : 0);
  return {
    red,
    critExtra,
    hidden,
    relics,
    riders,
    extra: riders + Number(has('solarInversion')) + Number(ghostX !== undefined) + Number(!!marked),
    ...(ghostAt === undefined ? {} : { ghostAt }),
  };
}

export function galleryGuide(id: RelicId, cab: Cabinet, run: RunState, last?: DropResult): string {
  if (isExhibit(id)) {
    if (
      !run.workshop &&
      run.relics.includes(id) &&
      encounter(run, cab).covered.includes(run.relics.indexOf(id))
    )
      return 'Covered by the Curator. This frame cannot answer the next drop.';
    const { role, partner } = EXHIBITS[id];
    const trace = run.exhibits?.trace;
    let hint = 'Pair with ' + partner + '.';
    if (role === 'pair' || role === 'collision') hint = 'Hit the gold notch to launch a pair.';
    if ((id === 'stencil' && trace?.prints.length) || (id === 'badPress' && trace?.refunds.length))
      return tuningText(id, run.relicRanks?.[id] ?? 0);
    if (id === 'vanishingPoint') hint = 'Auto keeps your path. Mark a peg to open a lane.';
    if (id === 'rubberBand') hint = 'Auto spans the center. Tap two nearby pegs to move it.';
    if (id === 'safetyPin')
      hint = 'Move a drain before the first drop of Preview to double the bonus.';
    if (id === 'allIn') hint = 'Set your stake before launch. Dark releases cancel it.';
    if (id === 'supernova' || id === 'antipodalTwins')
      hint = 'Specials with no pulse reward pay like a plain peg.';
    if (id === 'badPress' && !trace?.refunds.length)
      hint = 'Take a Rust or Leech loss to unlock a refund on the next drop.';
    if (id === 'stencil' && !trace?.prints.length)
      hint = 'Earn base from a special peg to copy it on your next drop.';
    if (id === 'bookmark' && !trace?.stops.length)
      hint = 'Hit a peg to create your first bookmark.';
    if (id === 'afterimage' && !trace?.trail.length)
      hint = 'Your first drop leaves a path to follow.';
    return tuningText(id, run.relicRanks?.[id] ?? 0) + ' · ' + hint;
  }
  const m = run.boardMemory;
  const n = cab.bins.length;
  const pegs = buildPegs(cab);
  const owned = run.relics.includes(id);
  const active = owned ? run : { ...run, relics: [...run.relics, id] };
  const index = active.relics.indexOf(id);
  const { red, hidden, ghostAt, riders, relics } = launchPreview(active, cab);
  const max = run.relicRanks?.[id] === PLONK_RANK;
  const face = red ? 'Red ↑ from below' : 'Blue ↓ from above';
  if (hidden.includes(index))
    return 'Covered by the Curator. This frame cannot answer the next drop.';
  const lastStats = last?.stats;
  const recent = lastStats
    ? 'Last drop · ' +
      lastStats.contacts +
      ' contacts, ' +
      lastStats.physicalCrossings +
      ' crossings.'
    : '';
  const bins = lastStats
    ? 'Latest catches · ' + lastStats.landedTop + ' top, ' + lastStats.landedBottom + ' bottom.'
    : 'Aim for a gold release to send chips from both ends.';
  const incoming = run.workshop?.nextRound ?? run.round;
  const hazards = () =>
    run.workshop ? planHazards(incoming, cab, run.placements).hazards : run.hazards;
  const left = index === 0,
    right = index === active.relics.length - 1;
  const payer = (i: number, detail = false) => {
    const card = active.relics[i];
    if (!card || hidden.includes(i) || fractalBlock(card, run.relicRanks?.[card])) return '';
    return RELICS[card].name + (detail ? ' · ' + RELICS[card].summary : '');
  };
  if (isMotionRelic(id)) {
    const stat = motionText(id, run.relicRanks?.[id]);
    switch (id) {
      case 'railJet':
        return (
          stat +
          '. Aim near a rail. Slow exits pay +20, then +40, then +60 per extra boost. Fast exits save the charge.'
        );
      case 'redshift':
        return (
          stat +
          '. Aim for gold or flip through a rail. Hit different rows while red for +6 base each.'
        );
      case 'skippingStone':
        return stat + '. Aim at a plain peg. Hard hits and special pegs save the charge.';
      case 'kickStart':
        return stat + '. Aim beside the centre of a peg to reach the rail.';
      case 'moonDust':
        return stat + '. Try a Seam Magnet for longer sideways runs.';
      case 'ironHeart':
        return stat + '. Each new PLONK starts light, even after a split.';
      case 'springRim':
      case 'velvetRim': {
        const net = Math.round(discPhysics(relics, run.relicRanks).rebound * 100);
        return (
          stat +
          '. With all rims fitted, keep ' +
          net +
          '% of head-on speed on hard hits.' +
          (id === 'velvetRim'
            ? ' Pair with Kickstart. Hits 2, 4 and 6 on the same PLONK each add +0.60 mult.'
            : '')
        );
      }
    }
  }
  switch (id) {
    case 'wishbone': {
      const limit = max ? RELICS.wishbone.params.plonkSplits : RELICS.wishbone.params.splits;
      return (
        'Hit row ' +
        (Math.floor(cab.rows.length / 2) + 1) +
        ' with a launch PLONK. Up to ' +
        limit +
        (limit === 1 ? ' opposite-face twin' : ' opposite-face twins') +
        ' per drop if there’s room.'
      );
    }
    case 'sidecar':
      return riders
        ? face + ' · +' + riders + ' on this opening drop. Aim off-centre to cover adjacent lanes.'
        : 'Ready again on the first drop of the next round.';
    case 'rowLedger':
    case 'columnLedger': {
      const { every, maxHits } = RELICS[id].params;
      const row = id === 'rowLedger';
      const counts = row ? m?.rowLedgerHits : m?.columnLedgerHits;
      const entries = Object.entries(counts ?? {}).sort((a, b) => b[1] - a[1]);
      const next = entries.find(([, v]) => v < maxHits);
      const progress = next
        ? (row
            ? 'Row ' + (Number(next[0]) + 1)
            : 'Column ' +
              ([...new Set(pegs.map((p) => Math.round(p.x)))]
                .sort((a, b) => a - b)
                .indexOf(Number(next[0])) +
                1)) +
          ' · ' +
          (every - (next[1] % every)) +
          ' hits to grow.'
        : entries.length
          ? 'All visited lanes capped.'
          : 'New lanes grow every ' + every + ' hits.';
      const full = entries.filter(([, hits]) => hits === maxHits).length;
      const ready = full ? ' ' + full + ' full · hit one for +25% at landing.' : '';
      if (!last) return progress + ready;
      const rows = new Set<number>(),
        cols = new Set<number>();
      for (const e of last.ledger)
        if (e.kind === 'contact' && !e.passed && !e.hazard) {
          rows.add(pegs[e.pegId]!.row);
          cols.add(Math.round(pegs[e.pegId]!.x));
        }
      // Equipped cards have exact credits, including the chip's own scaling.
      let credited = 0;
      let measured = false;
      for (const e of last.ledger) {
        if (e.kind !== 'contact') continue;
        for (const c of e.credits ?? []) {
          if (c.relic !== id || c.op.kind !== 'addChips') continue;
          credited += c.op.chips;
          measured = true;
        }
      }
      if (measured)
        return (
          progress +
          ready +
          ' Last path · ' +
          credited.toLocaleString('en-US') +
          ' base from this card.'
        );
      const lanes = { ...counts };
      let points = 0;
      for (const e of last.ledger)
        if (e.kind === 'contact' && !e.passed && !e.hazard) {
          const peg = pegs[e.pegId]!;
          const key = row ? peg.row : Math.round(peg.x);
          lanes[key] = Math.min(maxHits, (lanes[key] ?? 0) + 1);
          points += RELICS[id].params.chips * (1 + Math.floor(lanes[key]! / every));
        }
      return (
        progress +
        ready +
        ' Last path · ' +
        (row ? rows.size + ' rows' : cols.size + ' columns') +
        ' · about +' +
        points +
        ' base PLONKS before other effects.'
      );
    }
    case 'twistedRibbon':
      return roundInfo(incoming, run.seed).boss === 'seamstress'
        ? 'Dead Seam cancels this crossing bonus.'
        : recent || 'Use a Seam Magnet for rail crossings. Gates alone do not pay.';
    case 'polarityPolish': {
      const count =
        pegs.length - new Set([...run.placements, ...hazards()].map((p) => p.pegId)).size;
      return (
        count +
        ' plain sockets. ' +
        (count
          ? 'Hit a plain peg before and after a flip for +25% at landing.'
          : 'No plain hits left. Check special face effects before buying.')
      );
    }
    case 'brassResonance':
      return lastStats
        ? Math.floor(lastStats.contacts / 6) +
            ' six-hit sets last drop. The counter resets on release.'
        : 'Build longer routes or add chips to reach six hits.';
    case 'pocketMagnet':
      return (
        '$' +
        (m?.magnetCash ?? 0) +
        ' earned this run · $' +
        RELICS.pocketMagnet.price +
        ' base price. Aim for red landings.'
      );
    case 'prismCascade':
      return 'Only launch chips advance the counter. Copies cannot feed the next copy.';
    case 'solarInversion':
      return 'Adds an opposite launch immediately. Pairs with Bookends and Chorus Effect.';
    case 'binEcho':
      return 'The first landing creates the return. Check its catcher in the receipt.';
    case 'ghostReel':
      return ghostAt === undefined
        ? 'First launch stores a spot. The phantom starts on the next drop.'
        : 'Phantom ready · ' + Math.round(ghostAt * 100) + '% across the meter.';
    case 'twinHopper':
      return run.workshop
        ? 'Save it for a round’s final attempt.'
        : run.dropsLeft === 1
          ? 'Ready on this launch.'
          : run.dropsLeft - 1 + ' attempts until the extra launch.';
    case 'extraToken':
      return 'Adds a marked attempt at the start of each later round. Clearing early leaves it unused.';
    case 'bookends':
      return bins;
    case 'sympatheticBins': {
      const { stepMilli, maxLandings } = RELICS.sympatheticBins.params;
      const next = cab.bins.map((_, i) => {
        const hits = Math.min(maxLandings, (m?.columnLandings?.[i] ?? 0) + 1);
        return '×' + (1 + (hits * stepMilli) / 1000).toFixed(1);
      });
      return 'Next landing by column, left to right · ' + next.join('  ');
    }
    case 'kingmaker':
      return 'Build one strong route. Your best chip earns the crown before drop-wide bonuses.';
    case 'billiardResonance':
    case 'violetFusion':
      return (
        (lastStats ? (lastStats.collisions ?? 0) + ' qualifying collisions last drop. ' : '') +
        (id === 'violetFusion'
          ? 'Opposite colors merge. Purple also claims the mirrored catcher.'
          : 'Launch two chips together and make their paths intersect.')
      );
    case 'chorusEffect':
      return lastStats
        ? (lastStats.sharedContacts ?? 0) +
            ' of ' +
            lastStats.contacts +
            ' contacts had another chip in play.'
        : 'Add Solar Inversion or aim for gold to start with a partner.';
    case 'goldNotchMitosis':
      return 'Aim for the gold ring. Gilded Notch makes that window wider.';
    case 'antipodeLauncher':
      return face + '. Choose a starting end in this frame. Pendulum reverses it every other drop.';
    case 'pendulumDrop':
      return (
        face +
        '. ' +
        (m?.lastSlab == null
          ? 'First drop sets the target.'
          : 'Aim for the ' + (m.lastSlab >= n ? 'bottom' : 'top') + ' row first.')
      );
    case 'euclidsChord':
      return (
        'Portal pair · ' +
        (chordEndpoints(cab, pegs, run.chord)?.map(location).join(' ↔ ') ?? 'unavailable') +
        '. A short return keeps more pegs in play.'
      );
    case 'kleinLoop':
      return 'Revisit the first or fourth distinct solid peg after both light. Each chip can use the route once.';
    case 'heavyCoin':
      return (recent + ' A wider chip can miss gaps as well as hit more pegs.').trim();
    case 'lodestone':
      return (
        run.placements.length +
        ' pulling pegs · ' +
        (max ? 105 : 70) +
        ' units of reach. Dense groups pull hardest.'
      );
    case 'steadyHand':
      return (
        'One sweep · ' +
        meterFor(active).sweepMs +
        ' ms at this level. More time to tap, same lanes.'
      );
    case 'gildedNotch': {
      const gold = meterFor(active).zones.find((z) => z.kind === 'crit');
      return gold
        ? 'Gold spans ' +
            (gold.to - gold.from) +
            ' of ' +
            AIM.span +
            ' units. Inner marks show the original window.'
        : 'No gold zone this drop.';
    }
    case 'turnabout': {
      const types = new Set(hazards().map((h) => h.hazard)).size;
      const rate = turnaboutRate(run.relicRanks?.turnabout) / 10;
      return types
        ? types +
            ' hazard types · +' +
            rate +
            '% each at landing. Aim for a different one after each reversal. Skips negative launches.'
        : 'No hazards this level. Reversals begin when the first hazard appears.';
    }
    case 'groundingStrap': {
      const planned = hazards();
      const taken = encounter(run, cab).taken;
      const installed = run.placements.filter(
        (p) => !taken.includes(p.pegId) && p.pegId !== run.exhibits?.pawn,
      );
      const rift = unshieldedRift(cab, installed, planned);
      if (rift && relics.includes('turnabout'))
        return 'Turnabout keeps the Rift clean. The Strap saves its charge.';
      if (
        planned.some(
          (h) =>
            h.hazard === 'rift' &&
            neighbourSockets(cab, h.pegId).some((p) =>
              installed.some((x) => x.pegId === p.id && x.part === 'gyroscopePeg'),
            ),
        )
      )
        return 'Gyroscope stops the dive. The Strap saves its charge.';
      if (!rift && planned.some((h) => h.hazard === 'rift'))
        return 'Quotient Peg shields the Rift. The Strap saves its charge.';
      if (run.workshop)
        return rift
          ? 'Next Rift · ' + location(pegs[rift.pegId]!) + '. One cleanse ready.'
          : 'No Rift next level. A negative launch cannot use this charge.';
      return (
        (rift ? '1 Rift' : 'No Rift') +
        ' · ' +
        (m?.grounded && !max ? 'charge spent.' : 'one cleanse ready.')
      );
    }
    case 'returnTrip':
      return 'One chip must cross twice. ' + (recent || 'A gate does not count.');
    case 'tallyStick':
      return (
        (m?.tallyNotches ?? 0) +
        '/60 saved · +' +
        ((m?.tallyNotches ?? 0) * (max ? 0.08 : 0.05)).toFixed(2) +
        ' mult before new crossings.'
      );
    case 'apertureShift':
      return (
        'Watch the return rail. Blue shifts up and red shifts down by ' + (max ? 3 : 2) + ' rows.'
      );
    case 'lookingGlass':
      return m?.lastSlab == null
        ? 'Land once to set the reflected target.'
        : 'Mirror target · ' + slab(2 * n - 1 - m.lastSlab, n) + '.';
    case 'fullHouse': {
      const goal = max ? 3 : 4,
        count = m?.lit.length ?? 0;
      return (
        Math.min(count, goal) +
        '/' +
        goal +
        ' different catchers · ' +
        (count >= goal ? 'paid. ' : '') +
        'Resets on a new round.'
      );
    }
    case 'frontispiece':
    case 'colophon': {
      const blue = id === 'frontispiece' ? left : right;
      return left && right
        ? 'Both colors pay in a single frame.'
        : left || right
          ? (blue ? 'Blue' : 'Red') + ' pays here. Move to the other edge to switch colors.'
          : 'Interior frame · neither color pays. Move to an edge.';
    }
    case 'hinge': {
      const names = active.relics.map((_, i) => payer(i));
      return (
        'Earlier payers on blue · ' +
        (names.slice(0, index).filter(Boolean).join(', ') || 'none') +
        '. Red · ' +
        (names
          .slice(index + 1)
          .reverse()
          .filter(Boolean)
          .join(', ') || 'none') +
        '.'
      );
    }
    case 'dittoMark':
      return (
        'Blue ← ' +
        (payer(index - 1, true) || 'no adjacent payer') +
        ' Red → ' +
        (payer(index + 1, true) || 'no adjacent payer')
      );
    case 'savantMagritte':
      return 'Build base and mult before the split. A gold launch can make both pairs. Leave space for the twins.';
    case 'savantMobius':
      return (
        (lastStats
          ? (twistedRails(cab) ? lastStats.physicalCrossings : 0) +
            lastStats.gateFlips +
            ' flips last drop. '
          : '') +
        (twistedRails(cab) ? 'Use an Inverter Gate or a side rail.' : 'Use an Inverter Gate.') +
        ' Put mult boosts earlier in the reading order.'
      );
    case 'savantEuclid':
      return (
        (lastStats ? lastStats.physicalCrossings + ' crossings last drop. ' : '') +
        'Aim for a long path before the rail. The first 10 replayed hits each earn a bonus.'
      );
    case 'savantEscher':
      return 'Build mult before the first catch. The return starts with up to ×5 and fresh base.';
    case 'savantChirico':
      return 'Hit both sides of a row for both rewards. A peg directly on the centerline cannot pair with itself.';
    case 'savantDali':
      return 'The first and last slots are neighbors. Check the receipt to see which slots paid.';
    case 'savantMiro':
      return 'Loop back through your web. Once 3 pegs link, each pays double on its first revisit.';
    case 'savantGalton':
      return (
        (run.galtonCenterChips ?? 0) +
        ' center landings this round · ×' +
        Math.max(1, Math.min(4, run.galtonCenterChips ?? 0)) +
        ' on the last attempt or a clear. Cap ×4. Resets each round.'
      );
  }
}
