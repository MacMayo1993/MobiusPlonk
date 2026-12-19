import { isExhibit, strength, type ExhibitState } from '../core/index.ts';
import {
  isGuardPeg,
  buildPegs,
  discsForDrop,
  dropsForRound,
  startContract,
  meterFor,
  AIM,
  CARD_STAMP_EFFECT,
  chuteX,
  DISCS,
  EMPTY_BOARD,
  HAZARDS,
  isSavant,
  isMotionRelic,
  mirrorSocket,
  PARTS,
  PART_TABLES,
  PHYSICS,
  RELICS,
  simulateDrop,
  socketsFor,
  STAMPS,
  STARTER_CABINET,
  type CardStamps,
  type DiscId,
  type DropInput,
  type DropResult,
  type Facing,
  type HazardId,
  type LedgerEvent,
  type PartId,
  type RelicId,
  type StampId,
} from '../core/index.ts';
import { walkthroughDrop, walkthroughPegs } from './walkthroughDrop.ts';

/**
 * Deterministic live demonstrations for Euclid's Elements · Book III (Field Guide).
 * Every page showcase and every individual card/hazard simulates a real
 * drop on STARTER_CABINET so the live 3D board can play it inside the recessed Magritte window.
 */

export type DemoItemKind = 'part' | 'relic' | 'disc' | 'stamp' | 'hazard';

export interface LiveDemoScene {
  readonly key: string;
  readonly title: string;
  readonly subtitle: string;
  readonly backdrop: number;
  readonly placements: ReadonlyMap<number, PartId>;
  readonly stamps: ReadonlyMap<number, StampId>;
  readonly hazards: ReadonlyMap<number, HazardId>;
  readonly relics: readonly RelicId[];
  readonly cardStamps?: CardStamps;
  readonly drop: DropResult;
  readonly roundsCleared?: number;
  readonly pegMemory?: Readonly<Record<number, number>>;
  readonly hazardStacks?: Readonly<Record<number, number>>;
  readonly inspectPeg: number | null;
}

const DEMO_ROUNDS_CLEARED = 4;
const pegs = buildPegs(STARTER_CABINET);
const pegAt = (row: number, col: number): number =>
  pegs.find((p) => p.row === row && p.col === col)!.id;

const demoCache = new Map<string, LiveDemoScene>();

function pickDrop(
  base: Omit<DropInput, 'seed' | 'cabinet'>,
  predicate: (result: DropResult) => boolean,
  seeds = 36,
  startSeed = 11,
): DropResult {
  let best: DropResult | null = null;
  for (let i = 0; i < seeds; i++) {
    const result = simulateDrop({ ...base, cabinet: STARTER_CABINET, seed: startSeed + i * 7 });
    if (predicate(result)) return result;
    if (!best || result.settlement.payout > best.settlement.payout) best = result;
  }
  return best!;
}

const hasEvent = (result: DropResult, check: (e: LedgerEvent) => boolean): boolean =>
  result.ledger.some(check);

// Start with a known example of the requested effect. Keep the search fallback for
// different peg ranks and facings in the Mint.
const firstSeed: Partial<Record<PartId | RelicId | DiscId, number>> = {
  // Show the payoff inside the four-second clip, including both Magritte landings.
  savantMagritte: 12,
  savantDali: 2,
  savantEscher: 3,
  savantChirico: 1,
  savantMiro: 1,
  savantGalton: 9,
  parityAmplifier: 116,
  aegisPeg: 1,
  fastPassPeg: 367,
  gyroscopePeg: 1,
  skeletonKeyPeg: 1,
  turnabout: 1,
  mobiusKnot: 116,
  ouroboros: 116,
  chainBell: 25,
  keystone: 25,
  escrowPeg: 51,
  bankShot: 18,
  climber: 39,
  shadowPeg: 39,
  debtCollector: 39,
  pocketMagnet: 25,
  euclidsChord: 18,
  billiardResonance: 18,
  violetFusion: 25,
  sympatheticBins: 18,
  seamTwin: 18,
  deadeye: 25,
};

export function buildPartDemo(id: PartId, rank = 0, facing?: Facing): LiveDemoScene {
  const def = PARTS[id];
  const placements = new Map<number, PartId>();
  const stamps = new Map<number, StampId>();
  const hazards = new Map<number, HazardId>();
  let relics: RelicId[] = [];
  let x: number;
  let discs = 1;
  let lastDrop = false;
  let inspectPeg: number | null;

  let memory: DropInput['memory'];
  if (isGuardPeg(id)) {
    inspectPeg = id === 'aegisPeg' || id === 'skeletonKeyPeg' ? 2 : 1;
    placements.set(inspectPeg, id);
    x = pegs[2]!.x + 4;
    if (id === 'aegisPeg') hazards.set(9, 'rustPeg');
    if (id === 'gyroscopePeg') hazards.set(2, 'rift');
    if (id === 'skeletonKeyPeg') {
      hazards.set(3, 'wetInk');
      discs = 5;
    }
    if (id === 'fastPassPeg') {
      x = pegs[2]!.x;
      hazards.set(2, 'crowdGate');
      discs = 5;
    }
  } else if (id === 'rubberBandPeg') {
    const a = pegAt(0, 2);
    const b = a + 1;
    placements.set(a, id);
    placements.set(b, id);
    x = (pegs[a]!.x + pegs[b]!.x) / 2;
    inspectPeg = a;
  } else if (
    ['supernovaPeg', 'vanishingPointPeg', 'wetPaintPeg', 'stencilPeg', 'badPressPeg'].includes(id)
  ) {
    const p = pegAt(0, 3);
    placements.set(p, id);
    inspectPeg = p;
    x = pegs[p]!.x + 2;
    if (id === 'stencilPeg')
      memory = {
        ...EMPTY_BOARD,
        stencilPrint: { part: 'glassPeg', ops: [{ kind: 'mulMult', factorMilli: 2000 }] },
      };
    if (id === 'badPressPeg') memory = { ...EMPTY_BOARD, pressBank: { chips: 32, multMilli: 300 } };
    if (id === 'supernovaPeg')
      memory = { ...EMPTY_BOARD, pegs: { [p]: PARTS.supernovaPeg.params.threshold - 1 } };
    if (id === 'wetPaintPeg')
      memory = { ...EMPTY_BOARD, coats: { [pegAt(1, 2)]: 200, [pegAt(1, 3)]: 200 } };
    if (id === 'vanishingPointPeg' || id === 'supernovaPeg') {
      placements.set(pegAt(1, 2), 'mint');
      placements.set(pegAt(1, 3), 'furnace');
    }
  } else if (id === 'escrowPeg') {
    inspectPeg = pegAt(0, 0);
    placements.set(inspectPeg, id);
    placements.set(pegAt(1, 0), 'inverterGate');
    x = pegs[inspectPeg]!.x;
  } else if (id === 'stitchPair') {
    const sockets = socketsFor(STARTER_CABINET, 'stitchPair', pegAt(2, 0))!;
    for (const s of sockets) placements.set(s, 'stitchPair');
    placements.set(pegAt(1, 0), 'seamMagnet');
    x = chuteX(STARTER_CABINET, 0);
    inspectPeg = sockets[0]!;
  } else if (id === 'wormholePair') {
    const sockets = socketsFor(STARTER_CABINET, 'wormholePair', pegAt(1, 1))!;
    for (const s of sockets) placements.set(s, 'wormholePair');
    x = pegs[sockets[0]!]!.x;
    inspectPeg = sockets[0]!;
  } else if (id === 'tracingPeg') {
    const p = pegAt(1, 2);
    placements.set(p, 'tracingPeg');
    placements.set(pegAt(1, 3), 'glassPeg');
    x = pegs[p]!.x;
    inspectPeg = p;
  } else if (id === 'mirrorPeg') {
    const p = pegAt(1, 1);
    placements.set(p, 'mirrorPeg');
    placements.set(mirrorSocket(STARTER_CABINET, pegs[p]!).id, 'furnace');
    x = pegs[p]!.x;
    inspectPeg = p;
  } else if (id === 'chainBell' || id === 'keystone') {
    const p = pegAt(2, 3);
    placements.set(p, id);
    placements.set(pegAt(1, 2), 'mint');
    placements.set(pegAt(1, 3), 'furnace');
    placements.set(pegAt(2, 2), 'mint');
    placements.set(pegAt(2, 4), 'furnace');
    x = pegs[p]!.x;
    inspectPeg = p;
  } else if (id === 'echoChamber') {
    const p = pegAt(0, 3);
    placements.set(p, 'echoChamber');
    placements.set(pegAt(1, 3), 'glassPeg');
    placements.set(pegAt(1, 2), 'furnace');
    x = pegs[p]!.x;
    inspectPeg = p;
  } else if (id === 'quotientPeg') {
    const p = pegAt(2, 3);
    placements.set(p, 'quotientPeg');
    hazards.set(pegAt(2, 2), 'rustPeg');
    hazards.set(pegAt(2, 4), 'leechPeg');
    hazards.set(pegAt(3, 3), 'rift');
    x = pegs[pegAt(2, 2)]!.x;
    inspectPeg = p;
  } else if (id === 'shadowPeg' || id === 'debtCollector') {
    const p = pegAt(2, 3);
    placements.set(p, id);
    hazards.set(pegAt(1, 3), id === 'shadowPeg' ? 'rift' : 'rustPeg');
    x = pegs[p]!.x;
    inspectPeg = p;
  } else if (id === 'duskLamp') {
    const p = pegAt(1, 3);
    placements.set(p, 'duskLamp');
    lastDrop = true;
    x = pegs[p]!.x;
    inspectPeg = p;
  } else if (id === 'inheritancePeg') {
    inspectPeg = pegAt(0, 3);
    placements.set(inspectPeg, id);
    placements.set(pegAt(1, 2), 'splitterPrism');
    placements.set(pegAt(1, 3), 'splitterPrism');
    x = pegs[inspectPeg]!.x + 4;
  } else if (id === 'compoundPeg') {
    inspectPeg = pegAt(1, 3);
    placements.set(pegAt(0, 3), 'furnace');
    placements.set(inspectPeg, id);
    x = pegs[pegAt(0, 3)]!.x + 4;
  } else if (id === 'equalizerPeg' || id === 'vampirePeg' || id === 'conductorPeg') {
    inspectPeg = pegAt(0, 3);
    placements.set(inspectPeg, id);
    discs = 3;
    x = pegs[inspectPeg]!.x;
  } else if (id === 'bellows') {
    const p = pegAt(2, 3);
    placements.set(p, 'bellows');
    discs = 3;
    x = pegs[p]!.x;
    inspectPeg = p;
  } else if (id === 'mobiusKnot' || id === 'parityAmplifier' || id === 'ouroboros') {
    const p = pegAt(2, 4);
    placements.set(p, id);
    placements.set(pegAt(1, 0), 'seamMagnet');
    relics = ['twistedRibbon'];
    x = chuteX(STARTER_CABINET, 0);
    inspectPeg = p;
  } else if (id === 'seamMagnet' || id === 'bankShot') {
    const p = pegAt(1, 0);
    placements.set(p, id);
    x = chuteX(STARTER_CABINET, 0);
    inspectPeg = p;
  } else if (id === 'climber') {
    const p = pegAt(2, 4);
    placements.set(p, 'climber');
    placements.set(pegAt(4, 1), 'inverterGate');
    x = pegs[pegAt(4, 1)]!.x;
    inspectPeg = p;
  } else {
    const p = pegAt(1, 3);
    placements.set(p, id);
    if (id === 'crucible') placements.set(pegAt(1, 2), 'mint');
    if (id === 'abacusPeg') {
      const { bankCap, growth } = PART_TABLES[rank]!.abacusPeg.params;
      memory = { ...EMPTY_BOARD, pegs: { [p]: bankCap - growth } };
    }
    x = pegs[p]!.x;
    inspectPeg = p;
  }

  const drop = pickDrop(
    {
      placements,
      ...(memory && { memory }),
      stamps,
      hazards,
      relics,
      x,
      ...(isGuardPeg(id) && { launchSpacing: 0 }),
      ranks: [...placements].filter(([, part]) => part === id).map(([pegId]) => ({ pegId, rank })),
      ...(facing !== undefined ? { facing: new Map([[inspectPeg, facing]]) } : {}),
      crit: id === 'escrowPeg',
      discs,
      lastDrop,
      wallet: 14,
      roundsCleared: DEMO_ROUNDS_CLEARED,
    },
    (r) =>
      isGuardPeg(id)
        ? hasEvent(r, (e) => e.kind === 'guard' && e.part === id && !!e.bonusMilli)
        : [
              'equalizerPeg',
              'vampirePeg',
              'conductorPeg',
              'inheritancePeg',
              'rubberBandPeg',
              'supernovaPeg',
              'vanishingPointPeg',
              'wetPaintPeg',
              'stencilPeg',
              'badPressPeg',
            ].includes(id)
          ? hasEvent(r, (e) => e.kind === 'transfer' && e.part === id)
          : hasEvent(
              r,
              (e) =>
                e.kind === 'contact' &&
                (id !== 'compoundPeg' || !!e.compounded) &&
                e.part === id &&
                (id !== 'escrowPeg' || (e.face === 1 && e.pegMemory === 0)),
            ),
    36,
    firstSeed[id],
  );

  return {
    key: `part:${id}`,
    ...(memory && { pegMemory: memory.pegs }),
    roundsCleared: DEMO_ROUNDS_CLEARED,
    title: def.name,
    subtitle: def.summary,
    backdrop: 3,
    placements,
    stamps,
    hazards,
    relics,
    drop,
    inspectPeg,
  };
}

function buildRelicDemo(id: RelicId): LiveDemoScene {
  const def = RELICS[id];
  const placements = new Map<number, PartId>([
    [pegAt(2, 2), 'mint'],
    [pegAt(2, 4), 'furnace'],
  ]);
  const stamps = new Map<number, StampId>();
  const hazards = new Map<number, HazardId>();
  let relics: RelicId[] = [id];
  let x = STARTER_CABINET.width * 0.5;
  let discs = 1;
  let crit = false;
  let memory = EMPTY_BOARD;
  let backdrop = isSavant(id) ? 9 : 4;

  // Real contact, catcher and split examples for configurable relics.
  const example: ExhibitState = {};
  if (isExhibit(id)) {
    x = pegs[2]!.x + 2;
    const mark = { peg: 2, face: 1 as const, event: 1, chip: 0, base: 35, loss: 20, drain: 0 };
    example.trace = {
      stops: [mark],
      trail: [2, 3, 9, 10, 15, 16, 22, 23],
      paint: [mark],
      prints: [mark],
      refunds: [mark],
      peak: 1000,
    };
    example.choices = {
      carousel: [1],
      calledShot: [2],
      trapdoor: [2],
      rubberBand: [2, 3],
      bookmark: [1],
      stencil: [1, 2],
      badPress: [1, 2],
      allIn: [4],
      safetyPin: [7, 2],
      forbiddenFruit: [2],
      vanishingPoint: [2],
      binaryStar: [0],
    };
    if (['tradingPlaces', 'binaryStar', 'hotPotato', 'quantumEntanglement'].includes(id)) discs = 2;
    if (id === 'safetyPin' || id === 'forbiddenFruit') hazards.set(2, 'rustPeg');
    if (id === 'windingNumber' || id === 'kleinBottle') {
      x = chuteX(STARTER_CABINET, 0);
      placements.set(pegAt(1, 0), 'seamMagnet');
    }
    if (id === 'supernova') {
      for (const p of pegs) placements.set(p.id, p.row % 2 ? 'furnace' : 'ballast');
    }
    if (id === 'rubberBand') x = (pegs[2]!.x + pegs[3]!.x) / 2;
    if (id === 'antipodalTwins') placements.set(pegs.length - 3, 'mint');
  }
  const stage = { ...startContract(11), relics, dropsLeft: 1 };
  if (id === 'twinHopper') discs = discsForDrop(stage);
  if (id === 'rowLedger' || id === 'columnLedger') {
    const hits = Object.fromEntries(
      pegs.map((peg) => [
        id === 'rowLedger' ? peg.row : Math.round(peg.x),
        RELICS[id].params.maxHits - 1,
      ]),
    );
    memory =
      id === 'rowLedger'
        ? { ...memory, rowLedgerHits: hits }
        : { ...memory, columnLedgerHits: hits };
  } else if (id === 'polarityPolish') {
    x = chuteX(STARTER_CABINET, 0);
    placements.set(pegAt(2, 1), 'inverterGate');
  } else if (id === 'frontispiece' || id === 'colophon' || id === 'hinge' || id === 'dittoMark') {
    relics = ['frontispiece', 'twistedRibbon', 'brassResonance', 'dittoMark', 'hinge', 'colophon'];
    backdrop = 6;
  } else if (
    id === 'twistedRibbon' ||
    id === 'railJet' ||
    id === 'redshift' ||
    id === 'apertureShift' ||
    id === 'pocketMagnet' ||
    id === 'returnTrip'
  ) {
    placements.set(pegAt(1, 0), 'seamMagnet');
    x = chuteX(STARTER_CABINET, 0);
  } else if (id === 'velvetRim') {
    relics = ['kickStart', id];
  } else if (id === 'tallyStick') {
    placements.set(pegAt(1, 0), 'seamMagnet');
    x = chuteX(STARTER_CABINET, 0);
    memory = { ...EMPTY_BOARD, tallyNotches: 12 };
  } else if (id === 'lodestone') {
    placements.set(pegAt(1, 1), 'mint');
    placements.set(pegAt(2, 2), 'furnace');
    placements.set(pegAt(3, 1), 'chainBell');
    x = chuteX(STARTER_CABINET, 1);
  } else if (id === 'turnabout') {
    hazards.set(2, 'rustPeg');
    hazards.set(9, 'leechPeg');
    x = pegs[2]!.x + 4;
  } else if (id === 'groundingStrap') {
    hazards.set(pegAt(1, 3), 'rift');
    x = pegs[pegAt(1, 3)]!.x;
  } else if (id === 'violetFusion') {
    discs = 2;
    crit = true;
    relics = [id, 'solarInversion'];
  } else if (id === 'kingmaker') {
    discs = 2;
    crit = true;
  } else if (id === 'billiardResonance' || id === 'chorusEffect' || id === 'sympatheticBins') {
    discs = 3;
    relics = [id, 'solarInversion'];
  } else if (id === 'bookends') {
    discs = 2;
    placements.set(pegAt(1, 0), 'seamMagnet');
    x = chuteX(STARTER_CABINET, 1);
  } else if (id === 'goldNotchMitosis') {
    crit = true;
    discs = 2;
  } else if (id === 'lookingGlass') {
    // Seed the target from a deterministic rehearsal so the example always lands on it.
    const landing = simulateDrop({ cabinet: STARTER_CABINET, placements, x, seed: 11 }).memory
      .lastSlab!;
    memory = { ...EMPTY_BOARD, lastSlab: 2 * STARTER_CABINET.bins.length - 1 - landing };
  } else if (id === 'fullHouse') {
    memory = { ...EMPTY_BOARD, lit: [0, 1, 2] };
  } else if (id === 'ghostReel') {
    memory = { ...EMPTY_BOARD, lastLaunchX: chuteX(STARTER_CABINET, 1) };
    x = chuteX(STARTER_CABINET, 4);
  } else if (id === 'pendulumDrop') {
    memory = { ...EMPTY_BOARD, dropParity: 1, lastSlab: 1 };
  } else if (id === 'savantMagritte' || id === 'savantMobius' || id === 'savantEuclid') {
    placements.set(pegAt(1, 0), 'seamMagnet');
    placements.set(pegAt(2, 1), 'furnace');
    placements.set(pegAt(3, 4), 'chainBell');
    x = chuteX(STARTER_CABINET, 0);
    backdrop = 8;
  } else if (id === 'savantMiro') {
    placements.set(pegAt(1, 3), 'furnace');
    placements.set(pegAt(2, 2), 'chainBell');
    placements.set(pegAt(3, 3), 'glassPeg');
    x = STARTER_CABINET.width * 0.46;
    backdrop = 9;
  } else if (id === 'savantGalton' || id === 'savantEscher') {
    placements.set(pegAt(2, 3), 'chainBell');
    x = STARTER_CABINET.width * 0.48;
    backdrop = 8;
  } else if (id === 'savantDali') {
    relics = ['savantDali', 'sympatheticBins'];
    x = chuteX(STARTER_CABINET, 5);
    backdrop = 9;
  } else if (id === 'savantChirico') {
    placements.set(pegAt(1, 4), 'glassPeg');
    placements.set(pegAt(2, 4), 'furnace');
    x = chuteX(STARTER_CABINET, 1);
    backdrop = 9;
  }

  const drop = pickDrop(
    {
      placements,
      stamps,
      hazards,
      relics,
      x,
      discs,
      crit,
      memory,
      ...(isExhibit(id) && { exhibits: example, wallet: 4 }),
      lastDrop: id === 'twinHopper',
      ...(id === 'savantGalton' ? { galtonRound: { centerChips: 3, pointsToClear: 500 } } : {}),
      roundsCleared: DEMO_ROUNDS_CLEARED,
    },
    (r) =>
      id === 'polarityPolish'
        ? hasEvent(r, (e) => e.kind === 'relic' && e.relic === id && !!e.landingBonus)
        : id === 'layaway' ||
          id === 'pawnShop' ||
          (isMotionRelic(id) &&
            !['railJet', 'skippingStone', 'redshift', 'velvetRim'].includes(id)) ||
          (id === 'groundingStrap' && r.tracks.some((t) => t.groundedAt !== undefined)) ||
          (id === 'twinHopper' && r.tracks.length === 2) ||
          ['extraToken', 'gildedNotch', 'steadyHand', 'lodestone', 'heavyCoin'].includes(id) ||
          hasEvent(
            r,
            (e) =>
              (e.kind === 'relic' &&
                e.relic === id &&
                (id !== 'velvetRim' || e.ops.some((op) => op.kind === 'addMult'))) ||
              ('credits' in e && !!e.credits?.some((c) => c.relic === id)),
          ) ||
          ((id === 'rowLedger' || id === 'columnLedger') &&
            hasEvent(r, (e) => e.kind === 'contact' && !e.passed && e.ops.length > 1)) ||
          (id === 'savantMagritte' && r.tracks.length >= 2) ||
          (id === 'savantEscher' && hasEvent(r, (e) => e.kind === 'bin')) ||
          (id === 'savantGalton' && r.tracks.length >= 3),
    36,
    firstSeed[id],
  );

  let subtitle: string = def.summary;
  if (id === 'pawnShop')
    subtitle +=
      ' Workshop example · take $' +
      strength('pawnShop') +
      ' now and get the peg back after Closing.';
  if (id === 'layaway')
    subtitle +=
      ' Workshop example · reserve a $7 card for $1 and pay $' +
      (6 - strength('layaway')) +
      ' next time.';
  if (id === 'extraToken')
    subtitle +=
      ' Opening round · ' + dropsForRound([], 1) + ' → ' + dropsForRound(relics, 1) + ' drops.';
  if (id === 'steadyHand')
    subtitle += ' Sweep · ' + AIM.sweepMs + ' → ' + meterFor(stage).sweepMs + ' ms.';
  if (id === 'gildedNotch') {
    const zone = meterFor(stage).zones.find((z) => z.kind === 'crit')!;
    subtitle += ' Gold · ' + AIM.critWidth + ' → ' + (zone.to - zone.from) + ' units.';
  }
  return {
    key: `relic:${id}`,
    title: def.name,
    subtitle,
    backdrop,
    placements,
    stamps,
    hazards,
    relics,
    drop,
    inspectPeg: null,
  };
}

function buildDiscDemo(id: DiscId): LiveDemoScene {
  const def = DISCS[id];
  const placements = new Map<number, PartId>([
    [pegAt(1, 3), 'furnace'],
    [pegAt(2, 2), 'mint'],
    [pegAt(2, 4), 'chainBell'],
  ]);
  const x =
    id === 'seamTwin' || id === 'switchback' ? chuteX(STARTER_CABINET, 0) : pegs[pegAt(1, 3)]!.x;

  const drop = pickDrop(
    {
      placements,
      special: id,
      x,
      roundsCleared: 2,
    },
    (r) =>
      id === 'deadeye'
        ? hasEvent(r, (e) => e.kind === 'bin' && e.discBonus === 'deadeye')
        : id === 'seamTwin'
          ? r.tracks.length >= 2
          : id === 'switchback'
            ? r.stats.physicalCrossings > 0
            : hasEvent(r, (e) => e.kind === 'contact' && e.ops.length > 0),
    36,
    firstSeed[id],
  );

  return {
    key: `disc:${id}`,
    title: def.name,
    subtitle: def.summary,
    backdrop: 2,
    placements,
    stamps: new Map(),
    hazards: new Map(),
    relics: [],
    drop,
    inspectPeg: null,
  };
}

function buildStampDemo(id: StampId): LiveDemoScene {
  const def = STAMPS[id];
  const placements = new Map<number, PartId>([
    [pegAt(1, 3), 'mint'],
    [pegAt(2, 2), 'furnace'],
  ]);
  const stamps = new Map<number, StampId>();
  let relics: RelicId[] = ['frontispiece', 'twistedRibbon', 'colophon'];
  let cardStamps: CardStamps | undefined = { twistedRibbon: id };
  let inspectPeg: number | null = null;

  if (id === 'nonEuclidean') {
    relics = [
      'frontispiece',
      'twistedRibbon',
      'brassResonance',
      'fullHouse',
      'dittoMark',
      'hinge',
      'colophon',
    ];
    cardStamps = { fullHouse: 'nonEuclidean' };
  } else if (id === 'minimalist') {
    const corner = pegAt(6, 0);
    stamps.set(corner, 'minimalist');
    inspectPeg = corner;
  } else {
    const p = pegAt(1, 3);
    stamps.set(p, id);
    stamps.set(pegAt(2, 2), id);
    inspectPeg = p;
  }

  const drop = pickDrop(
    {
      placements,
      stamps,
      relics,
      cardStamps,
      x: id === 'minimalist' ? chuteX(STARTER_CABINET, 4) : pegs[pegAt(1, 3)]!.x,
    },
    (r) =>
      id === 'nonEuclidean' ||
      hasEvent(r, (e) => (e.kind === 'contact' && e.stamp === id) || e.kind === 'stamp'),
  );

  return {
    key: `stamp:${id}`,
    title: `${def.name} Motif`,
    subtitle: id === 'nonEuclidean' ? CARD_STAMP_EFFECT[id] : def.summary,
    backdrop: 6,
    placements,
    stamps,
    hazards: new Map(),
    relics,
    cardStamps,
    drop,
    inspectPeg,
  };
}

function buildHazardDemo(id: HazardId): LiveDemoScene {
  const def = HAZARDS[id];
  // Rehearse the actual penalty. A contact on the anchor peg alone does not
  // activate a rail, catcher, scale or gate.
  const target =
    id === 'shutter'
      ? pegs.at(-1)!.id
      : id === 'toll' || id === 'wetInk'
        ? 0
        : id === 'counterweight'
          ? 1
          : 2;
  const hazards = new Map<number, HazardId>([[target, id]]);
  const placements = new Map<number, PartId>();
  const relics: RelicId[] = id === 'shutter' ? ['savantDali'] : [];
  const stack =
    id === 'shutter'
      ? HAZARDS.shutter.params.slats
      : id === 'counterweight'
        ? 1 - HAZARDS.counterweight.params.weights
        : id === 'toll'
          ? HAZARDS.toll.params.notches + 1
          : 0;
  const hazardStacks = { [target]: stack };
  const drop = simulateDrop({
    cabinet: STARTER_CABINET,
    placements,
    hazards,
    relics,
    memory: { ...EMPTY_BOARD, hazardStacks },
    seed: id === 'crowdGate' ? 367 : id === 'shutter' ? 3 : id === 'toll' ? 6 : 1,
    x:
      id === 'toll'
        ? chuteX(STARTER_CABINET, 0)
        : id === 'shutter'
          ? chuteX(STARTER_CABINET, 4)
          : pegs[id === 'wetInk' ? 1 : target]!.x,
    discs: id === 'crowdGate' ? 5 : id === 'wetInk' ? 4 : 1,
    launchSpacing: 0,
  });

  return {
    key: `hazard:${id}`,
    title: def.name,
    subtitle: def.summary,
    backdrop: 10,
    placements,
    stamps: new Map(),
    hazards,
    relics,
    hazardStacks,
    drop,
    inspectPeg: target,
  };
}

export function buildItemDemo(kind: DemoItemKind, id: string): LiveDemoScene {
  const key = `${kind}:${id}`;
  const cached = demoCache.get(key);
  if (cached) return cached;
  let scene: LiveDemoScene;
  switch (kind) {
    case 'part':
      scene = buildPartDemo(id as PartId);
      break;
    case 'relic':
      scene = buildRelicDemo(id as RelicId);
      break;
    case 'disc':
      scene = buildDiscDemo(id as DiscId);
      break;
    case 'stamp':
      scene = buildStampDemo(id as StampId);
      break;
    case 'hazard':
      scene = buildHazardDemo(id as HazardId);
      break;
  }
  demoCache.set(key, scene);
  return scene;
}

// The guide gets a short lead-in to the selected event. Launch modifiers are
// visible on the very first frame. Settlement effects need the end of the track.
export function demoWindow(scene: LiveDemoScene) {
  const [kind, id] = scene.key.split(':');
  const { ledger, ticks } = scene.drop;
  const cue = ledger.find((e) => {
    switch (kind) {
      case 'part':
        if (id && isGuardPeg(id)) return e.kind === 'guard' && e.part === id;
        if (id === 'rubberBandPeg') return e.kind === 'bandBounce';
        if (id === 'compoundPeg') return e.kind === 'contact' && e.part === id && e.compounded;
        if (id === 'escrowPeg')
          return e.kind === 'contact' && e.part === id && e.face === 1 && e.pegMemory === 0;
        if (
          id === 'inheritancePeg' ||
          id === 'equalizerPeg' ||
          id === 'vampirePeg' ||
          id === 'conductorPeg'
        )
          return e.kind === 'transfer' && e.part === id;
        return e.kind === 'contact' && e.part === id;
      case 'disc':
        if (id === 'carbonCopy') return e.kind === 'bin' && e.copyStamp;
        if (id === 'seamTwin') return e.kind === 'cross' && e.twinId !== undefined;
        if (id === 'flywheel' || id === 'washer') return e.kind === 'contact';
        return e.kind === 'bin' && e.discBonus === id;
      case 'stamp':
        return (e.kind === 'contact' && e.stamp === id) || (e.kind === 'stamp' && e.stamp === id);
      case 'hazard':
        if (id === 'rift' || id === 'rustPeg' || id === 'leechPeg')
          return e.kind === 'contact' && e.hazard === id;
        return (
          e.kind === 'house' &&
          e.hazard === id &&
          e.action ===
            (id === 'crowdGate'
              ? 'hold'
              : id === 'wetInk'
                ? 'load'
                : id === 'counterweight'
                  ? 'tip'
                  : 'block')
        );
      case 'relic':
        if (id === 'velvetRim')
          return e.kind === 'relic' && e.relic === id && e.ops.some((op) => op.kind === 'addMult');
        return (
          ('relic' in e && e.relic === id) ||
          ('sourceRelic' in e && e.sourceRelic === id) ||
          ('credits' in e && e.credits?.some((credit) => credit.relic === id))
        );
      case 'page':
        if (id === '01-drop-flip') return e.kind === 'cross';
        if (id === '02-workshop') return e.kind === 'bin';
        if (id === '05-special-plonks') return e.kind === 'cross' && e.twinId !== undefined;
        if (id === '06-motifs') return e.kind === 'contact' && e.stamp;
        if (id === '08-combo-gallery') return e.kind === 'bin';
        if (id === '09-combo-swarm') return e.kind === 'relic' && e.fusion;
        if (id === '10-savants-cards' || id === '11-savants-swarm' || id === '12-savants-geometry')
          return (
            (e.kind === 'relic' && isSavant(e.relic)) ||
            ('sourceRelic' in e && e.sourceRelic && isSavant(e.sourceRelic))
          );
        if (id === '13-hazards-boss') return e.kind === 'contact' && e.hazard;
        return e.kind === 'relic' || (e.kind === 'contact' && e.part) || e.kind === 'split';
    }
  });
  const cueTick = cue?.tick ?? 0;
  const fromTick = Math.max(0, cueTick - Math.round(0.65 * PHYSICS.tickHz));
  const until = fromTick + 4 * PHYSICS.tickHz;
  // Let a nearby catcher finish its bounce. Never report a clipped drop as paid.
  return { fromTick, cue, loopAt: until < ticks ? until : Infinity };
}

export function buildPageDemo(pageKey: string): LiveDemoScene {
  const cached = demoCache.get(`page:${pageKey}`);
  if (cached) return cached;

  let scene: LiveDemoScene;
  switch (pageKey) {
    case '01-drop-flip': {
      const placements = walkthroughPegs;
      const drop = walkthroughDrop();
      scene = {
        key: `page:${pageKey}`,
        title: 'Blue falls · Red rises',
        subtitle: 'The left rail flips the PLONK red. Watch it climb through Mint and Furnace.',
        backdrop: 1,
        placements,
        stamps: new Map(),
        hazards: new Map(),
        relics: [],
        drop,
        inspectPeg: null,
      };
      break;
    }

    case '02-workshop': {
      const placements = new Map<number, PartId>([
        [pegAt(1, 2), 'mint'],
        [pegAt(1, 4), 'furnace'],
        [pegAt(3, 3), 'chainBell'],
        [pegAt(4, 2), 'echoChamber'],
      ]);
      const relics: RelicId[] = ['twistedRibbon', 'frontispiece', 'savantDali'];
      const drop = pickDrop(
        { placements, relics, x: STARTER_CABINET.width * 0.48, roundsCleared: 3 },
        (r) => r.settlement.payout > 300,
      );
      scene = {
        key: `page:${pageKey}`,
        title: 'Upgraded Level 4 Cabinet',
        subtitle: 'When you clear a round, the last drop’s paths stay on the glass.',
        backdrop: 3,
        placements,
        stamps: new Map(),
        hazards: new Map(),
        relics,
        drop,
        inspectPeg: null,
      };
      break;
    }

    case '03-peg-parts': {
      const placements = new Map<number, PartId>([
        [pegAt(1, 2), 'mint'],
        [pegAt(1, 4), 'furnace'],
        [pegAt(2, 3), 'chainBell'],
        [pegAt(3, 1), 'seamMagnet'],
        [pegAt(3, 3), 'echoChamber'],
        [pegAt(3, 5), 'blackHole'],
        [pegAt(4, 2), 'tracingPeg'],
        [pegAt(4, 3), 'glassPeg'],
        [pegAt(5, 4), 'splitterPrism'],
        [pegAt(6, 2), 'mobiusKnot'],
      ]);
      const relics: RelicId[] = ['twistedRibbon', 'polarityPolish'];
      const drop = pickDrop(
        { placements, relics, x: STARTER_CABINET.width * 0.5, discs: 2 },
        (r) => r.settlement.payout > 800,
      );
      scene = {
        key: `page:${pageKey}`,
        title: 'Peg Parts Showcase',
        subtitle: 'Pick any of the Peg Parts below to watch it fire live.',
        backdrop: 3,
        placements,
        stamps: new Map(),
        hazards: new Map(),
        relics,
        drop,
        inspectPeg: null,
      };
      break;
    }

    case '04-relics-gallery': {
      const placements = new Map<number, PartId>([
        [pegAt(2, 2), 'mint'],
        [pegAt(2, 4), 'furnace'],
        [pegAt(4, 3), 'parityAmplifier'],
      ]);
      const relics: RelicId[] = [
        'frontispiece',
        'twistedRibbon',
        'prismCascade',
        'billiardResonance',
        'dittoMark',
        'colophon',
      ];
      const drop = pickDrop(
        { placements, relics, x: STARTER_CABINET.width * 0.45, discs: 2 },
        (r) => hasEvent(r, (e) => e.kind === 'relic'),
      );
      scene = {
        key: `page:${pageKey}`,
        title: '6-Frame Gallery Vitrine',
        subtitle: 'Follow the arrows at either end of the gallery.',
        backdrop: 4,
        placements,
        stamps: new Map(),
        hazards: new Map(),
        relics,
        drop,
        inspectPeg: null,
      };
      break;
    }

    case '05-special-plonks': {
      scene = { ...buildItemDemo('disc', 'seamTwin'), key: `page:${pageKey}` };
      break;
    }

    case '06-motifs': {
      // Matching rows make the socket shape readable with and without an installed cap.
      const row: StampId[] = [
        'euclidean',
        'abstract',
        'surreal',
        'renaissance',
        'fractal',
        'minimalist',
      ];
      const placements = new Map<number, PartId>();
      const stamps = new Map<number, StampId>();
      row.forEach((stamp, col) => {
        stamps.set(pegAt(1, col), stamp);
        stamps.set(pegAt(3, col), stamp);
        placements.set(pegAt(3, col), 'chainBell');
      });
      const relics: RelicId[] = [
        'frontispiece',
        'twistedRibbon',
        'brassResonance',
        'fullHouse',
        'dittoMark',
        'hinge',
        'colophon',
      ];
      const cardStamps: CardStamps = {
        frontispiece: 'euclidean',
        twistedRibbon: 'surreal',
        brassResonance: 'fractal',
        fullHouse: 'nonEuclidean',
        dittoMark: 'renaissance',
        hinge: 'minimalist',
        colophon: 'abstract',
      };
      const drop = pickDrop(
        { placements, stamps, relics, cardStamps, x: 204 },
        (r) => hasEvent(r, (e) => e.kind === 'contact' && e.stamp === 'abstract'),
        36,
        5,
      );
      scene = {
        key: `page:${pageKey}`,
        title: 'Six peg motifs',
        subtitle: 'The same six rims on plain pegs and Chain Bells.',
        backdrop: 6,
        placements,
        stamps,
        hazards: new Map(),
        relics,
        cardStamps,
        drop,
        inspectPeg: null,
      };
      break;
    }

    case '07-combo-chains': {
      const placements = new Map<number, PartId>([
        [pegAt(1, 3), 'echoChamber'],
        [pegAt(2, 2), 'chainBell'],
        [pegAt(2, 3), 'tracingPeg'],
        [pegAt(2, 4), 'glassPeg'],
        [pegAt(3, 2), 'furnace'],
        [pegAt(3, 3), 'chainBell'],
        [pegAt(3, 4), 'echoChamber'],
        [pegAt(4, 3), 'parityAmplifier'],
      ]);
      const stamps = new Map<number, StampId>([
        [pegAt(2, 2), 'fractal'],
        [pegAt(2, 4), 'abstract'],
        [pegAt(3, 3), 'fractal'],
      ]);
      const relics: RelicId[] = ['brassResonance', 'polarityPolish', 'prismCascade'];
      const drop = simulateDrop({
        cabinet: STARTER_CABINET,
        placements,
        stamps,
        relics,
        x: STARTER_CABINET.width * 0.5,
        discs: 2,
        seed: 77,
      });
      scene = {
        key: `page:${pageKey}`,
        title: 'Peg Chains & Copiers',
        subtitle: 'Look for Fractal on Chain Bell and Abstract on Glass Peg.',
        backdrop: 5,
        placements,
        stamps,
        hazards: new Map(),
        relics,
        drop,
        inspectPeg: null,
      };
      break;
    }

    case '08-combo-gallery': {
      const placements = new Map<number, PartId>([
        [pegAt(1, 2), 'furnace'],
        [pegAt(2, 3), 'chainBell'],
        [pegAt(3, 4), 'seamMagnet'],
        [pegAt(4, 2), 'mobiusKnot'],
      ]);
      const relics: RelicId[] = [
        'frontispiece',
        'twistedRibbon',
        'brassResonance',
        'dittoMark',
        'hinge',
        'colophon',
      ];
      const drop = simulateDrop({
        cabinet: STARTER_CABINET,
        placements,
        relics,
        x: STARTER_CABINET.width * 0.45,
        discs: 2,
        seed: 91,
      });
      scene = {
        key: `page:${pageKey}`,
        title: 'Gallery Reading Order',
        subtitle: 'Frontispiece leads, Ditto Mark echoes, Hinge stacks, Colophon closes.',
        backdrop: 6,
        placements,
        stamps: new Map(),
        hazards: new Map(),
        relics,
        drop,
        inspectPeg: null,
      };
      break;
    }

    case '09-combo-swarm': {
      scene = { ...buildItemDemo('relic', 'violetFusion'), key: `page:${pageKey}` };
      break;
    }

    case '10-savants-cards': {
      const placements = new Map<number, PartId>([
        [pegAt(1, 2), 'furnace'],
        [pegAt(2, 3), 'chainBell'],
        [pegAt(3, 4), 'seamMagnet'],
      ]);
      const relics: RelicId[] = [
        'savantMobius',
        'savantEuclid',
        'savantMiro',
        'savantDali',
        'savantMagritte',
        'savantEscher',
      ];
      const drop = simulateDrop({
        cabinet: STARTER_CABINET,
        placements,
        relics,
        x: STARTER_CABINET.width * 0.48,
        seed: 44,
      });
      scene = {
        key: `page:${pageKey}`,
        title: 'Avante Savants Vitrine',
        subtitle: 'Pick a Savant below to see its effect on its own.',
        backdrop: 8,
        placements,
        stamps: new Map(),
        hazards: new Map(),
        relics,
        drop,
        inspectPeg: null,
      };
      break;
    }

    case '11-savants-swarm': {
      const placements = new Map<number, PartId>([
        [pegAt(2, 2), 'mint'],
        [pegAt(2, 4), 'furnace'],
        [pegAt(4, 1), 'seamMagnet'],
        [pegAt(4, 5), 'mobiusKnot'],
      ]);
      const relics: RelicId[] = [
        'savantMagritte',
        'savantEscher',
        'savantGalton',
        'savantMobius',
        'billiardResonance',
        'chorusEffect',
      ];
      const drop = simulateDrop({
        cabinet: STARTER_CABINET,
        placements,
        relics,
        x: STARTER_CABINET.width * 0.48,
        seed: 33,
      });
      scene = {
        key: `page:${pageKey}`,
        title: 'Magritte · Escher · Galton · Möbius',
        subtitle:
          'Magritte copies a chip’s score on a flip or hit 16. Watch each half land for ×2.',
        backdrop: 8,
        placements,
        stamps: new Map(),
        hazards: new Map(),
        relics,
        drop,
        inspectPeg: null,
      };
      break;
    }

    case '12-savants-geometry': {
      const placements = new Map<number, PartId>([
        [pegAt(1, 2), 'furnace'],
        [pegAt(2, 3), 'chainBell'],
        [pegAt(3, 2), 'glassPeg'],
        [pegAt(4, 4), 'echoChamber'],
      ]);
      const relics: RelicId[] = [
        'savantMiro',
        'savantEuclid',
        'savantChirico',
        'savantDali',
        'twistedRibbon',
        'sympatheticBins',
      ];
      const drop = simulateDrop({
        cabinet: STARTER_CABINET,
        placements,
        relics,
        x: STARTER_CABINET.width * 0.46,
        seed: 55,
      });
      scene = {
        key: `page:${pageKey}`,
        title: 'Miró · Euclid · de Chirico · Dalí',
        subtitle:
          'Revisit Miró’s web, complete a mirror pair, replay the path or splash across the edges.',
        backdrop: 9,
        placements,
        stamps: new Map(),
        hazards: new Map(),
        relics,
        drop,
        inspectPeg: null,
      };
      break;
    }

    case '13-hazards-boss':
    default: {
      const placements = new Map<number, PartId>([
        [pegAt(2, 3), 'quotientPeg'],
        [pegAt(1, 2), 'mint'],
        [pegAt(4, 4), 'furnace'],
      ]);
      const hazards = new Map<number, HazardId>([
        [pegAt(2, 2), 'rustPeg'],
        [pegAt(2, 4), 'leechPeg'],
        [pegAt(3, 3), 'rift'],
        [pegAt(5, 2), 'leechPeg'],
      ]);
      const relics: RelicId[] = ['groundingStrap', 'twistedRibbon', 'steadyHand'];
      const drop = pickDrop(
        { placements, hazards, relics, x: pegs[pegAt(2, 2)]!.x, roundsCleared: 5 },
        (r) => hasEvent(r, (e) => e.kind === 'contact' && Boolean(e.hazard)),
      );
      scene = {
        key: `page:${pageKey}`,
        title: 'Hazards & Quotient Peg',
        subtitle: 'Rust, Leech, and Rift inverted by Quotient Peg and cleansed by Grounding Strap.',
        backdrop: 10,
        placements,
        stamps: new Map(),
        hazards,
        relics,
        drop,
        inspectPeg: pegAt(2, 3),
      };
      break;
    }
  }

  demoCache.set(`page:${pageKey}`, scene);
  return scene;
}
