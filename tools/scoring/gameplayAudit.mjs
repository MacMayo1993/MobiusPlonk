/** Headless audit of committed drops. Run with Node 22.18+ from a checkout with npm dependencies. */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  buildPegs,
  canDraw,
  decodeRun,
  DISCS,
  EMPTY_BOARD,
  encodeRun,
  encounter,
  galleryCapacity,
  dropsForRound,
  meterFor,
  PARTS,
  PHYSICS,
  PLAN_IDS,
  RELICS,
  ROUND_RULES,
  roundInfo,
  socketsFor,
  STAMPS,
  startContract,
  step,
  STARTER_CABINET as cabinet,
  TALLY_CAP,
} from '../../src/core/index.ts';
import { hudCounters } from '../../src/app/models.ts';
import { dropReceipt } from '../../src/app/receipt.ts';
import { resumeContributions, roundContributions } from '../../src/app/roundContributions.ts';
import { createPlayback } from '../../src/render/playback.ts';
import { auditAim, auditRun } from './fixtures.ts';

const firstSeed = 30001;
const count = Number(process.argv[3] ?? 96);
assert(Number.isSafeInteger(count) && count > 0);
const pegs = buildPegs(cabinet);
const mix = ['mint', 'echoChamber', 'sugarPeg', 'jackpotPeg', 'furnace'];
const full = pegs.map(({ id }) => ({ pegId: id, part: mix[id % mix.length], rank: 3 }));
const stamps = full
  .filter((_, i) => i % 3 === 0)
  .map(({ pegId }, i) => ({
    pegId,
    stamp: i % 2 ? 'abstract' : 'renaissance',
  }));
const six = [
  'savantEscher',
  'savantGalton',
  'savantDali',
  'savantMagritte',
  'violetFusion',
  'twinHopper',
];
const roundN = (value, precision = 2) => Number(value.toFixed(precision));
function quantile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(fraction * sorted.length) - 1)];
}
function filled(seed, relics = six) {
  return {
    ...startContract(seed, cabinet, full),
    stamps,
    relics,
    round: 10,
    roundsCleared: 9,
    stage: 3,
    dropsLeft: 4,
  };
}
function aimIn(run, kind) {
  const zone = meterFor(run).zones.find((z) => z.kind === kind);
  assert(zone);
  return Math.floor((zone.from + zone.to) / 2);
}
function launch(run, at = auditAim(run)) {
  const result = step(run, { type: 'launch', at });
  assert(result.drop && result.applied, result.rejected);
  return result;
}
function drawings(seed) {
  const list = [];
  for (const [i, from] of [3, 35].entries()) {
    const kind = PLAN_IDS[(seed + i * 3) % PLAN_IDS.length];
    const to = pegs.find(
      (p) => p.row === pegs[from].row + 1 && canDraw(cabinet, list, kind, from, p.id),
    );
    assert(to);
    list.push({ kind, from, to: to.id, left: 3 });
  }
  return list;
}
// BigInt half-up multiplication independently of the game's Number fast path.
const milli = (value, factor) => Number((BigInt(value) * BigInt(factor) + 500n) / 1000n);
const project = (chips, mult, mirror, tax) => milli(milli(milli(chips, mult), mirror), tax);
function checkScore(run, result) {
  const { drop, applied } = result;
  let chips = 0,
    mult = 1000,
    mirror = 1000,
    cash = 0,
    crossed = false,
    scored = 0;
  const rule = roundInfo(run.round, run.seed).rule;
  const negative = ['red', 'void'].includes(result.aim.zone);
  const sign = negative ? -1 : 1;
  const tax = () =>
    rule === 'parityAudit' && !crossed ? ROUND_RULES.parityAudit.uncrossedPayoutMilli : 1000;
  for (const event of drop.ledger) {
    if (event.kind === 'cross') crossed = true;
    if (!('ops' in event)) continue;
    if (event.kind === 'relic' && event.relic === 'lookingGlass' && !event.cardStamp)
      mirror = run.relicRanks?.lookingGlass === 3 ? 2000 : 1500;
    for (const op of event.ops) {
      if (op.kind === 'addChips') chips = Math.max(0, Math.min(TALLY_CAP.chips, chips + op.chips));
      else if (op.kind === 'addMult')
        mult = Math.max(0, Math.min(TALLY_CAP.multMilli, mult + op.milli));
      else mult = Math.min(TALLY_CAP.multMilli, milli(mult, op.factorMilli));
    }
    cash += event.cash;
    assert.equal(event.after.chips, chips);
    assert.equal(event.after.multMilli, mult);
    assert.equal(event.after.mirrorFactor ?? 1000, mirror);
    const expected = Math.max(0, run.roundScore + sign * project(chips, mult, mirror, tax()));
    assert.equal(hudCounters(run, event.after, negative, tax()).roundScore, expected);
    scored++;
  }
  const raw = project(chips, mult, mirror, 1000);
  const payout = milli(raw, tax());
  const bank = Math.max(0, run.roundScore + sign * payout);
  assert.deepEqual(drop.settlement, { raw, taxMilli: tax(), payout });
  assert.equal(applied.requested, sign * payout);
  assert.equal(applied.after, bank);
  assert.equal(applied.delta, bank - run.roundScore);
  assert.equal(drop.cashEarned, cash);
  assert.equal(applied.cashAfterDrop, run.cash + cash);
  assert.equal(
    result.state.stats.totalScore,
    Math.max(0, run.stats.totalScore + bank - run.roundScore),
  );
  assert.equal(result.state.cash, applied.cashAfterDrop + (result.state.workshop?.pay ?? 0));
  if (result.outcome === 'continue' || result.outcome === 'lost')
    assert.equal(result.state.roundScore, bank);
  const parts = new Map(run.placements.map((p) => [p.pegId, p.part]));
  const t = performance.now();
  const rows = roundContributions(
    resumeContributions(null, run),
    run,
    drop,
    parts,
    negative,
    applied,
  );
  const contributionMs = performance.now() - t;
  assert.equal(
    rows.rows.reduce((s, r) => s + r.points, 0),
    bank,
  );
  assert.equal(
    rows.rows.reduce((s, r) => s + r.cash, 0),
    cash,
  );
  const start = performance.now();
  const receipt = dropReceipt(drop, (id) => parts.get(id), applied);
  const receiptMs = performance.now() - start;
  assert.equal(receipt.payout, payout);
  assert.equal(
    receipt.lines.reduce((s, r) => s + r.cash, 0),
    cash,
  );
  return { scored, contributionMs, receiptMs, receipt };
}
function cueCapacity(drop, ticksPerFrame) {
  const frames = new Set();
  let cues = 0;
  for (const e of drop.ledger) {
    if (!('ops' in e) || (!e.ops.length && !e.cash)) continue;
    frames.add(Math.floor(e.tick / ticksPerFrame));
    cues++;
  }
  return { cues, frames: frames.size };
}
function fixtures(label, seed) {
  if (label === 'fresh' || label === 'midgame') return auditRun(seed, label);
  if (label === 'mint') return { ...auditRun(seed, 'mint'), stage: 3, dropsLeft: 4 };
  if (label === 'fullBare') return filled(seed, []);
  if (label === 'fullPair') return filled(seed, ['savantGalton', 'savantEscher']);
  if (label === 'fullSix') return filled(seed);
  // A legal construction pair on a visitor round. Vary the last-drop hook, special disc
  // and the gallery. Alternate paid and bank-reversing launches to exercise both signs.
  return {
    ...filled(
      seed,
      seed % 2
        ? six
        : [
            'savantEuclid',
            'savantMiro',
            'savantChirico',
            'lookingGlass',
            'frontispiece',
            'dittoMark',
          ],
    ),
    round: 8,
    roundsCleared: 7,
    dropIndex: seed % 4,
    dropsLeft: 4 - (seed % 4),
    drawings: drawings(seed),
    roundScore: 10000,
    boardMemory: { ...EMPTY_BOARD, lastSlab: seed % 12 },
    loadedDisc: Object.keys(DISCS)[seed % 8],
  };
}
function timings() {
  const rows = [];
  for (const label of ['fresh', 'midgame', 'mint', 'fullBare', 'fullPair', 'fullSix', 'visitor']) {
    for (let warm = 0; warm < 8; warm++) launch(fixtures(label, 2000 + warm));
    const v = [];
    let cues = 0,
      frames1 = 0,
      frames4 = 0;
    for (let seed = firstSeed; seed < firstSeed + count; seed++) {
      const run = fixtures(label, seed);
      const at = label === 'visitor' ? aimIn(run, seed % 3 === 0 ? 'void' : 'crit') : auditAim(run);
      const t = performance.now(),
        result = launch(run, at),
        stepMs = performance.now() - t;
      const { drop, applied } = result;
      const { scored, contributionMs, receiptMs } = checkScore(run, result);
      const c = cueCapacity(drop, 2);
      cues += c.cues;
      frames1 += c.frames;
      frames4 += cueCapacity(drop, 8).frames;
      const bytes = drop.tracks.reduce(
        (n, t) => n + t.xs.byteLength + t.ys.byteLength + t.faces.byteLength,
        0,
      );
      v.push({
        seed,
        stepMs,
        contributionMs,
        receiptMs,
        scored,
        bytes,
        events: drop.ledger.length,
        seconds: drop.ticks / PHYSICS.tickHz,
        ratio: drop.settlement.payout / applied.quota,
        scoreCap:
          drop.finalTally.chips === TALLY_CAP.chips ||
          drop.finalTally.multMilli === TALLY_CAP.multMilli,
        safety: drop.ledger.some((e) => e.kind === 'cap'),
        covered: encounter(run, cabinet).covered.length,
        verdict: drop.ledger.some((e) => e.kind === 'verdict'),
        fusion: drop.ledger.some((e) => e.fusion),
        mirror: !!drop.finalTally.mirrorFactor,
        taxed: drop.settlement.taxMilli !== 1000,
        neg: applied.requested < 0,
        exceeded: applied.after >= applied.quota,
      });
    }
    const stats = {};
    for (const key of [
      'stepMs',
      'contributionMs',
      'receiptMs',
      'events',
      'seconds',
      'bytes',
      'ratio',
    ]) {
      const data = v.map((r) => r[key]);
      stats[key] = [0.5, 0.95, 1].map((p) => roundN(quantile(data, p)));
    }
    const counts = {};
    for (const key of [
      'safety',
      'scoreCap',
      'verdict',
      'fusion',
      'mirror',
      'taxed',
      'neg',
      'exceeded',
    ])
      counts[key] = v.filter((r) => r[key]).length;
    rows.push({
      label,
      n: count,
      ...stats,
      counts,
      scored: v.reduce((n, r) => n + r.scored, 0),
      cues,
      frames1,
      frames4,
    });
  }
  return rows;
}

function closing() {
  const result = [];
  for (const hardClosing of [false, true]) {
    let wins = 0,
      above = 0,
      atQuotaAndShort = 0;
    const drops = [],
      columns = [];
    for (let seed = firstSeed; seed < firstSeed + count; seed++) {
      let run = { ...filled(seed), hardClosing };
      for (let i = 1; i <= 4; i++) {
        const r = launch(run);
        if (i === 1) {
          if (r.applied.after >= r.applied.quota) above++;
          const lit = new Set(r.drop.ledger.filter((e) => e.kind === 'bin').map((e) => e.bin)).size;
          columns.push(lit);
          if (r.applied.after >= r.applied.quota && lit < 5) atQuotaAndShort++;
        }
        if (r.outcome !== 'continue') {
          wins += Number(r.outcome === 'won');
          drops.push(i);
          break;
        }
        run = r.state;
      }
    }
    result.push({
      hardClosing,
      wins,
      above,
      atQuotaAndShort,
      medianDrops: quantile(drops, 0.5),
      medianFirstColumns: quantile(columns, 0.5),
    });
  }
  return result;
}

function catalog() {
  const summary = new Map();
  function record(kind, id, r, control) {
    const key = kind + '/' + id,
      a = summary.get(key) ?? { delta: [], cash: [], route: 0 };
    a.delta.push(r.drop.settlement.payout - control.drop.settlement.payout);
    a.cash.push(r.drop.cashEarned - control.drop.cashEarned);
    a.route += Number(
      JSON.stringify(r.drop.ledger.filter((e) => e.kind === 'bin').map((e) => [e.bin, e.row])) !==
        JSON.stringify(
          control.drop.ledger.filter((e) => e.kind === 'bin').map((e) => [e.bin, e.row]),
        ),
    );
    summary.set(key, a);
  }
  for (let seed = firstSeed; seed < firstSeed + count; seed++) {
    const first = {
      ...auditRun(seed, 'fresh'),
      round: 6,
      roundsCleared: 5,
      stage: 2,
      cash: 14,
      relics: ['brassResonance'],
    };
    let run = first;
    for (let i = 0; i < seed % 3; i++) {
      const prior = launch(run);
      run = { ...run, boardMemory: prior.drop.memory, dropIndex: i + 1, dropsLeft: 2 - i };
    }
    const at = auditAim(run),
      control = launch(run, at);
    const touched = control.drop.ledger
      .filter((e) => e.kind === 'contact' && !e.part)
      .map((e) => e.pegId);
    const occupied = new Set(run.placements.map((p) => p.pegId));
    for (const id of Object.keys(PARTS)) {
      const slot = [...touched, ...pegs.map((p) => p.id)]
        .map((i) => socketsFor(cabinet, id, i))
        .find((ids) => ids && ids.every((i) => !occupied.has(i)));
      const placements = [...run.placements, ...slot.map((pegId) => ({ pegId, part: id }))];
      record('peg', id, launch({ ...run, placements }, at), control);
    }
    for (const id of Object.keys(RELICS)) {
      const base = id === 'brassResonance' ? { ...run, relics: [] } : run;
      const r = id === 'frontispiece' ? [id, ...base.relics] : [...base.relics, id];
      record(
        'gallery',
        id,
        launch({ ...base, relics: r }, at),
        base === run ? control : launch(base, at),
      );
    }
    for (const id of Object.keys(DISCS))
      record('disc', id, launch({ ...run, loadedDisc: id }, at), control);
    for (const id of Object.keys(STAMPS)) {
      const cardStamps = { brassResonance: id };
      record('cardMotif', id, launch({ ...run, cardStamps }, at), control);
      if (id !== 'nonEuclidean')
        record(
          'pegMotif',
          id,
          launch({ ...run, stamps: [{ pegId: touched[0] ?? 21, stamp: id }] }, at),
          control,
        );
    }
  }
  return [...summary].map(([id, a]) => ({
    id,
    scoreChanged: a.delta.filter(Boolean).length,
    medianDelta: quantile(a.delta, 0.5),
    cashChanged: a.cash.filter(Boolean).length,
    medianCash: quantile(a.cash, 0.5),
    routeChanged: a.route,
  }));
}
function sourceParity(drop) {
  for (const speed of [1, 2, 4, 'skip']) {
    const seen = [];
    const playback = createPlayback({ sync() {} }, cabinet);
    let done;
    playback.start(drop, {
      onEvent: (e) => seen.push(e),
      onFinish: (r) => {
        done = r;
      },
      waitForLanding: true,
    });
    if (speed === 'skip') playback.skip();
    else {
      playback.setSpeed(speed);
      for (let i = 0; i < 10000 && playback.isPlaying(); i++) playback.update(1 / 60);
    }
    assert.deepEqual(seen, drop.ledger);
    assert.equal(done, drop);
  }
}
function sensitivity() {
  const variants = {
    bare: [],
    galton: ['savantGalton'],
    escher: ['savantEscher'],
    dali: ['savantDali'],
    pair: ['savantGalton', 'savantEscher'],
    trio: ['savantGalton', 'savantEscher', 'savantDali'],
    six,
    prism: ['prismCascade'],
    sixWithoutSugar: six,
    sixMixed: six,
  };
  const mixed = [
    'mint',
    'chainBell',
    'inverterGate',
    'twoFacedPeg',
    'parityAmplifier',
    'ballast',
    'tallyPeg',
    'abacusPeg',
    'turnstile',
    'relay',
    'escrowPeg',
    'furnace',
  ];
  return Object.entries(variants).map(([label, relics]) => {
    const ratios = [],
      bins = [];
    for (let seed = firstSeed; seed < firstSeed + count; seed++) {
      let run = filled(seed, relics);
      if (label === 'sixWithoutSugar')
        run = {
          ...run,
          placements: run.placements.map((p) =>
            p.part === 'sugarPeg' ? { ...p, part: 'twoFacedPeg' } : p,
          ),
        };
      if (label === 'sixMixed')
        run = {
          ...run,
          placements: run.placements.map((p) => ({ ...p, part: mixed[p.pegId % mixed.length] })),
        };
      const r = launch(run);
      ratios.push(r.drop.settlement.payout / r.applied.quota);
      bins.push(r.drop.ledger.filter((e) => e.kind === 'bin').length);
    }
    return {
      label,
      clears: ratios.filter((r) => r >= 1).length,
      median: roundN(quantile(ratios, 0.5)),
      p95: roundN(quantile(ratios, 0.95)),
      medianLandings: quantile(bins, 0.5),
    };
  });
}
function browserSaves() {
  const seed = firstSeed;
  const shop = launch({
    ...auditRun(seed, 'fresh'),
    round: 2,
    roundsCleared: 1,
    stage: 3,
    dropsLeft: 4,
    roundScore: 5000,
  });
  assert.equal(shop.state.phase, 'workshop');
  return {
    fresh: encodeRun({ ...auditRun(seed, 'fresh'), dropIndex: 1 }),
    full: encodeRun({ ...filled(seed), dropIndex: 1 }),
    shop: encodeRun(shop.state),
  };
}

// Compare a card with the same drop run without it. The receipt only credits recorded ops.
function indirectSources() {
  const base = auditRun(firstSeed, 'fresh');
  const at = auditAim(base);
  const valueWithout = launch(base, at).drop.settlement.payout;
  return ['savantEscher', 'prismCascade', 'polarityPolish'].map((id) => {
    const run = { ...base, relics: [id] };
    const result = launch(run, at);
    const receipt = checkScore(run, result).receipt;
    return {
      id,
      at,
      valueWithout,
      valueWith: result.drop.settlement.payout,
      named: receipt.lines.some((line) => line.source.id === 'relic:' + id),
    };
  });
}

function cases() {
  const run = {
    ...auditRun(1, 'fresh'),
    round: 4,
    roundsCleared: 3,
    relics: ['steadyHand', 'frontispiece', 'dittoMark', 'heavyCoin'],
  };
  const result = launch(run, 400);
  assert.deepEqual(result.drop, launch(decodeRun(encodeRun(run)), 400).drop);
  const curator = {
    covered: encounter(run, cabinet).covered,
    payout: result.drop.settlement.payout,
    edges: result.drop.ledger.filter((e) => e.relic === 'frontispiece').length,
  };
  const base = { ...auditRun(30001, 'fresh'), relics: ['lookingGlass'] };
  const at = 400,
    baseline = launch(base, at);
  const bin = baseline.drop.ledger.find((e) => e.kind === 'bin');
  const previous =
    2 * cabinet.bins.length - 1 - bin.bin - (bin.row === 'top' ? cabinet.bins.length : 0);
  const withMirror = { ...base, boardMemory: { ...EMPTY_BOARD, lastSlab: previous } };
  const r = launch(withMirror, at);
  const { receipt } = checkScore(withMirror, r);
  for (const sample of [
    result,
    r,
    launch(filled(firstSeed)),
    launch(fixtures('visitor', firstSeed), aimIn(fixtures('visitor', firstSeed), 'void')),
  ])
    sourceParity(sample.drop);
  const all = Array.from(
    { length: count },
    (_, i) => encounter(fixtures('visitor', firstSeed + i), cabinet).visitor,
  );
  const focus = fixtures('fresh', firstSeed);
  const simpleMeter = meterFor(focus);
  return {
    curator,
    playbackCases: 4,
    indirect: indirectSources(),
    visitors: [...new Set(all)].sort(),
    utility: {
      sweepMs: [simpleMeter.sweepMs, meterFor({ ...focus, relics: ['steadyHand'] }).sweepMs],
      closingDrops: [dropsForRound([], 3), dropsForRound(['extraToken'], 3)],
    },
    mirror: {
      seed: base.seed,
      at,
      previous,
      baseline: baseline.drop.settlement.payout,
      payout: r.drop.settlement.payout,
      factor: r.drop.finalTally.mirrorFactor,
      lines: receipt.lines.map((l) => [l.source.id, l.worth]),
    },
    galleryCapacity: [galleryCapacity({}), galleryCapacity({ brassResonance: 'nonEuclidean' })],
  };
}
function catalogCsv() {
  const names = { peg: PARTS, gallery: RELICS, disc: DISCS, cardMotif: STAMPS, pegMotif: STAMPS };
  const rows = [
    [
      'kind',
      'id',
      'name',
      'paired_seeds',
      'payout_changed',
      'median_payout_difference',
      'cash_changed',
      'median_cash_difference',
      'landing_sequence_changed',
    ],
  ];
  for (const item of catalog()) {
    const [kind, id] = item.id.split('/');
    rows.push([
      kind,
      id,
      names[kind][id].name,
      count,
      item.scoreChanged,
      item.medianDelta,
      item.cashChanged,
      item.medianCash,
      item.routeChanged,
    ]);
  }
  return rows
    .map((row) =>
      row
        .map((field) => {
          const value = String(field);
          return /[,"\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
        })
        .join(','),
    )
    .join('\n');
}

const modes = {
  drops: timings,
  catalog,
  catalogCsv,
  closing,
  cases,
  sensitivity,
  saves: browserSaves,
};
const mode = process.argv[2] ?? 'drops';
assert(Object.hasOwn(modes, mode), 'Unknown audit mode');
const output = modes[mode]();
console.log(typeof output === 'string' ? output : JSON.stringify(output, null, 2));
