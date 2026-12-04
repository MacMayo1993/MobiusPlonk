import {
  buildPegs,
  deriveSeed,
  ECONOMY,
  ROUNDS,
  simulateDrop,
  START_TALLY,
  STARTER_CABINET,
  type LedgerEvent,
  type PartId,
  type Tally,
} from '../core/index.ts';
import { createCabinetView } from '../render/cabinetView.ts';
import { cabinetFrame } from '../render/coords.ts';
import { createDirector } from '../render/director.ts';
import { createDiscFactory, createDiscsView } from '../render/discsView.ts';
import { createMotes } from '../render/fx/motes.ts';
import { createParticles } from '../render/fx/particles.ts';
import { createPopups } from '../render/fx/popups.ts';
import { createMobiusBand } from '../render/mobiusBand.ts';
import { createPlayback } from '../render/playback.ts';
import { createStage } from '../render/stage.ts';
import { mountHud, type DropAction } from '../ui/hud.ts';
import { mountScreenFlash } from '../ui/screenFlash.ts';
import '../ui/styles.css';
import { createStore } from './store.ts';

/**
 * Interim run loop: five rounds of drops on the starting board, no workshop yet.
 * core/run (docs/architecture.md §4.7) replaces the round bookkeeping here.
 */

interface RunView {
  readonly seed: number;
  readonly chute: number;
  readonly round: number;
  readonly roundScore: number;
  readonly dropsLeft: number;
  readonly dropIndex: number;
  readonly cash: number;
  readonly roundsCleared: number;
  readonly tally: Tally;
  readonly dropAction: DropAction;
  readonly status: string;
}

function contractSeed(): number {
  const fromUrl = Number(new URLSearchParams(window.location.search).get('seed'));
  if (Number.isInteger(fromUrl) && fromUrl > 0) return fromUrl >>> 0;
  return crypto.getRandomValues(new Uint32Array(1))[0]!;
}

function freshRun(seed: number, chute: number): RunView {
  return {
    seed,
    chute,
    round: 1,
    roundScore: 0,
    dropsLeft: ECONOMY.dropsPerRound,
    dropIndex: 0,
    cash: ECONOMY.startingCash,
    roundsCleared: 0,
    tally: START_TALLY,
    dropAction: 'drop',
    status: `Contract ${seed}. Pick a chute and drop. Flipped discs fall upward.`,
  };
}

function main(): void {
  const cabinet = STARTER_CABINET;
  const pegs = buildPegs(cabinet);
  const placements = new Map<number, PartId>();
  for (const { row, col, part } of cabinet.starterParts) {
    const peg = pegs.find((p) => p.row === row && p.col === col);
    if (peg) placements.set(peg.id, part);
  }

  const store = createStore<RunView>(freshRun(contractSeed(), 2));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const frame = cabinetFrame(cabinet);
  const makeDisc = createDiscFactory(cabinet, frame);
  const view = createCabinetView(cabinet, frame, { reducedMotion, makeDisc });
  view.setPlacements(placements);
  const band = createMobiusBand(cabinet, frame, makeDisc);
  const discs = createDiscsView(frame, makeDisc, frame.len(cabinet.discRadius), reducedMotion);
  const particles = createParticles();
  const popups = createPopups();
  const motes = createMotes(reducedMotion);
  const playback = createPlayback(discs);
  const stage = createStage(document.getElementById('stage')!, {
    fitTarget: document.getElementById('board')!,
    // The board plus its lacquer caps and rail housings.
    fitWidth: frame.worldWidth,
    fitHeight: frame.worldHeight + 0.4,
    reducedMotion,
  });
  stage.scene.add(motes.root, band.root, view.root, discs.root, particles.root, popups.root);
  const screen = mountScreenFlash(document.body, reducedMotion);
  const director = createDirector({
    cabinet,
    frame,
    view,
    discs,
    band,
    particles,
    popups,
    rig: stage.rig,
    flash: (colour, from, strength) => screen.flash(colour, from, strength),
    reducedMotion,
  });
  stage.onFrame((dt) => {
    const scale = director.timeScale();
    playback.update(dt * scale);
    band.update(dt);
    director.update(dt);
    discs.update(dt);
    view.update(dt);
    // Sparks slow down with the board, but never freeze.
    particles.update(dt * Math.max(0.25, scale));
    motes.update(dt);
  });

  // While skipping, events still update the tally but draw nothing.
  let skipping = false;
  const onEvent = (event: LedgerEvent): void => {
    if ('after' in event) store.set({ tally: event.after });
    if (!skipping) director.onEvent(event);
  };

  const launch = (): void => {
    const run = store.get();
    const round = ROUNDS[run.round - 1]!;
    const result = simulateDrop({
      cabinet,
      placements,
      roundRule: round.rule,
      chute: run.chute,
      seed: deriveSeed(run.seed, 'drop', run.round, run.dropIndex),
      wallet: run.cash,
      roundsCleared: run.roundsCleared,
    });
    // The outcome is decided now; playback only shows it.
    store.set({ dropAction: 'skip', tally: START_TALLY, status: '' });
    view.setIdleDiscVisible(false);
    director.startDrop();
    playback.start(result, {
      onEvent,
      onFinish: (done) => {
        view.setIdleDiscVisible(true);
        const payout = done.settlement.payout;
        const taxed =
          done.settlement.taxMilli !== 1000 ? ' (halved by the audit: no disc crossed)' : '';
        const next = {
          ...store.get(),
          roundScore: run.roundScore + payout,
          cash: run.cash + done.cashEarned,
          dropsLeft: run.dropsLeft - 1,
          dropIndex: run.dropIndex + 1,
          tally: done.finalTally,
        };
        if (next.roundScore >= round.quota) {
          const pay = ECONOMY.clearCash + next.dropsLeft * ECONOMY.cashPerUnusedDrop;
          if (run.round === ROUNDS.length) {
            store.set({
              ...next,
              dropAction: 'newRun',
              status: `Contract complete! Final drop ${payout}${taxed}.`,
            });
            return;
          }
          const following = ROUNDS[run.round]!;
          store.set({
            ...next,
            round: run.round + 1,
            roundScore: 0,
            dropsLeft: ECONOMY.dropsPerRound,
            dropIndex: 0,
            cash: next.cash + pay,
            roundsCleared: run.roundsCleared + 1,
            dropAction: 'drop',
            status: `Round ${run.round} cleared (+$${pay}). Workshop coming soon. Next: ${following.name}.`,
          });
        } else if (next.dropsLeft === 0) {
          store.set({
            ...next,
            dropAction: 'newRun',
            status: `Out of drops at ${next.roundScore.toLocaleString()} / ${round.quota.toLocaleString()}. Contract lost.`,
          });
        } else {
          store.set({ ...next, dropAction: 'drop', status: `Drop paid ${payout}${taxed}.` });
        }
      },
    });
  };

  const selectChute = (index: number): void => {
    if (store.get().dropAction !== 'drop') return;
    store.set({ chute: Math.max(0, Math.min(cabinet.chutes - 1, index)) });
  };

  const dropAction = (): void => {
    const action = store.get().dropAction;
    if (action === 'drop') launch();
    else if (action === 'skip') {
      skipping = true;
      playback.skip();
      skipping = false;
      director.reset();
    } else store.set(freshRun(contractSeed(), store.get().chute));
  };

  const hud = mountHud(
    document.getElementById('hud-top')!,
    document.getElementById('hud-bottom')!,
    { onSelectChute: selectChute, onDropAction: dropAction },
    cabinet.chutes,
  );

  const render = (): void => {
    const run = store.get();
    const round = ROUNDS[run.round - 1]!;
    hud.update({
      roundNumber: run.round,
      roundName: round.name,
      roundBrief: round.brief,
      quota: round.quota,
      roundScore: run.roundScore,
      dropsLeft: run.dropsLeft,
      cash: run.cash,
      tally: run.tally,
      chute: run.chute,
      chutes: cabinet.chutes,
      dropAction: run.dropAction,
      status: run.status,
    });
    view.setSelectedChute(run.chute);
  };
  store.subscribe(render);
  render();

  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLButtonElement && (event.key === ' ' || event.key === 'Enter'))
      return;
    if (event.key === 'ArrowLeft') selectChute(store.get().chute - 1);
    else if (event.key === 'ArrowRight') selectChute(store.get().chute + 1);
    else if (event.key === ' ') {
      event.preventDefault();
      dropAction();
    }
  });
}

main();
