import {
  HAZARDS,
  AIM,
  isMotionRelic,
  isExhibit,
  motionText,
  discPhysics,
  PARTS,
  RELICS,
  buildPegs,
  meterFor,
  type Cabinet,
  type RunState,
  type DropResult,
  type RelicId,
  type Exhibit,
  type ScoreOp,
  type PartId,
} from '../core/index.ts';
import { score } from '../ui/dom.ts';
import { galleryGuide, launchPreview } from './cardGuide.ts';
import { opsText, type ReceiptLine, sharesOf } from './receipt.ts';

export function motionResult(id: RelicId, drop: DropResult) {
  if (!['railJet', 'redshift', 'velvetRim', 'skippingStone'].includes(id)) return;
  const triggers = drop.ledger.flatMap((e) =>
    e.kind === 'relic' && e.relic === id && !e.cardStamp ? [e.ops] : [],
  );
  const n = triggers.length;
  const paid = opsText(triggers.flat());
  const count = (word: string) =>
    n + ' ' + word + (n === 1 ? '' : 's') + (paid ? ' · ' + paid : '');
  switch (id) {
    case 'railJet':
      return n ? count('rail boost') : 'No boost. Aim near a side rail.';
    case 'redshift':
      return n ? count('red row') : 'No red rows. Try a gold release.';
    case 'velvetRim':
      return n ? count('hard hit') : 'No hard hits. Try Kickstart.';
    case 'skippingStone':
      return n ? count('boosted tap') : 'No skips. Aim at a plain peg.';
  }
}

// Pair each payment with its own chip. A link, token transfer or shockwave
// announcement can precede the first actual score change.
export function exhibitResult(id: Exhibit, drop: DropResult) {
  const chips = new Map<number, ScoreOp[]>();
  let note: string | undefined;
  for (const e of drop.ledger) {
    if (e.kind === 'relic' && e.relic === id && !e.cardStamp) {
      if (e.note && !note) note = e.note;
    } else if (e.kind !== 'pulse' || e.pulseRelic !== id) continue;
    if (!e.ops.length) continue;
    const ops = chips.get(e.discId) ?? [];
    ops.push(...e.ops);
    chips.set(e.discId, ops);
  }
  if (!chips.size) return note;
  const first = chips.entries().next().value!;
  const [chip, ops] = first;
  const detail = opsText(ops);
  const prefix = id === 'tradingPlaces' || id === 'allIn' ? note : undefined;
  const extra = chips.size > 1 ? '+' + (chips.size - 1) + ' more' : '';
  return [prefix, 'P' + (chip + 1), detail, extra].filter(Boolean).join(' · ');
}

/** Explain the actual route, even for cards that never emitted a score operation. */
export function cardActivity(
  before: RunState,
  cab: Cabinet,
  at: number,
  drop: DropResult,
  lines: readonly ReceiptLine[],
): string[] {
  const { hidden, relics, riders } = launchPreview(before, cab);
  const pegs = buildPegs(cab);
  const peg = (id: number) => 'R' + (pegs[id]!.row + 1) + '·' + (pegs[id]!.col + 1);
  const slot = (id: number) =>
    (id >= cab.bins.length ? 'top ' : 'bottom ') + ((id % cab.bins.length) + 1);
  const byDisc = new Map<number, string>();
  const returns = new Map<RelicId, number[]>();
  const twins = new Map<number, number>();
  const notes = new Map<PartId | RelicId, string[]>();
  const note = (id: PartId | RelicId, value: string) => {
    let list = notes.get(id);
    if (!list) {
      list = [];
      notes.set(id, list);
    }
    if (list.length < 4) list.push(value);
    else if (list.length === 4) list.push('…');
  };
  let replayed = 0,
    links = 0,
    turns = 0,
    catches = 0;
  const sockets = new Map(before.placements.map((p) => [p.pegId, p.part]));
  const partAt = (i: number) => sockets.get(i);
  const liftoff = drop.ledger.filter((e) => e.kind === 'launch');
  const gold = meterFor(before).zones.find((z) => z.kind === 'crit');
  const usedGold = !!gold && at >= gold.from && at < gold.to;
  for (const e of drop.ledger) {
    if (e.kind === 'bin') byDisc.set(e.discId, e.row + ' ' + (e.bin + 1));
    if (e.kind === 'transfer' && e.novaBursts)
      for (const { pegId, bonusMilli, points } of e.novaBursts)
        note(
          'supernovaPeg',
          `${peg(pegId)} fired · P${e.discId + 1} +${bonusMilli / 10}% at landing · +${score(points)} pts`,
        );
    if (e.kind === 'contact') {
      if (e.rowsClimbed !== undefined)
        note('climber', peg(e.pegId) + ' · ' + e.rowsClimbed + ' rows climbed');
      if (e.part === 'turnstile') turns++;
      if (e.miroLink) links++;
      if (e.jackpot)
        note('jackpotPeg', 'bottom ' + (e.jackpot.bin + 1) + ' bank +' + e.jackpot.total);
      if (e.echoed && e.part) {
        const echo = sharesOf(e, partAt).find((s) => s.source.id === 'part:echoChamber');
        if (echo) note('echoChamber', PARTS[e.part].name + ' ' + opsText(echo.ops, echo.cash));
      }
    }
    if (e.kind === 'guard' && e.bonusMilli)
      note(
        e.part,
        peg(e.pegId) +
          ' saved ' +
          HAZARDS[e.hazard].name +
          ' · +' +
          e.bonusMilli / 10 +
          '% at landing',
      );
    if (e.kind === 'fling' && e.spring) catches++;
    if (e.kind === 'split') {
      if (e.sourceRelic)
        returns.set(e.sourceRelic, [...(returns.get(e.sourceRelic) ?? []), e.twinId]);
      else if (partAt(e.pegId) === 'splitterPrism') twins.set(e.twinId, e.pegId);
    }
    if (e.kind === 'relic') {
      if (e.relic === 'violetFusion' && !e.cardStamp && !e.fusion && e.splashes?.length)
        note(e.relic, 'also caught ' + slot(e.splashes[0]!));
      else if (e.splashes)
        note(e.relic, e.splashes.map(slot).join(' + ') + ' ' + opsText(e.ops, e.cash));
      if (e.relic === 'savantMagritte' && e.partnerId !== undefined)
        note(
          e.relic,
          'P' +
            (e.partnerId + 1) +
            ' → P' +
            (e.discId + 1) +
            ' · ' +
            e.after.chips +
            ' base ×' +
            e.after.multMilli / 1000,
        );
      if (e.relic === 'savantEscher' && e.partnerId !== undefined)
        note(e.relic, 'P' + (e.discId + 1) + ' returned at ×' + e.after.multMilli / 1000);
      if (e.proofPegs) replayed += e.proofPegs.length;
      if (e.fusion) note('violetFusion', 'opposite colors merged');
    }
  }
  for (const [twin, id] of twins)
    note(
      'splitterPrism',
      peg(id) +
        ' spent · twin ' +
        (byDisc.has(twin) ? 'landed ' + byDisc.get(twin) : 'merged or returned'),
    );
  for (const [id, ids] of returns) {
    const destinations = ids.flatMap((i) => byDisc.get(i) ?? []);
    note(
      id,
      ids.length +
        ' created · ' +
        (destinations.length ? 'landed ' + destinations.join(', ') : 'no separate landing'),
    );
  }
  if (links) note('savantMiro', links + '/' + RELICS.savantMiro.params.maxLinks + ' links');
  const doubled = drop.ledger.filter(
    (e) => e.kind === 'relic' && e.relic === 'savantMagritte' && e.landingBonus,
  ).length;
  if (doubled)
    note('savantMagritte', doubled + (doubled === 1 ? ' landing' : ' landings') + ' at ×2');
  if (replayed) note('savantEuclid', replayed + ' pegs replayed');
  if (turns) note('turnstile', turns + ' redirects');
  if (catches) note('springCup', catches + ' catches');
  for (const { part, pegId } of before.placements) {
    const change = (drop.memory.pegs[pegId] ?? 0) - (before.boardMemory?.pegs[pegId] ?? 0);
    if ((part === 'bellows' || part === 'debtCollector') && change > 0)
      note(part, peg(pegId) + ' gained ' + change + ' stacks');
    if (part === 'supernovaPeg' && change > 0)
      note(
        part,
        peg(pegId) +
          ' charged to ' +
          drop.memory.pegs[pegId] +
          '/' +
          PARTS.supernovaPeg.params.threshold,
      );
    if (part === 'tallyPeg' && change < 0)
      note(part, peg(pegId) + ' lost ' + -change + ' stored PLONKS');
  }
  const after = { ...before, boardMemory: drop.memory };
  const result = before.relics.map((id, i) => {
    const label = RELICS[id].name + ' · ';
    if (hidden.includes(i)) return label + 'covered by the Curator';
    const line = lines.find((l) => l.source.id === 'relic:' + id);
    const activity = notes.get(id)?.join(' · ');
    if (id === 'savantGalton' && activity)
      return label + activity + ' · ' + (drop.galtonCenterChips ?? 0) + ' center landings';
    if (activity)
      return (
        label +
        activity +
        (id === 'savantEuclid' && line
          ? ' · ' + (line.worth > 0 ? '+' : '') + line.worth + ' net PLONKS'
          : '')
      );
    if (isExhibit(id)) {
      const effect = exhibitResult(id, drop);
      if (effect) return label + effect;
      if (id === 'pawnShop')
        return (
          label +
          (before.exhibits?.pawn !== undefined
            ? 'peg held until Closing'
            : 'available in the Workshop')
        );
      if (id === 'layaway')
        return (
          label +
          (before.exhibits?.hold ? 'reserved for next Workshop' : 'available in the Workshop')
        );
    }
    if (isMotionRelic(id)) {
      const stat = motionText(id, before.relicRanks?.[id]);
      const activity = motionResult(id, drop);
      if (activity) return label + activity;
      if (id === 'kickStart')
        return label + (liftoff[0]?.dive ? 'Rift dive sets its own speed' : stat);
      if (id === 'springRim') {
        return (
          label +
          Math.round(discPhysics(relics, before.relicRanks).rebound * 100) +
          '% rebound on hard hits'
        );
      }
      if (id === 'ironHeart') {
        const hits = new Map<number, number>();
        for (const e of drop.ledger)
          if (e.kind === 'contact' && !e.passed) hits.set(e.discId, (hits.get(e.discId) ?? 0) + 1);
        const peak = Math.min(RELICS.ironHeart.params.maxHits, Math.max(0, ...hits.values()));
        return (
          label + peak + '/' + RELICS.ironHeart.params.maxHits + ' stacks on the heaviest PLONK'
        );
      }
      return label + stat + ' · ' + drop.stats.contacts + ' contacts';
    }
    switch (id) {
      case 'wishbone': {
        const middle = Math.floor(cab.rows.length / 2);
        const hit = drop.ledger.some(
          (e) =>
            e.kind === 'contact' &&
            !e.passed &&
            e.discId < liftoff.length &&
            pegs[e.pegId]!.row === middle,
        );
        return (
          label +
          (hit
            ? 'all six slots occupied at the middle row'
            : 'no solid middle-row hit by a launch PLONK')
        );
      }
      case 'sidecar': {
        const launched = liftoff.filter((e) => e.sourceRelic === id).length;
        return (
          label +
          (riders
            ? launched + ' extra launched' + (launched < riders ? ' · at capacity' : '')
            : 'waiting for the next round')
        );
      }
      case 'antipodeLauncher':
        return (
          label +
          (liftoff[0]?.face === 1 ? 'red launch · bonus active' : 'blue launch · red bonus idle')
        );
      case 'pendulumDrop':
        return (
          label +
          (line?.hits
            ? 'switched rows'
            : before.boardMemory?.lastSlab == null
              ? 'first landing set the target'
              : 'no row change on the first landing')
        );
      case 'twinHopper':
        return (
          label +
          (before.dropsLeft === 1
            ? 'final attempt · ' + liftoff.length + ' launched'
            : 'waiting for the last attempt')
        );
      case 'extraToken':
        return label + 'bonus attempt included in the round allowance';
      case 'solarInversion':
      case 'ghostReel':
        return (
          label +
          (liftoff.some((e) => e.sourceRelic === id) ? 'copy launched' : 'no copy this drop')
        );
      case 'steadyHand':
        return label + meterFor(before).sweepMs + ' ms per sweep';
      case 'gildedNotch':
        return (
          label +
          (!gold || !usedGold
            ? 'missed gold'
            : Math.abs(at - (gold.from + gold.to) / 2) >= AIM.critWidth / 2
              ? 'hit the expanded section'
              : 'hit the inner section')
        );
      case 'goldNotchMitosis':
        return label + (usedGold ? liftoff.length + ' launched' : 'waiting for a gold release');
      case 'groundingStrap':
        return (
          label +
          (drop.tracks.some((t) => t.groundedAt !== undefined)
            ? 'Rift return cleansed'
            : 'no cleanse used')
        );
      case 'savantGalton':
        return label + (drop.galtonCenterChips ?? 0) + ' center landings';
      case 'heavyCoin':
      case 'lodestone':
        return label + drop.stats.contacts + ' contacts on this route';
    }
    if (line?.hits)
      return label + (line.hits === 1 ? '1 scoring event' : line.hits + ' scoring events');
    return (
      label + 'no payment · ' + galleryGuide(id, cab, id === 'lookingGlass' ? before : after, drop)
    );
  });
  for (const [id, list] of notes)
    if (id in PARTS) result.push(PARTS[id as PartId].name + ' · ' + list.join(' · '));
  return result;
}
