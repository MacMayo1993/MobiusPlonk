import { RULES_VERSION } from '../core/content/rules.ts';
import { calibrate, collectAway, type Calibration, type MintState } from '../meta/mint.ts';

// Retain only the current board, with independent samples for single and double launches.
let board = '';
const samples = new Map<number, Calibration>();
self.onmessage = ({ data }: MessageEvent<{ state: MintState; now: number }>) => {
  const { state, now } = data;
  const key = JSON.stringify([
    RULES_VERSION,
    state.seed,
    state.cabinetId,
    state.chute,
    state.placements,
    state.pegCarry,
  ]);
  if (board !== key) {
    samples.clear();
    board = key;
  }
  const result = collectAway(state, now, (snapshot, discs = 1) => {
    let sample = samples.get(discs);
    if (!sample) {
      sample = calibrate(snapshot, discs);
      samples.set(discs, sample);
    }
    return sample;
  });
  self.postMessage(result.away);
};
