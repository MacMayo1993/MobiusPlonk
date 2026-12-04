import {
  displacedBy,
  discsForDrop,
  PARTS,
  placementMap,
  roundInfo,
  RULES_VERSION,
  simulateDrop,
  socketsFor,
  START_TALLY,
  STARTER_CABINET,
  buildPegs,
  type Command,
  type DropResult,
  type LedgerEvent,
  type PartId,
  type RunState,
  type Tally,
} from '../core/index.ts';
import { createSound } from '../audio/sound.ts';
import { createCabinetView } from '../render/cabinetView.ts';
import { cabinetFrame } from '../render/coords.ts';
import { createDirector } from '../render/director.ts';
import { chipRadius, createDiscFactory, createDiscsView } from '../render/discsView.ts';
import { createMotes } from '../render/fx/motes.ts';
import { createParticles } from '../render/fx/particles.ts';
import { createPopups } from '../render/fx/popups.ts';
import { createMobiusBand } from '../render/mobiusBand.ts';
import { PART_COLORS } from '../render/palette.ts';
import { nearestPeg, screenDistance } from '../render/picking.ts';
import { createPlayback } from '../render/playback.ts';
import type { Prefs } from '../render/prefs.ts';
import { createStage } from '../render/stage.ts';
import { mountAimBar } from '../ui/aimBar.ts';
import { mountAnnouncer } from '../ui/announce.ts';
import { money, score } from '../ui/dom.ts';
import { mountHud } from '../ui/hud.ts';
import { mountMenu } from '../ui/menu.ts';
import { confirm, createModalHost, type Modal } from '../ui/modal.ts';
import { endBody, helpBody, pauseBody, recordsBody, settingsBody } from '../ui/screens.ts';
import { mountScreenFlash } from '../ui/screenFlash.ts';
import '@fontsource-variable/big-shoulders-display/wght';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import '../ui/styles.css';
import { mountWorkshop } from '../ui/workshop.ts';
import { createController } from './controller.ts';
import {
  candidateSockets,
  css,
  endModel,
  hudModel,
  recordRows,
  roundTitle,
  savedSummary,
  socketMarks,
  workshopModel,
} from './models.ts';
import { loadSettings, saveSettings, type Settings } from './settings.ts';

/**
 * Wiring: settings → presentation preferences, the controller → run state, playback →
 * director, sound and HUD, and the screens around them (menu, workshop, pause, end).
 *
 * The screen shows `shown`, which lags the committed run while a drop plays back: a launch is
 * decided and saved at once, and the HUD catches up when the disc lands.
 */

function contractSeed(): number {
  const fromUrl = Number(new URLSearchParams(window.location.search).get('seed'));
  if (Number.isInteger(fromUrl) && fromUrl > 0) return fromUrl >>> 0;
  return randomU32();
}

/** Presentation randomness (demo drops): never a Contract's stream. */
function randomU32(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!;
}

/** The attract-mode board: the starter parts plus a few showy ones. */
const DEMO_PARTS: readonly { row: number; col: number; part: PartId }[] = [
  { row: 2, col: 1, part: 'mint' },
  { row: 2, col: 4, part: 'furnace' },
  { row: 1, col: 0, part: 'seamMagnet' },
  { row: 1, col: 6, part: 'seamMagnet' },
  { row: 3, col: 3, part: 'splitterPrism' },
  { row: 4, col: 2, part: 'chainBell' },
  { row: 5, col: 0, part: 'stitchPair' },
  { row: 5, col: 6, part: 'stitchPair' },
  { row: 6, col: 3, part: 'parityAmplifier' },
];

type Playing = 'none' | 'run' | 'demo';

function main(): void {
  const cabinet = STARTER_CABINET;
  const pegs = buildPegs(cabinet);
  const demoPlacements = new Map<number, PartId>();
  for (const { row, col, part } of DEMO_PARTS) {
    const peg = pegs.find((p) => p.row === row && p.col === col);
    if (peg) demoPlacements.set(peg.id, part);
  }

  // Settings and the live preferences every presentation module reads.
  let settings = loadSettings();
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const prefs: Prefs & { sound: boolean; volume: number } = {
    reducedMotion: false,
    popups: true,
    flashes: true,
    sound: true,
    volume: 0.7,
  };
  const applySettings = (): void => {
    prefs.reducedMotion =
      settings.motion === 'reduced' || (settings.motion === 'system' && motionQuery.matches);
    prefs.popups = settings.popups;
    prefs.flashes = settings.flashes;
    prefs.sound = settings.sound;
    prefs.volume = settings.volume;
    document.documentElement.dataset.motion = prefs.reducedMotion ? 'reduced' : 'full';
    if (playing === 'run') playback.setSpeed(settings.speed);
    sound.refresh();
  };
  const changeSettings = (next: Settings): void => {
    settings = next;
    saveSettings(settings);
    applySettings();
    render();
  };

  // Scene
  const frame = cabinetFrame(cabinet);
  const makeDisc = createDiscFactory(cabinet, frame);
  const view = createCabinetView(cabinet, frame, { prefs, makeDisc });
  const band = createMobiusBand(cabinet, frame, makeDisc);
  const discs = createDiscsView(frame, makeDisc, chipRadius(cabinet, frame), prefs);
  const particles = createParticles();
  const popups = createPopups(prefs);
  const motes = createMotes(prefs);
  const playback = createPlayback(discs);
  const board = document.getElementById('board')!;
  const stage = createStage(document.getElementById('stage')!, {
    fitTarget: board,
    // The board plus its lacquer caps and rail housings.
    fitWidth: frame.worldWidth,
    fitHeight: frame.worldHeight + 0.4,
    prefs,
  });
  stage.scene.add(motes.root, band.root, view.root, discs.root, particles.root, popups.root);
  const screen = mountScreenFlash(document.body, prefs);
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
    prefs,
  });
  const sound = createSound(cabinet, prefs);
  const controller = createController();

  // App state
  let mode: 'menu' | 'game' = 'menu';
  /** Bumped whenever the screen changes hands, so stale async steps do nothing. */
  let generation = 0;
  let shown: RunState | null = null;
  let tally: Tally | null = null;
  let playing: Playing = 'none';
  let skipping = false;
  let paused = false;
  let busy = false;
  let audited: boolean | null = null;
  let status = '';
  let selectedSocket: number | null = null;
  let demoWait = 0.6;
  let placementsKey = '';
  let socketsKey = '';
  let pauseModal: Modal | null = null;

  // UI
  const app = document.getElementById('app')!;
  const overlays = document.getElementById('overlays')!;
  const modals = createModalHost(overlays);
  const announcer = mountAnnouncer(overlays);

  const hud = mountHud(document.getElementById('hud-top')!, {
    onPause: () => openPause(),
    onToggleSpeed: () => changeSettings({ ...settings, speed: settings.speed === 2 ? 1 : 2 }),
    onRelic: (relic) => announcer.toast(`${relic.name}: ${relic.summary}`),
  });
  const aim = mountAimBar(
    { onSelectChute: (i) => selectChute(i), onDropAction: () => dropAction() },
    cabinet.chutes,
  );
  const workshop = mountWorkshop({
    onDraft: (index) => command({ type: 'pickDraft', index }, 'click'),
    onShop: (index) => {
      const w = shown?.workshop;
      if (!w) return;
      if (index < w.shopRelics.length) command({ type: 'buyRelic', index }, 'buy');
      else command({ type: 'buyPart' }, 'click');
    },
    onReroll: () => command({ type: 'reroll' }, 'buy'),
    onUndo: () => command({ type: 'undo' }, 'click'),
    onStart: () => {
      if (command({ type: 'leaveWorkshop' }, 'click')) {
        tally = START_TALLY;
        announceRound();
      }
    },
    onSelectSocket: (pegId) => hoverSocket(pegId),
    onPlaceSelected: () => {
      if (selectedSocket !== null) void tryPlace(selectedSocket);
    },
    onCancelPlacement: () => command({ type: 'cancelPlacement' }, 'click'),
  });
  const bottom = document.getElementById('hud-bottom')!;
  bottom.append(aim.element, workshop.panel, workshop.placeBar);

  const menu = mountMenu(
    overlays,
    {
      onContinue: () => continueContract(),
      onNewContract: () => void newContract(),
      onHelp: () => openHelp(),
      onSettings: () => openSettings(),
      onRecords: () => openRecords(),
    },
    `Rules ${RULES_VERSION}`,
  );

  // Rendering the DOM from state
  const pendingPart = (): PartId | null =>
    shown?.phase === 'placing' ? (shown.workshop?.pending?.part ?? null) : null;

  const syncBoard = (): void => {
    const placements = mode === 'menu' || !shown ? demoPlacements : placementMap(shown.placements);
    const key = [...placements].join(';');
    if (key !== placementsKey) {
      placementsKey = key;
      view.setPlacements(placements);
    }
    const part = pendingPart();
    const nextSockets = part ? `${part}|${key}` : '';
    if (nextSockets !== socketsKey) {
      socketsKey = nextSockets;
      view.setSockets(part ? socketMarks(cabinet, part, placements) : null);
      if (!part) {
        selectedSocket = null;
        view.setHover([], 0);
      }
    }
    view.setSelectedChute(shown?.chute ?? 2);
    view.setIdleDiscVisible(playing === 'none' && (mode === 'menu' || shown?.phase === 'aiming'));
    board.classList.toggle('is-picking', part !== null);
  };

  function render(): void {
    syncBoard();
    app.dataset.screen = mode;
    const run = shown;
    if (mode === 'menu' || !run) {
      document.body.dataset.phase = 'menu';
      return;
    }
    const phase = playing === 'run' ? 'aiming' : run.phase;
    app.dataset.phase = phase;
    document.body.dataset.phase = phase;
    hud.update(hudModel({ run, tally, audited, speed: settings.speed, status }));
    aim.element.hidden = phase === 'workshop' || phase === 'placing';
    workshop.panel.hidden = phase !== 'workshop';
    workshop.placeBar.hidden = phase !== 'placing';
    if (run.workshop) {
      workshop.update(workshopModel(cabinet, run, placementMap(run.placements), selectedSocket));
    }
    aim.update({
      chute: run.chute,
      chutes: cabinet.chutes,
      action:
        playing === 'run'
          ? 'skip'
          : run.phase === 'aiming' && !busy && playing === 'none'
            ? 'drop'
            : 'wait',
      twin: run.phase === 'aiming' && discsForDrop(run) === 2,
    });
  }

  // Commands
  /** Run a command, show the result and play a cue. False if it was refused. */
  function command(cmd: Command, cue: 'click' | 'buy' | 'place' | null): boolean {
    if (mode !== 'game' || playing === 'run') return false;
    sound.unlock();
    const result = controller.dispatch(cmd);
    if (result.rejected) {
      sound.cue('deny');
      announcer.toast(result.rejected);
      return false;
    }
    shown = result.state;
    if (cue) sound.cue(cue);
    if (shown.phase === 'placing' && selectedSocket === null) status = '';
    render();
    return true;
  }

  function selectChute(index: number): void {
    if (mode !== 'game' || !shown || shown.phase !== 'aiming' || playing !== 'none') return;
    controller.dispatch({ type: 'selectChute', chute: index });
    shown = controller.run();
    render();
  }

  // Drops
  const onEvent = (event: LedgerEvent): void => {
    if ('after' in event) tally = event.after;
    if (event.kind === 'cross') audited = true;
    if (!skipping) {
      director.onEvent(event);
      if (playing === 'run') sound.event(event);
    }
    if (playing === 'run') render();
  };

  function launch(): void {
    if (mode !== 'game' || !shown || shown.phase !== 'aiming' || playing !== 'none' || busy) return;
    sound.unlock();
    announcer.clear();
    const before = shown;
    const result = controller.dispatch({ type: 'launch' });
    if (result.rejected || !result.drop) {
      announcer.toast(result.rejected ?? 'The drop could not start');
      return;
    }
    const drop = result.drop;
    playing = 'run';
    tally = START_TALLY;
    audited = false;
    status = '';
    shown = { ...before, dropsLeft: before.dropsLeft - 1 };
    director.startDrop();
    playback.setSpeed(settings.speed);
    render();
    const token = generation;
    playback.start(drop, {
      onEvent,
      onFinish: (done) => {
        // Cut short by leaving the screen: the drop is already committed, just stop playing.
        playing = 'none';
        if (token !== generation) return;
        void finishDrop(done, result.state, result.outcome ?? 'continue', result.newRecords);
      },
    });
  }

  async function finishDrop(
    drop: DropResult,
    after: RunState,
    outcome: 'continue' | 'cleared' | 'won' | 'lost',
    newRecords: readonly string[],
  ): Promise<void> {
    const token = generation;
    playing = 'none';
    tally = drop.finalTally;
    const payout = drop.settlement.payout;
    const taxed = drop.settlement.taxMilli !== 1000 ? ' Halved by the audit: no disc crossed.' : '';
    status = `Drop paid ${score(payout)}.${taxed}`;
    if (newRecords.includes('bestDrop')) {
      status += ' New best drop!';
      announcer.toast(`New best drop: ${score(payout)}`);
    }
    const info = roundInfo(shown?.round ?? after.round);
    if (outcome === 'continue') {
      shown = after;
      audited = null;
      render();
      return;
    }
    // Show the final score against the quota under the stamp, then move on.
    shown = { ...shown!, roundScore: shown!.roundScore + payout };
    busy = true;
    render();
    if (outcome === 'cleared') {
      sound.cue('clear');
      const left = after.dropsLeft;
      await announcer.banner({
        kicker: info.endless ? info.name : `Round ${info.number} of 5`,
        title: 'Round cleared',
        detail: `+${money(after.workshop?.pay ?? 0)} pay${left > 0 ? ` · ${left} drop${left === 1 ? '' : 's'} to spare` : ''}`,
        tone: 'clear',
        duration: 1700,
      });
    } else if (outcome === 'won') {
      sound.cue('win');
      await announcer.banner({
        kicker: 'All five rounds',
        title: 'Contract complete',
        detail: `${score(after.stats.totalScore)} total`,
        tone: 'won',
        duration: 2200,
      });
    } else {
      sound.cue('lose');
      await announcer.banner({
        kicker: info.endless ? info.name : `Round ${info.number} · ${info.name}`,
        title: 'Out of drops',
        detail: `${score(shown.roundScore)} of ${score(info.quota)}`,
        tone: 'lost',
        duration: 1900,
      });
    }
    if (token !== generation) return;
    busy = false;
    shown = after;
    audited = null;
    status = outcome === 'cleared' ? 'Round cleared. Spend your pay in the workshop.' : '';
    render();
    if (outcome === 'won' || outcome === 'lost') openEnd();
  }

  function skip(): void {
    if (playing === 'none') return;
    skipping = true;
    playback.skip();
    skipping = false;
    director.reset();
  }

  function dropAction(): void {
    if (playing === 'run') skip();
    else launch();
  }

  // Placement
  function hoverSocket(pegId: number | null): void {
    const part = pendingPart();
    selectedSocket = part && pegId !== null && socketsFor(cabinet, part, pegId) ? pegId : null;
    if (part && selectedSocket !== null) {
      view.setHover(socketsFor(cabinet, part, selectedSocket) ?? [], PART_COLORS[part]);
      const peg = pegs[selectedSocket]!;
      const existing = shown ? placementMap(shown.placements).get(selectedSocket) : undefined;
      status = `Row ${peg.row + 1}, peg ${peg.col + 1}${existing ? `: replaces ${PARTS[existing].name}` : ''}`;
    } else {
      view.setHover([], 0);
      status = '';
    }
    render();
  }

  async function tryPlace(pegId: number): Promise<void> {
    const run = shown;
    const pending = run?.workshop?.pending;
    if (!run || !pending || run.phase !== 'placing') return;
    const sockets = socketsFor(cabinet, pending.part, pegId);
    if (!sockets) {
      sound.cue('deny');
      announcer.toast('A Stitch Pair goes on the outer pegs of a row.');
      return;
    }
    const map = placementMap(run.placements);
    const displaced = displacedBy(cabinet, map, sockets);
    if (displaced.length > 0) {
      const names = [...new Set(displaced.map((id) => PARTS[map.get(id)!].name))];
      const ok = await confirm(
        modals,
        'Replace a part?',
        `Placing the ${PARTS[pending.part].name} here removes the ${names.join(' and the ')}${
          displaced.length > 1 && names.length === 1 ? ' (both ends)' : ''
        }.`,
        'Replace',
      );
      if (!ok || shown !== run) return;
    }
    if (!command({ type: 'place', pegId }, 'place')) return;
    for (const id of sockets) {
      view.flashPeg(id, 2);
      if (!prefs.reducedMotion) {
        particles.burst({
          at: view.pegPosition(id).clone().setZ(0.25),
          colour: PART_COLORS[pending.part],
          count: 26,
          speed: 1.8,
          life: 0.6,
          size: 0.05,
          brightness: 3,
        });
      }
    }
    stage.rig.shake(0.12);
    status = `${PARTS[pending.part].name} installed.`;
    render();
  }

  const pickReach = (): number =>
    Math.max(
      18,
      screenDistance(
        stage.camera,
        stage.renderer.domElement,
        view.pegPosition(0),
        view.pegPosition(1),
      ) * 0.55,
    );
  const pegAt = (event: PointerEvent): number | null => {
    const part = pendingPart();
    if (!part) return null;
    return nearestPeg(
      stage.camera,
      stage.renderer.domElement,
      event.clientX,
      event.clientY,
      candidateSockets(cabinet, part),
      (id) => view.pegPosition(id),
      pickReach(),
    );
  };
  board.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !pendingPart()) return;
    const id = pegAt(event);
    if (id !== selectedSocket) hoverSocket(id);
  });
  board.addEventListener('click', (event) => {
    if (!pendingPart() || modals.isOpen()) return;
    const id = pegAt(event as PointerEvent);
    if (id === null) return;
    hoverSocket(id);
    void tryPlace(id);
  });

  /** Arrow keys while placing: left/right through the sockets, up/down between rows. */
  function moveSocket(dx: number, dy: number): void {
    const part = pendingPart();
    if (!part) return;
    const ids = candidateSockets(cabinet, part);
    if (selectedSocket === null) {
      hoverSocket(ids[0] ?? null);
      return;
    }
    const here = pegs[selectedSocket]!;
    if (dx !== 0) {
      const index = ids.indexOf(selectedSocket);
      hoverSocket(ids[(index + dx + ids.length) % ids.length] ?? null);
      return;
    }
    const row = here.row + dy;
    const inRow = ids.filter((id) => pegs[id]!.row === row);
    if (inRow.length === 0) return;
    inRow.sort((a, b) => Math.abs(pegs[a]!.x - here.x) - Math.abs(pegs[b]!.x - here.x));
    hoverSocket(inRow[0]!);
  }

  // Screens
  function announceRound(): void {
    if (!shown) return;
    const info = roundInfo(shown.round);
    sound.cue('round');
    status = '';
    render();
    void announcer.banner({
      kicker: info.endless ? 'Endless' : `Round ${info.number} of 5`,
      title: info.name,
      detail: `Quota ${score(info.quota)} · ${info.brief}`,
      tone: 'round',
      duration: 2400,
    });
  }

  function startGame(run: RunState, intro: boolean): void {
    generation++;
    skip();
    modals.closeAll();
    announcer.clear();
    menu.hide();
    mode = 'game';
    shown = run;
    tally = run.phase === 'aiming' ? START_TALLY : null;
    audited = null;
    busy = false;
    status = '';
    render();
    if (run.phase === 'won' || run.phase === 'lost') openEnd();
    else if (intro) announceRound();
  }

  function continueContract(): void {
    sound.unlock();
    const run = controller.resume();
    if (!run) {
      announcer.toast('That save could not be read.');
      showMenu();
      return;
    }
    startGame(run, run.phase === 'aiming' && run.dropIndex === 0);
  }

  async function newContract(): Promise<void> {
    sound.unlock();
    const saved = controller.savedRun();
    if (saved && saved.phase !== 'won') {
      const ok = await confirm(
        modals,
        'Start a new Contract?',
        `Your saved Contract (${savedSummary(saved)}) will be lost.`,
        'Start new',
        true,
      );
      if (!ok) return;
    }
    startGame(controller.start(contractSeed(), 2), true);
  }

  function showMenu(): void {
    generation++;
    skip();
    modals.closeAll();
    announcer.clear();
    paused = false;
    pauseModal = null;
    mode = 'menu';
    shown = null;
    busy = false;
    demoWait = 0.4;
    const saved = controller.savedRun();
    menu.show({ saved: saved ? savedSummary(saved) : null });
    render();
  }

  function openPause(): void {
    if (mode !== 'game' || pauseModal || !shown) return;
    paused = true;
    const summary = `${roundTitle(shown.workshop?.nextRound ?? shown.round)} · ${money(shown.cash)} · seed ${shown.seed}`;
    pauseModal = modals.open({
      title: 'Paused',
      className: 'modal-small',
      body: pauseBody(summary, {
        onResume: () => pauseModal?.close(),
        onHelp: () => openHelp(),
        onSettings: () => openSettings(),
        onMenu: () => showMenu(),
        onAbandon: () => void abandon(),
      }),
      onClose: () => {
        pauseModal = null;
        paused = false;
      },
    });
  }

  async function abandon(): Promise<void> {
    const ok = await confirm(
      modals,
      'Abandon this Contract?',
      'The run ends now and its save is deleted. Records you set are kept.',
      'Abandon',
      true,
    );
    if (!ok) return;
    controller.abandon();
    showMenu();
  }

  function openSettings(): void {
    modals.open({
      title: 'Settings',
      body: settingsBody(settings, (next) => changeSettings(next)),
    });
  }

  function openHelp(): void {
    modals.open({
      title: 'How to play',
      className: 'modal-tall',
      body: helpBody({ part: (id) => css(PART_COLORS[id]) }),
    });
  }

  function openRecords(): void {
    modals.open({
      title: 'Records',
      className: 'modal-small',
      body: recordsBody(recordRows(controller.records())),
    });
  }

  function openEnd(): void {
    const run = shown;
    if (!run) return;
    const model = endModel(run);
    const token = generation;
    modals.open({
      title: model.won ? 'Victory' : 'Contract over',
      className: `modal-end ${model.won ? 'is-won' : 'is-lost'}`,
      dismissable: false,
      body: endBody(model, {
        onEndless: () => {
          modals.closeAll();
          if (token === generation) {
            command({ type: 'continueEndless' }, 'click');
            status = 'Endless: each quota is 2.15× the last.';
            render();
          }
        },
        onNewContract: () => {
          modals.closeAll();
          startGame(controller.start(contractSeed(), shown?.chute ?? 2), true);
        },
        onMenu: () => showMenu(),
      }),
    });
  }

  // Attract mode: demo drops behind the menu. Presentation only; nothing is saved.
  function demoDrop(): void {
    const edge = Math.random() < 0.6;
    const chute = edge
      ? Math.random() < 0.5
        ? 0
        : cabinet.chutes - 1
      : 1 + Math.floor(Math.random() * 4);
    view.setSelectedChute(chute);
    const drop = simulateDrop({
      cabinet,
      placements: demoPlacements,
      relics: ['twistedRibbon'],
      chute,
      seed: randomU32(),
    });
    playing = 'demo';
    director.startDrop();
    playback.setSpeed(1);
    view.setIdleDiscVisible(false);
    const token = generation;
    playback.start(drop, {
      onEvent,
      onFinish: () => {
        playing = 'none';
        if (token !== generation) return;
        demoWait = 1.1;
        render();
      },
    });
  }

  // Frame loop
  stage.onFrame((dt) => {
    motes.update(dt);
    if (paused) return;
    const scale = director.timeScale();
    playback.update(dt * scale);
    band.update(dt);
    director.update(dt);
    discs.update(dt);
    view.update(dt);
    // Sparks slow down with the board, but never freeze.
    particles.update(dt * Math.max(0.25, scale));
    if (mode === 'menu' && playing === 'none' && !document.hidden) {
      demoWait -= dt;
      if (demoWait <= 0) demoDrop();
    }
  });

  // Input
  window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
  window.addEventListener('keydown', (event) => {
    sound.unlock();
    if (mode !== 'game' || modals.isOpen() || !shown) return;
    if (event.target instanceof HTMLButtonElement && (event.key === ' ' || event.key === 'Enter'))
      return;
    if (event.target instanceof HTMLSelectElement && event.key !== 'Escape') return;
    const placing = pendingPart() !== null;
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        if (placing) command({ type: 'cancelPlacement' }, 'click');
        else openPause();
        break;
      case 'p':
      case 'P':
        openPause();
        break;
      case 'ArrowLeft':
      case 'ArrowRight': {
        const dx = event.key === 'ArrowLeft' ? -1 : 1;
        event.preventDefault();
        if (placing) moveSocket(dx, 0);
        else selectChute(shown.chute + dx);
        break;
      }
      case 'ArrowUp':
      case 'ArrowDown':
        if (placing) {
          event.preventDefault();
          moveSocket(0, event.key === 'ArrowUp' ? -1 : 1);
        }
        break;
      case 'Enter':
        if (placing && selectedSocket !== null) {
          event.preventDefault();
          void tryPlace(selectedSocket);
        }
        break;
      case ' ':
        event.preventDefault();
        if (shown.phase === 'aiming' || playing === 'run') dropAction();
        break;
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'game' && !modals.isOpen()) openPause();
  });
  motionQuery.addEventListener('change', applySettings);

  applySettings();
  showMenu();
}

main();
