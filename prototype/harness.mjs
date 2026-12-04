// Replays prototype/mobius-drop.html headlessly and reproduces the opening-drop table in
// design document section 2: 1,000 seeds per chute, fresh starter board, 60 updates/s at 1×.
//
//   node prototype/harness.mjs [--span7 455] [--seeds 1000]
//
// --span7 changes the distance between the outer pegs of the 7-peg rows (prototype: 455).
// The harness runs the prototype's own code; it is a baseline, not part of the game.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const span7 = arg('span7', 455);
const seeds = arg('seeds', 1000);

const html = readFileSync(fileURLToPath(new URL('./mobius-drop.html', import.meta.url)), 'utf8');
let src = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
src = src
  .replace('count === 6 ? 390 : 455', `count === 6 ? 390 : ${span7}`)
  .replace(
    "window.addEventListener('DOMContentLoaded'",
    "window.__api = { game, launchDrop, updatePhysics, initNewRun }; window.addEventListener('DOMContentLoaded'",
  );

// The design document's generator: state = seed × 2654435761, then a 32-bit LCG.
let state = 0;
const random = () => {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0;
  return state / 4294967296;
};
const element = () => ({
  classList: { add() {}, remove() {}, toggle() {} },
  style: {},
  textContent: '',
  innerHTML: '',
  disabled: false,
  querySelectorAll: () => [],
  addEventListener() {},
  offsetWidth: 0,
});
const SeededMath = Object.create(Math);
SeededMath.random = random;
const context = {
  window: { addEventListener() {} },
  document: { getElementById: element },
  setTimeout() {},
  Math: SeededMath,
};
vm.createContext(context);
vm.runInContext(src, context);
const api = context.window.__api;

const gap = (600 - span7) / 2 - 46 - 11.5;
console.log(`7-peg row span ${span7}: ${gap.toFixed(1)} units between outer pegs and rails (disc is 27)`);
console.log('chute  >=1 flip  >=2 flips  median payout');
for (let chute = 0; chute < 6; chute++) {
  let one = 0;
  let two = 0;
  const payouts = [];
  for (let seed = 1; seed <= seeds; seed++) {
    api.initNewRun();
    api.game.aimChute = chute;
    state = Math.imul(seed, 2654435761) >>> 0;
    api.launchDrop();
    for (let t = 0; api.game.dropActive && t < 3600; t++) api.updatePhysics(1 / 60);
    if (api.game.dropFlips >= 1) one++;
    if (api.game.dropFlips >= 2) two++;
    payouts.push(api.game.roundScore);
  }
  payouts.sort((a, b) => a - b);
  const mid = payouts.length / 2;
  const median = payouts.length % 2 ? payouts[Math.floor(mid)] : (payouts[mid - 1] + payouts[mid]) / 2;
  const pct = (n) => `${((100 * n) / seeds).toFixed(1)}%`.padStart(8);
  console.log(`${String(chute + 1).padStart(5)}  ${pct(one)}  ${pct(two)}  ${String(median).padStart(13)}`);
}
