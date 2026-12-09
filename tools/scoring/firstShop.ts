// node tools/scoring/firstShop.ts
import {
  buildPegs,
  PARTS,
  STARTER_CABINET as cabinet,
  startContract,
  step,
  type PartId,
  type RunState,
} from '../../src/core/index.ts';
import {
  inventions,
  startWithInvention,
  inventionSockets,
  type InventionPick,
} from '../../src/meta/inventions.ts';
import { mintStep, startMint, SEAL_SHOP, type MintState } from '../../src/meta/mint.ts';
import { auditAim } from './fixtures.ts';

const pegs = buildPegs(cabinet);
// Spend the entire wallet through the real shop. Prefer cash parts, then the first offered card.
// Install high on the board without replacing anything; skip a pack only if nothing fits.
function spendWallet(): MintState {
  let mint: MintState = { ...startMint(42), seals: 500 };
  const priorities: PartId[] = ['mint', 'echoChamber', 'jackpotPeg', 'sugarPeg'];
  while (mint.seals >= SEAL_SHOP.packPrice) {
    mint = mintStep(mint, { type: 'openPack' }).state;
    const cards = mint.pendingPack!;
    const options = [...new Set([...priorities.filter((p) => cards.includes(p)), ...cards])];
    let placed = false;
    for (const part of options) {
      const target = pegs.find((p) => inventionSockets(cabinet, part, p.id, mint.placements));
      if (!target) continue;
      const choice = mintStep(mint, {
        type: 'installPackPart',
        index: cards.indexOf(part),
        pegId: target.id,
      });
      if (choice.rejected) throw Error(choice.rejected);
      mint = choice.state;
      placed = true;
      break;
    }
    if (!placed) mint = mintStep(mint, { type: 'skipPack' }).state;
  }
  return mint;
}

function wallet(run: RunState): number | null {
  while (run.phase === 'aiming') {
    const next = step(run, { type: 'launch', at: auditAim(run) });
    if (next.rejected || !next.drop) throw Error(next.rejected ?? 'No drop');
    run = next.state;
  }
  return run.phase === 'workshop' ? run.cash : null;
}

const mint = spendWallet(),
  starter = startContract(0).placements;
console.log('Mint', {
  packs: mint.packsOpened,
  seals: mint.seals,
  sockets: mint.placements.length,
});
const candidates = inventions(mint).filter(
  (p, i, all) => all.findIndex((o) => o.part === p.part) === i,
);
// Choose the part and opening position using separate training seeds. Test top left, centre
// and right sockets, including the first compatible edge for linked parts.
let chosen: InventionPick | undefined,
  best = -1;
for (const p of candidates) {
  for (const target of [0, 3, 6]) {
    if (!inventionSockets(cabinet, p.part, target, starter)) continue;
    const pick = { source: p.pegId, part: p.part, target };
    let sum = 0;
    for (let seed = 40001; seed < 40017; seed++)
      sum += wallet(startWithInvention(seed, mint, pick)) ?? 0;
    if (sum > best) {
      best = sum;
      chosen = pick;
    }
  }
}
if (!chosen) throw Error('No eligible invention');
console.log('Cash-trained pick', chosen, PARTS[chosen.part].name);
const scenarios: Record<string, (seed: number) => RunState> = {
  starter: (seed) => startWithInvention(seed, mint),
  one: (seed) => startWithInvention(seed, mint, chosen),
  maxRankPick: (seed) =>
    startWithInvention(
      seed,
      {
        ...mint,
        placements: mint.placements.map((p) =>
          p.pegId === chosen!.source ? { ...p, rank: 3 } : p,
        ),
      },
      chosen,
    ),
  formerFullBoard: (seed) => startContract(seed, cabinet, mint.placements),
};
for (const [scenario, start] of Object.entries(scenarios)) {
  const cash: number[] = [];
  for (let seed = 50001; seed <= 50256; seed++) {
    const amount = wallet(start(seed));
    if (amount !== null) cash.push(amount);
  }
  cash.sort((a, b) => a - b);
  const quantile = (p: number) => cash[Math.ceil(p * cash.length) - 1] ?? null;
  console.log({
    scenario,
    arrivals: cash.length,
    seeds: 256,
    median: quantile(0.5),
    p90: quantile(0.9),
    p95: quantile(0.95),
    max: cash.at(-1),
    mean: cash.length ? cash.reduce((a, b) => a + b, 0) / cash.length : null,
  });
}
