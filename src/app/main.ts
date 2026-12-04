import { ECONOMY, ROUNDS, START_TALLY, STARTER_CABINET } from '../core/index.ts';
import { createCabinetView } from '../render/cabinetView.ts';
import { PALETTE } from '../render/palette.ts';
import { createStage } from '../render/stage.ts';
import { mountHud } from '../ui/hud.ts';
import '../ui/styles.css';
import { createStore } from './store.ts';

/**
 * Walking skeleton: renders the starting cabinet and HUD and lets the player pick a chute.
 * The drop simulation and Contract state machine are the next milestone (docs/architecture.md).
 */
function main(): void {
  const cabinet = STARTER_CABINET;
  const firstRound = ROUNDS[0]!;

  const store = createStore({
    chute: 0,
    roundNumber: 1,
    roundName: firstRound.name,
    quota: firstRound.quota,
    roundScore: 0,
    dropsLeft: ECONOMY.dropsPerRound,
    cash: ECONOMY.startingCash,
    tally: START_TALLY,
  });

  const selectChute = (index: number): void => {
    store.set({ chute: Math.max(0, Math.min(cabinet.chutes - 1, index)) });
  };

  const hud = mountHud(
    document.getElementById('hud-top')!,
    document.getElementById('hud-bottom')!,
    {
      onSelectChute: selectChute,
      onDrop: () => {
        // Wired up once core/sim exists: controller commits the drop, playback presents it.
      },
    },
    cabinet.chutes,
  );

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = createCabinetView(cabinet, { reducedMotion });
  const stage = createStage(document.getElementById('board')!, {
    fitWidth: view.worldWidth,
    fitHeight: view.worldHeight,
    background: PALETTE.paper,
  });
  stage.scene.add(view.root);
  stage.onFrame((dt) => view.update(dt));

  const render = (): void => {
    const state = store.get();
    hud.update({ ...state, chutes: cabinet.chutes, canDrop: false });
    view.setSelectedChute(state.chute);
  };
  store.subscribe(render);
  render();

  window.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') selectChute(store.get().chute - 1);
    else if (event.key === 'ArrowRight') selectChute(store.get().chute + 1);
  });
}

main();
