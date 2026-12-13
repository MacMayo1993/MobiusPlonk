import {
  buildPegs,
  chordEndpoints,
  encounter,
  meterFor,
  openPack,
  relicPurchaseBlock,
  step,
  type Cabinet,
  type RelicId,
  type RunState,
} from '../core/index.ts';

/** A read-only example, using the same aim on both sides of the comparison.
 * The controller, saved run, pending purchase and pack are never touched. */
export function previewRelic(cab: Cabinet, run: RunState, id: RelicId, price: number) {
  if (
    run.phase !== 'workshop' ||
    !run.workshop ||
    relicPurchaseBlock(run.relics, id, run.cardStamps)
  )
    return null;
  const pack = openPack(run.workshop);
  const source = pack ? step(run, { type: 'skipPack', pack }).state : run;
  const current = step(source, { type: 'leaveWorkshop' }).state;
  const fitted = step(
    { ...source, relics: [...source.relics, id], cash: Math.max(0, source.cash - price) },
    { type: 'leaveWorkshop' },
  ).state;
  const pegs = buildPegs(cab);
  const gold = meterFor(fitted).zones.find((z) => z.kind === 'crit');
  const paired = [
    'goldNotchMitosis',
    'violetFusion',
    'billiardResonance',
    'savantMagritte',
    'chorusEffect',
    'redshift',
  ];
  const aim =
    gold && paired.includes(id)
      ? Math.floor((gold.from + gold.to) / 2)
      : ['railJet', 'twistedRibbon', 'returnTrip', 'apertureShift'].includes(id)
        ? 105
        : 438;
  function sample(state: RunState) {
    const plan = encounter(state, cab);
    const active = state.relics.filter((_, i) => !plan.covered.includes(i));
    const installed = new Map(
      state.placements.filter((p) => !plan.taken.includes(p.pegId)).map((p) => [p.pegId, p.part]),
    );
    const hazards = new Map(state.hazards.map((h) => [h.pegId, h.hazard]));
    const meter = meterFor(state);
    const drop = step(state, { type: 'launch', at: aim }).drop!;
    const highlights = new Set<number>();
    if (active.includes(id)) {
      for (const p of pegs) {
        const plain = !installed.has(p.id) && !hazards.has(p.id);
        if (
          (['polarityPolish', 'skippingStone'].includes(id) && plain) ||
          (id === 'lodestone' && installed.has(p.id)) ||
          (id === 'groundingStrap' && hazards.get(p.id) === 'rift') ||
          (id === 'wishbone' && p.row === Math.floor(cab.rows.length / 2)) ||
          (['rowLedger', 'columnLedger'].includes(id) && !hazards.has(p.id))
        )
          highlights.add(p.id);
      }
      if (id === 'euclidsChord')
        for (const peg of chordEndpoints(cab, pegs, state.chord) ?? []) highlights.add(peg.id);
      for (const e of drop.ledger) {
        if ('credits' in e && 'pegId' in e && e.credits?.some((c) => c.relic === id))
          highlights.add(e.pegId);
        if (e.kind === 'relic' && e.relic === id) {
          if (e.webPeg !== undefined) highlights.add(e.webPeg);
          for (const peg of e.proofPegs ?? []) highlights.add(peg);
        }
      }
    }
    return { active, installed, hazards, meter, drop, highlights, drops: state.dropsLeft };
  }
  return { current: sample(current), fitted: sample(fitted), pegs, aim };
}
