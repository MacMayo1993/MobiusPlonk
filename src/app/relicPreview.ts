import {
  AIM,
  activeChoices,
  type Command,
  buildPegs,
  type Peg,
  chordEndpoints,
  encounter,
  meterFor,
  openPack,
  relicPurchaseBlock,
  step,
  type Cabinet,
  type HazardId,
  type PartId,
  type RelicId,
  type RunState,
} from '../core/index.ts';

/** A read-only example, using the same aim on both sides of the comparison.
 * The controller, saved run, pending purchase and pack are never touched. */
export function previewRelic(
  cab: Cabinet,
  run: RunState,
  id: RelicId,
  price: number,
  at?: number,
  trial?: Command,
) {
  if (at !== undefined && (!Number.isInteger(at) || at < 0 || at > AIM.span)) return null;
  if (
    run.phase !== 'workshop' ||
    !run.workshop ||
    relicPurchaseBlock(run.relics, id, run.cardStamps)
  )
    return null;
  const pack = openPack(run.workshop);
  const source = pack ? step(run, { type: 'skipPack', pack }).state : run;
  const current = step(source, { type: 'leaveWorkshop' }).state;
  // A trial starts over from the same Workshop on each change, including a canceled stake.
  const inventory: RunState = {
    ...source,
    relics: [...source.relics, id],
    cash: Math.max(0, source.cash - price),
    workshop: {
      ...source.workshop!,
      ...(source.workshop?.shopOffers && {
        shopOffers: source.workshop.shopOffers.map((o) =>
          o?.kind === 'relic' && o.relic === id ? null : o,
        ),
      }),
    },
  };
  const deal = id === 'layaway' || id === 'pawnShop';
  const setup = deal ? inventory : step(inventory, { type: 'leaveWorkshop' }).state;
  const change =
    trial?.type === 'configure' && trial.id === id ? step(setup, trial) : { state: setup };
  if (change.rejected) return null;
  const fitted = deal ? step(change.state, { type: 'leaveWorkshop' }).state : change.state;
  const pegs = buildPegs(cab);
  const gold = meterFor(fitted).zones.find((z) => z.kind === 'crit');
  const paired = [
    'goldNotchMitosis',
    'violetFusion',
    'billiardResonance',
    'savantMagritte',
    'chorusEffect',
    'tradingPlaces',
    'quantumEntanglement',
    'binaryStar',
    'hotPotato',
    'redshift',
  ];
  const aim =
    at ??
    (gold && paired.includes(id)
      ? Math.floor((gold.from + gold.to) / 2)
      : [
            'railJet',
            'twistedRibbon',
            'returnTrip',
            'apertureShift',
            'windingNumber',
            'kleinBottle',
          ].includes(id)
        ? 105
        : 438);
  return {
    current: sample(cab, current, pegs, aim, id),
    fitted: {
      ...sample(cab, fitted, pegs, aim, id),
      setup: deal ? setup : change.state,
      dealCash: deal ? change.state.cash - setup.cash : 0,
    },
    pegs,
    aim,
  };
}

/** Run the exact next launch on a hypothetical Workshop exit. Each attempt
 * starts from the same untouched board, including wear, memory and cash. */
export function testLaunch(cab: Cabinet, run: RunState, at: number) {
  if (
    run.phase !== 'workshop' ||
    !run.workshop ||
    !Number.isSafeInteger(at) ||
    at < 0 ||
    at > AIM.span
  )
    return null;
  const pack = openPack(run.workshop);
  const source = pack ? step(run, { type: 'skipPack', pack }).state : run;
  const state = step(source, { type: 'leaveWorkshop' }).state;
  const pegs = buildPegs(cab);
  const view = sample(cab, state, pegs, at);
  return { current: view, fitted: { ...view, setup: state, dealCash: 0 }, pegs, aim: at };
}
/**
 * The pegs a card works on before any drop: the ones its preview and its showcase light. Empty
 * for a card that does not single out pegs.
 */
export function relicPegs(
  id: RelicId,
  cab: Cabinet,
  pegs: readonly Peg[],
  installed: ReadonlyMap<number, PartId>,
  hazards: ReadonlyMap<number, HazardId>,
  chord?: readonly [number, number],
): number[] {
  const out: number[] = [];
  for (const p of pegs) {
    const plain = !installed.has(p.id) && !hazards.has(p.id);
    if (
      (['polarityPolish', 'skippingStone'].includes(id) && plain) ||
      (id === 'lodestone' && installed.has(p.id)) ||
      (id === 'turnabout' && hazards.has(p.id)) ||
      (id === 'groundingStrap' && hazards.get(p.id) === 'rift') ||
      (id === 'wishbone' && p.row === Math.floor(cab.rows.length / 2)) ||
      (['rowLedger', 'columnLedger'].includes(id) && !hazards.has(p.id))
    )
      out.push(p.id);
  }
  if (id === 'euclidsChord')
    for (const peg of chordEndpoints(cab, pegs, chord) ?? []) out.push(peg.id);
  return out;
}

function sample(cab: Cabinet, state: RunState, pegs: readonly Peg[], aim: number, id?: RelicId) {
  const plan = encounter(state, cab);
  const active = state.relics.filter((_, i) => !plan.covered.includes(i));
  const installed = new Map(
    state.placements
      .filter((p) => !plan.taken.includes(p.pegId) && p.pegId !== state.exhibits?.pawn)
      .map((p) => [p.pegId, p.part]),
  );
  const hazards = new Map(state.hazards.map((h) => [h.pegId, h.hazard]));
  const meter = meterFor(state);
  const result = step(state, { type: 'launch', at: aim });
  const drop = result.drop!;
  const highlights = new Set<number>();
  if (id && active.includes(id)) {
    for (const peg of relicPegs(id, cab, pegs, installed, hazards, state.chord))
      highlights.add(peg);
    for (const e of drop.ledger) {
      if ('credits' in e && 'pegId' in e && e.credits?.some((c) => c.relic === id))
        highlights.add(e.pegId);
      if (e.kind === 'pulse' && e.pulseRelic === id) highlights.add(e.pegId);
      if (e.kind === 'relic' && e.relic === id) {
        if (e.targetPeg !== undefined) highlights.add(e.targetPeg);
        if (e.webPeg !== undefined) highlights.add(e.webPeg);
        for (const peg of e.proofPegs ?? []) highlights.add(peg);
      }
    }
  }
  const choices = activeChoices(state, cab);
  const shift = active.includes('carousel') ? choices.carousel?.[0] : 0;
  return {
    setup: state,
    dealCash: 0,
    choices,
    swapped: plan.swapped,
    shift: shift === 1 ? 1 : shift === 2 ? -1 : 0,
    active,
    installed,
    hazards,
    meter,
    drop,
    highlights,
    drops: state.dropsLeft,
    requested: result.applied!.requested,
    zone: result.aim?.zone,
  };
}
