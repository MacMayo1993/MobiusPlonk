// Run with Node >=22.18. Example: node tools/scoring/cardAudit.mjs starter > starter.json
import assert from 'node:assert/strict';
import {
  STARTER_CABINET as cabinet,
  RULES_VERSION,
  PARTS,
  RELICS,
  DISCS,
  STAMPS,
  PLANS,
  CARD_STAMP_EFFECT,
  PEG_STAMP_IDS,
  PLONK_RANK,
  isSavant,
  hasRankBonus,
  runUpgradeCost,
  buildPegs,
  socketsFor,
  canDraw,
  plantHazards,
  bossFor,
  startContract,
  step,
  meterFor,
  dropsForRound,
  galleryCapacity,
  upgradeText,
  cardStampBlock,
  defaultFacing,
  encounter,
} from '../../src/core/index.ts';
import { auditAim } from './fixtures.ts';
import { buildItemDemo } from '../../src/app/cardDemos.ts';
import { dropReceipt } from '../../src/app/receipt.ts';

const pegs = buildPegs(cabinet);
const host = 'brassResonance';
const denseParts = [
  'mint',
  'inverterGate',
  'furnace',
  'scalingCore',
  'chainBell',
  'oddPeg',
  'oneSidedPeg',
  'echoChamber',
  'evenPeg',
  'brassBumper',
  'springCup',
  'ledgerPeg',
];
const cards = [
  ['peg', PARTS],
  ['gallery', RELICS],
  ['disc', DISCS],
  ['pegMotif', Object.fromEntries(PEG_STAMP_IDS.map((id) => [id, STAMPS[id]]))],
  ['cardMotif', STAMPS],
  ['plan', PLANS],
].flatMap(([type, defs]) =>
  Object.entries(defs).map(([id, def]) => {
    const rankable = type === 'peg' || (['gallery', 'disc'].includes(type) && hasRankBonus(id));
    return {
      type,
      id,
      name: def.name,
      price: def.price,
      group: type === 'gallery' && isSavant(id) ? 'Savant' : type,
      rule: type === 'cardMotif' ? CARD_STAMP_EFFECT[id] : (def.summary ?? def.text),
      rankable,
      upgradeCost: rankable ? [0, 1, 2].reduce((sum, n) => sum + runUpgradeCost(id, n), 0) : null,
      capstone: rankable ? upgradeText(id, 2)[1] : null,
    };
  }),
);

function launch(run, at) {
  const r = step(run, { type: 'launch', at });
  assert.ok(r.drop && r.applied, r.rejected);
  return r;
}
function fixture(seed, mode, useHistory = true) {
  let run = startContract(seed);
  const full = mode === 'full';
  const placements = full
    ? pegs.map((p) => ({ pegId: p.id, part: denseParts[(p.id + p.row * 3) % denseParts.length] }))
    : run.placements;
  const round = full ? 10 : 3,
    stage = full ? 3 : 1;
  const relics = full ? ['savantGalton', 'savantEscher', host] : [host];
  run = {
    ...run,
    placements,
    relics,
    round,
    roundsCleared: round - 1,
    stage,
    cash: [4, 14, 30][seed % 3],
    hazards: plantHazards(seed, round, cabinet, placements, bossFor(seed, round)),
    extraSockets: 0,
    dropsLeft: dropsForRound(relics, stage),
  };
  // Harvest history from the reference board. Candidate ownership starts at the measured drop.
  const prior = useHistory ? seed % run.dropsLeft : 0;
  for (let i = 0; i < prior; i++) {
    const played = launch(run, auditAim(run));
    run = {
      ...run,
      dropIndex: i + 1,
      dropsLeft: run.dropsLeft - 1,
      boardMemory: played.drop.memory,
      ...(played.drop.galtonCenterChips !== undefined && {
        galtonCenterChips: played.drop.galtonCenterChips,
      }),
      house: played.state.house,
    };
  }
  return run;
}
function observe(r) {
  const bins = r.drop.ledger.filter((e) => e.kind === 'bin').map((e) => e.row + '-' + e.bin);
  return {
    score: r.applied.delta,
    cash: r.drop.cashEarned,
    bins: bins.join('|'),
    columns: new Set(bins.map((b) => b.split('-').at(-1))).size,
    cleared: r.applied.after >= r.applied.quota,
  };
}
function anchors(base, drop) {
  const touched = drop.ledger.filter((e) => e.kind === 'contact').map((e) => e.pegId);
  const forbidden = new Set(base.hazards.map((p) => p.pegId));
  return [...new Set([...touched, ...pegs.map((p) => p.id)])].filter((p) => !forbidden.has(p));
}
function configure(item, base, order, mode) {
  const { id, type } = item;
  if (type === 'peg') {
    const installed = new Map(base.placements.map((p) => [p.pegId, p.part]));
    const available = new Set(order);
    for (const p of order) {
      const pair = socketsFor(cabinet, id, p);
      if (
        !pair ||
        !pair.every(
          (n) =>
            available.has(n) && (mode === 'full' ? installed.get(n) !== id : !installed.has(n)),
        )
      )
        continue;
      const memory = { ...base.boardMemory?.pegs };
      for (const pegId of pair) delete memory[pegId];
      return (rank) => ({
        ...base,
        ...(base.boardMemory && { boardMemory: { ...base.boardMemory, pegs: memory } }),
        placements: [
          ...base.placements.filter((o) => !pair.includes(o.pegId)),
          ...pair.map((pegId) => ({
            pegId,
            part: id,
            rank,
            ...(id === 'vaneMagnet' && { facing: defaultFacing(cabinet, pegs[pegId]) }),
          })),
        ].sort((a, b) => a.pegId - b.pegId),
      });
    }
    throw Error('No socket for ' + id);
  }
  if (type === 'disc') return (rank) => ({ ...base, loadedDisc: id, discRank: rank });
  if (type === 'gallery') {
    const relics = id === 'frontispiece' ? [id, ...base.relics] : [...base.relics, id];
    return (rank) => ({ ...base, relics, relicRanks: { [id]: rank } });
  }
  if (type === 'cardMotif') return () => ({ ...base, cardStamps: { [host]: id } });
  if (type === 'pegMotif') return () => ({ ...base, stamps: [{ pegId: order[0], stamp: id }] });
  // Pick a legal downstream exit (different column preferred); choose nearby diagonals for the lens.
  for (const from of order) {
    const inlet = pegs[from];
    const exits = pegs
      .filter((p) => canDraw(cabinet, [], id, from, p.id, pegs))
      .sort((a, b) => {
        function merit(p) {
          return (p.y > inlet.y ? 1000 : 0) + (p.x !== inlet.x ? 500 : 0) + p.y - inlet.y;
        }
        return merit(b) - merit(a) || a.id - b.id;
      });
    if (exits.length)
      return () => ({ ...base, drawings: [{ kind: id, from, to: exits[0].id, left: 3 }] });
  }
  throw Error('No endpoints for ' + id);
}
function compare(a, b) {
  return {
    d: b.score - a.score,
    c: b.cash - a.cash,
    route: b.bins !== a.bins,
    columns: b.columns - a.columns,
    win: Number(b.cleared) - Number(a.cleared),
  };
}
function quantile(values, p) {
  const a = [...values].sort((a, b) => a - b),
    i = (a.length - 1) * p,
    lo = Math.floor(i);
  return a[lo] + (a[Math.ceil(i)] - a[lo]) * (i - lo);
}
function aggregate(rows) {
  const ratios = rows.filter((r) => r.baseline > 0).map((r) => r.d / r.baseline);
  const d = rows.map((r) => r.d),
    n = rows.length;
  return {
    n,
    up: d.filter((x) => x > 0).length,
    down: d.filter((x) => x < 0).length,
    p10: quantile(d, 0.1),
    median: quantile(d, 0.5),
    ...(ratios.length ? { medianLift: quantile(ratios, 0.5) } : {}),
    p90: quantile(d, 0.9),
    cashMean: rows.reduce((a, r) => a + r.c, 0) / n,
    route: rows.filter((r) => r.route).length,
    wider: rows.filter((r) => r.columns > 0).length,
    narrower: rows.filter((r) => r.columns < 0).length,
    gainClear: rows.filter((r) => r.win > 0).length,
    loseClear: rows.filter((r) => r.win < 0).length,
  };
}
/** A partial board with support for multi-chip effects. */
function mixedPegs() {
  return pegs
    .filter((p) => p.id % 6 === p.row % 6)
    .map((p, i) => ({ pegId: p.id, part: denseParts[i % denseParts.length] }));
}

function mixedFixture(seed) {
  const placements = mixedPegs(),
    relics = ['solarInversion', host];
  let run = {
    ...startContract(seed),
    placements,
    relics,
    round: 6,
    roundsCleared: 5,
    stage: 2,
    cash: 14,
    hazards: plantHazards(seed, 6, cabinet, placements, bossFor(seed, 6)),
    dropsLeft: dropsForRound(relics, 2),
  };
  const prior = seed % run.dropsLeft;
  for (let i = 0; i < prior; i++) {
    const played = launch(run, auditAim(run));
    run = {
      ...run,
      dropIndex: i + 1,
      dropsLeft: run.dropsLeft - 1,
      boardMemory: played.drop.memory,
    };
  }
  return run;
}

/** Paired three-stage runs. Keep the planned stops independent of a card's meter effects. */
function roundScreen(round, count, first) {
  const rows = cards
    .filter((c) => ['gallery', 'peg'].includes(c.type))
    .map((item) => ({ item, control: 0, clears: 0, saved: 0, lost: 0 }));
  function clears(run) {
    while (run.phase === 'aiming') run = launch(run, auditAim({ ...run, relics: [] })).state;
    return run.phase === 'workshop';
  }
  for (let seed = first; seed < first + count; seed++) {
    const initial = startContract(seed),
      placements = round === 3 ? initial.placements : mixedPegs();
    const hazards = plantHazards(seed, round, cabinet, placements);
    const cache = new Map();
    for (const row of rows) {
      const support =
        round === 3 ? [] : [host, 'solarInversion'].filter((id) => id !== row.item.id);
      const key = support.join(',');
      if (!cache.has(key)) {
        const base = {
          ...initial,
          round,
          stage: 1,
          roundsCleared: round - 1,
          placements,
          hazards,
          relics: support,
          cash: 14,
        };
        const sample = launch(base, auditAim({ ...base, relics: [] }));
        cache.set(key, { base, order: anchors(base, sample.drop), control: clears(base) });
      }
      const { base, order, control } = cache.get(key);
      const trial = configure(row.item, base, order, 'starter')(0);
      const success = clears({ ...trial, dropsLeft: dropsForRound(trial.relics, 1) });
      row.clears += Number(success);
      row.control += Number(control);
      row.saved += Number(success && !control);
      row.lost += Number(control && !success);
    }
  }
  return {
    version: RULES_VERSION,
    round,
    first,
    count,
    rows: rows.map(({ item, ...result }) => ({ id: item.id, ...result })),
  };
}

function screen(mode, count, first) {
  const rows = cards.map((item) => ({ item, stock: [], rank: [] }));
  for (let seed = first; seed < first + count; seed++) {
    const common = mode === 'mixed' ? mixedFixture(seed) : fixture(seed, mode),
      at = auditAim(common),
      cache = new Map();
    for (const { item, stock, rank } of rows) {
      // Replace a card already in the comparison build to avoid duplicate ownership.
      const replace = {
        solarInversion: 'binEcho',
        savantGalton: 'savantDali',
        savantEscher: 'savantMagritte',
        brassResonance: 'rowLedger',
      };
      const swap = item.type === 'gallery' && common.relics.includes(item.id) ? item.id : '';
      if (!cache.has(swap)) {
        const base = swap
          ? {
              ...common,
              relics: common.relics.map((id) => (id === swap ? replace[id] : id)),
              ...(swap === 'savantGalton' && { galtonCenterChips: 0 }),
            }
          : common;
        const result = launch(base, at);
        cache.set(swap, { base, ref: observe(result), order: anchors(base, result.drop) });
      }
      const { base, ref, order } = cache.get(swap);
      const atRank = configure(item, base, order, mode);
      const stockResult = observe(launch(atRank(0), at));
      stock.push({ ...compare(ref, stockResult), baseline: ref.score });
      if (item.rankable) rank.push(compare(stockResult, observe(launch(atRank(PLONK_RANK), at))));
    }
  }
  return {
    version: RULES_VERSION,
    mode,
    first,
    count,
    rows: rows.map(({ item, stock, rank }) => ({
      ...item,
      stock: aggregate(stock),
      rank: rank.length ? aggregate(rank) : null,
    })),
  };
}
function demos() {
  const modes = {
    peg: 'part',
    gallery: 'relic',
    disc: 'disc',
    pegMotif: 'stamp',
    cardMotif: 'stamp',
  };
  const prefix = { peg: 'part', gallery: 'relic', disc: 'disc', pegMotif: 'stamp' };
  return cards.map(({ type, id }) => {
    if (type === 'plan') return { type, id, source: null, receipt: null, subtitle: null };
    const s = buildItemDemo(modes[type], id),
      receipt = dropReceipt(s.drop, (p) => s.placements.get(p));
    const tag = type === 'cardMotif' ? 'cardStamp:' : prefix[type] + ':' + id;
    const line = receipt.lines.find((l) =>
      type === 'cardMotif'
        ? l.source.id.startsWith(tag) && l.source.id.endsWith(':' + id)
        : l.source.id === tag,
    );
    return {
      type,
      id,
      source: line?.source.id ?? null,
      receipt: line
        ? { hits: line.hits, worth: line.worth, cash: line.cash, triggered: line.triggered }
        : null,
      subtitle: s.subtitle,
      events: [...new Set(s.drop.ledger.map((e) => e.kind))],
      tracks: s.drop.tracks.length,
      capacity: galleryCapacity(s.cardStamps),
      frames: s.relics.length,
      stampedGallery: s.cardStamps ? Object.keys(s.cardStamps) : [],
    };
  });
}
function motifHosts(count, first) {
  const rows = [];
  for (const mode of ['starter', 'full']) {
    const cases = Array.from({ length: count }, (_, i) => {
      const run = fixture(first + i, mode);
      return { run, at: auditAim(run) };
    });
    for (const id of Object.keys(RELICS)) {
      const stamps = Object.keys(STAMPS).map((stamp) => ({
        stamp,
        payments: 0,
        allowed: 0,
        scores: [],
        extraCash: 0,
      }));
      let mirrorExample;
      for (const { run, at } of cases) {
        // Give each host its normal slot; keep ledger orientations mutually exclusive.
        const siblings = run.relics.filter((x) => x !== id);
        const relics = id === 'frontispiece' ? [id, ...siblings] : [...siblings, id];
        const base = { ...run, relics },
          ref = launch(base, at),
          a = observe(ref);
        const mirror = ref.drop.ledger.some(
          (e) => e.kind === 'relic' && e.relic === 'lookingGlass' && e.after.mirrorFactor,
        );
        const sample = {};
        for (const entry of stamps) {
          const { stamp } = entry;
          if (!cardStampBlock(relics, {}, id, stamp)) entry.allowed++;
          const result = launch({ ...base, cardStamps: { [id]: stamp } }, at);
          const b = observe(result),
            scored = result.drop.ledger.some(
              (e) => e.kind === 'relic' && e.relic === id && e.cardStamp === stamp,
            );
          entry.payments += Number(scored);
          entry.scores.push(b.score - a.score);
          entry.extraCash += b.cash - a.cash;
          if (stamp === 'fractal' || stamp === 'minimalist')
            sample[stamp] = { payout: result.drop.settlement.payout, scored };
        }
        if (id === 'lookingGlass' && mirror && !mirrorExample)
          mirrorExample = { seed: run.seed, at, plain: ref.drop.settlement.payout, ...sample };
      }
      rows.push({
        mode,
        id,
        count,
        mirrorExample,
        stamps: stamps.map(({ scores, ...rest }) => ({ ...rest, median: quantile(scores, 0.5) })),
      });
    }
  }
  return { version: RULES_VERSION, first, count, rows };
}
function closing(count, first) {
  const gallery = [
    'savantEscher',
    'savantGalton',
    'savantDali',
    'savantMagritte',
    'violetFusion',
    'twinHopper',
  ];
  const sets = [
    ['six cards', gallery],
    ['without Fusion', gallery.filter((id) => id !== 'violetFusion')],
    ['without Galton', gallery.filter((id) => id !== 'savantGalton')],
    ['without any gallery', []],
  ];
  const rows = [];
  for (const [label, relics] of sets) {
    const cases = [];
    for (let seed = first; seed < first + count; seed++) {
      let run = { ...fixture(seed, 'full', false), relics, hardClosing: true, closingColumns: [] };
      let firstRatio = 0,
        firstColumns = 0,
        fusions = 0;
      for (let index = 0; index < 4 && run.phase === 'aiming' && run.round === 10; index++) {
        const played = launch(run, auditAim(run));
        run = played.state;
        if (index === 0) {
          firstRatio = played.applied.delta / played.applied.quota;
          firstColumns = played.drop.closingColumns?.length ?? 0;
        }
        fusions += played.drop.ledger.filter((e) => e.kind === 'relic' && e.fusion).length;
      }
      cases.push({ firstRatio, firstColumns, fusions, success: run.won });
    }
    rows.push({
      label,
      n: count,
      firstQuota: cases.filter((r) => r.firstRatio >= 1).length,
      firstFive: cases.filter((r) => r.firstColumns >= 5).length,
      clears: cases.filter((r) => r.success).length,
      medianFirstRatio: quantile(
        cases.map((r) => r.firstRatio),
        0.5,
      ),
      fusions: cases.reduce((a, r) => a + r.fusions, 0),
    });
  }
  return { version: RULES_VERSION, first, count, rows };
}
function campaign(count, first) {
  const budget = 9;
  function play(initial) {
    let run = initial,
      stages = 0,
      score = 0,
      cash = 0,
      launched = 0;
    while (launched < budget && run.phase === 'aiming') {
      // The same phase and drop index always receive the same intended meter stop.
      const at = auditAim({ ...run, relics: [] }),
        result = launch(run, at);
      launched++;
      score += result.applied.delta;
      cash += result.drop.cashEarned;
      if (['stage', 'cleared', 'won'].includes(result.outcome)) stages++;
      run = result.state;
      if (run.phase === 'workshop') {
        const next = step(run, { type: 'leaveWorkshop' });
        assert.equal(next.state.phase, 'aiming');
        run = next.state;
      }
    }
    return { stages, score, cash, launched, alive: run.phase !== 'lost' };
  }
  const output = cards.map((item) => ({ item, samples: [] }));
  for (let seed = first; seed < first + count; seed++) {
    const initial = fixture(seed, 'starter', false),
      cache = new Map();
    for (const { item, samples } of output) {
      const key = item.type === 'gallery' && item.id === host ? 'alternate' : 'normal';
      if (!cache.has(key)) {
        const base = key === 'alternate' ? { ...initial, relics: ['rowLedger'] } : initial;
        const at = auditAim({ ...base, relics: [] }),
          order = anchors(base, launch(base, at).drop);
        cache.set(key, { base, order, control: play(base) });
      }
      const { base, order, control } = cache.get(key),
        trial = play(configure(item, base, order, 'starter')(0));
      samples.push({
        d: trial.score - control.score,
        c: trial.cash - control.cash,
        stages: trial.stages - control.stages,
        survival: Number(trial.alive) - Number(control.alive),
        t: trial.launched,
        r: control.launched,
      });
    }
  }
  return {
    version: RULES_VERSION,
    first,
    count,
    budget,
    rows: output.map(({ item, samples }) => ({
      type: item.type,
      id: item.id,
      n: count,
      median: quantile(
        samples.map((x) => x.d),
        0.5,
      ),
      higher: samples.filter((x) => x.stages > 0).length,
      lower: samples.filter((x) => x.stages < 0).length,
      saved: samples.filter((x) => x.survival > 0).length,
      lost: samples.filter((x) => x.survival < 0).length,
      cashMean: samples.reduce((a, x) => a + x.c, 0) / count,
      candidateLaunches: samples.reduce((a, x) => a + x.t, 0),
      referenceLaunches: samples.reduce((a, x) => a + x.r, 0),
    })),
  };
}
const [mode = 'starter', n = '64', first = '42001'] = process.argv.slice(2);
if (mode === 'demo') {
  const base = startContract(1);
  const frameRun = {
    ...base,
    round: 4,
    roundsCleared: 3,
    relics: ['steadyHand', 'frontispiece', 'dittoMark', 'heavyCoin'],
  };
  const covered = encounter(frameRun, cabinet).covered;
  const frameReads = launch(frameRun, 400)
    .drop.ledger.filter((e) => e.kind === 'relic')
    .map((e) => [e.relic, e.slot]);
  const shop = launch({ ...base, stage: 3, roundScore: 999999 }, 400).state;
  const purchase = step(
    {
      ...shop,
      cash: 20,
      placements: [{ pegId: 3, part: 'monolith' }],
      relics: ['steadyHand'],
      workshop: { ...shop.workshop, shopOffers: [{ kind: 'stamp', stamp: 'euclidean' }] },
    },
    { type: 'buyShopOffer', index: 0 },
  );
  assert.equal(purchase.state.phase, 'placing');
  const stamped = step(purchase.state, { type: 'stampCard', relic: 'steadyHand' });
  assert.equal(stamped.state.cardStamps.steadyHand, 'euclidean');
  const meter = (id) => meterFor({ ...base, relics: id ? [id] : [] });
  const crit = (m) => m.zones.find((z) => z.kind === 'crit');
  const width = (m) => crit(m).to - crit(m).from;
  console.log(
    JSON.stringify({
      version: RULES_VERSION,
      rows: demos(),
      utility: {
        sweep: [meter(null).sweepMs, meter('steadyHand').sweepMs],
        crit: [width(meter(null)), width(meter('gildedNotch'))],
        stages: [1, 2, 3].map((s) => [dropsForRound([], s), dropsForRound(['extraToken'], s)]),
        frames: [galleryCapacity(), galleryCapacity({ [host]: 'nonEuclidean' })],
        curator: { covered, frameReads },
        galleryStampMonolith: [
          purchase.state.boardMemory?.pegs[3] ?? 0,
          stamped.state.boardMemory?.pegs[3] ?? 0,
        ],
      },
    }),
  );
} else if (['round3', 'round6'].includes(mode)) {
  assert.ok(Number.isInteger(+n) && +n > 0 && Number.isInteger(+first));
  console.log(JSON.stringify(roundScreen(Number(mode.at(-1)), +n, +first)));
} else if (['hosts', 'closing', 'campaign'].includes(mode)) {
  assert.ok(Number.isInteger(+n) && +n > 0 && Number.isInteger(+first));
  const experiment = { hosts: motifHosts, closing, campaign }[mode];
  console.log(JSON.stringify(experiment(+n, +first)));
} else {
  assert.ok(
    ['starter', 'mixed', 'full'].includes(mode) &&
      Number.isInteger(+n) &&
      +n > 0 &&
      Number.isInteger(+first),
  );
  console.log(JSON.stringify(screen(mode, +n, +first)));
}
