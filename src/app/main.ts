import { createLandingSeal, LANDING_MILESTONE } from '../render/fx/landingSeal.ts';
import { pegMoments } from './pegMoments.ts';
import { showPrizes, showPegStats, comparePegs } from '../ui/workshopIntel.ts';
import { activeBoard, forecastGuards } from './pegTrials.ts';
import {
  comingHazards,
  fitted,
  hazardCalms,
  hazardLinks,
  linkWords,
  readyHazardLinks,
  type HazardLink,
} from './hazardLinks.ts';
import {
  exampleLine,
  motifFitting,
  showcaseTimeline,
  slicePlayable,
  type ShowcaseExample,
  type ShowcaseHost,
  type ShowcaseTimeline,
} from './pegShowcase.ts';
import { nextDropState, relicCue, relicLine, relicStage } from './relicShowcase.ts';
import { mountExhibitGlass } from '../ui/exhibitGlass.ts';
import { activeChoices, traceOptions, isExhibit, holdUnavailable } from '../core/index.ts';
import { offerName } from '../ui/exhibitControls.ts';
import { stampRank } from '../ui/craft.ts';
import { impactSeconds } from '../render/impacts.ts';
import { scoreFlight } from '../ui/scoreFlight.ts';
import {
  clearRoutes,
  landingFocus,
  type LandingFocus,
  traceJourneys,
  savedPrint,
  strongestPrint,
  type Journey,
  type PathPoint,
  type PrintRecord,
} from './plonkHistory.ts';
import { clearPathArt, openHistory, runPrint } from '../ui/plonkHistory.ts';
import { canClip, openClipStudio } from '../ui/clipStudio.ts';
import { dailyIntroBody, dailyResultBody } from '../ui/dailyPage.ts';
import { shareText } from '../ui/shareText.ts';
import type { ReplayImpacts } from '../ui/replayImpacts.ts';
import { mountBossPlate } from '../ui/bossPlate.ts';
import { mountBoardStamp } from '../ui/boardStamp.ts';
import { mountSteerRibbon } from '../ui/steerRibbon.ts';
import { dropHeat } from '../audio/music.ts';
import { createWinGlow } from '../render/fx/winGlow.ts';
import { createComboPaths, type JoinedPath, type PathMark } from '../render/fx/comboPaths.ts';
import { createFinaleClock, winningCatchers } from './finale.ts';
import { createShowtime, type Cue as ShowCue } from './showtime.ts';
import { mountHeatmap } from '../ui/heatmap.ts';
import { mountHouseVisitors } from '../ui/houseVisitors.ts';
import { encounter, visitorFor } from '../core/index.ts';
import { settlementTaxMilli } from '../core/rules/modifiers.ts';
import { mintPegUpgrades, runUpgradeList } from '../ui/cardUpgrades.ts';
import { BRASS_COSTS, partUpgradeCost, upgradeText, PLONK_RANK } from '../core/content/upgrades.ts';
import { sealShop } from '../ui/sealShop.ts';
import { showRelicPreview, showTestDrop } from '../ui/relicPreview.ts';
import { relicPegs } from './relicPreview.ts';
import { specialFinish } from '../render/finishes.ts';
import {
  AIM,
  MAX_TILT,
  itemRarity,
  RARITY_LABEL,
  createRng,
  GALLERY_SLOTS,
  HARD_CLOSING_COLUMNS,
  isHardClosing,
  lightColumn,
  catcherBins,
  cardStampBlock,
  CARD_STAMP_EFFECT,
  RELIC_IDS,
  relicSaleValue,
  SAVANT_IDS,
  chuteX,
  editInstalledPeg,
  PLAIN_PEG,
  type PegEdit,
  DISC_IDS,
  DISCS,
  rackOf,
  designRanks,
  RACK_SIZE,
  type DiscId,
  displacedBy,
  discsForDrop,
  formatMilli,
  facingMap,
  defaultFacing,
  turnFacing,
  type Facing,
  facingName,
  hazardMap,
  HAZARD_COUNTER,
  hazardGuards,
  HAZARD_DRAIN,
  hazardDrainMilli,
  BOSSES,
  HAZARDS,
  planHazards,
  type HazardPlacement,
  meterFor,
  launchHeight,
  meterPosition,
  meterX,
  MINT,
  PART_IDS,
  PARTS,
  PAIR_RULES,
  pegPairs,
  RELICS,
  DAILY,
  dailyBoard,
  isSavant,
  placementMap,
  placementPreview,
  roundInfo,
  STAGES,
  stageDrops,
  termsOf,
  runQuota,
  type LaunchOutcome,
  sealsForRound,
  settle,
  simulateDrop,
  beginTiltLaunch,
  step,
  socketsFor,
  stampMap,
  STAMPS,
  START_TALLY,
  type RoundRuleId,
  startContract,
  STARTER_CABINET,
  boardIdOf,
  isRung,
  lockedCards,
  type CollectibleId,
  LADDER,
  cabinetById,
  TIERS,
  buildPegs,
  zoneAt,
  type Command,
  type AppliedDrop,
  type DropResult,
  type DropFrame,
  traceDrop,
  discRadiusMilli,
  type HazardId,
  type LedgerEvent,
  type Meter,
  type MeterZoneKind,
  type PartId,
  type RelicDef,
  isLedger,
  type RelicId,
  type RunState,
  type StampId,
  type DropTally,
} from '../core/index.ts';
import type * as THREE from 'three';
import { createHaptics } from '../audio/haptics.ts';
import { createSound, type UiCue } from '../audio/sound.ts';
import {
  launchBrass,
  activeMintBoost,
  hopperInterval,
  nextHopperSlot,
  levelFor,
  SEAL_SHOP,
  type MintCommand,
  type MintState,
  type AwayReport,
} from '../meta/mint.ts';
import { CASE_FRONT, createCabinetView } from '../render/cabinetView.ts';
import { boardPageProjection } from '../render/boardPage.ts';
import { cabinetFrame, drawnDiscRadius } from '../render/coords.ts';
import { createDirector } from '../render/director.ts';
import { createHouseMarks } from '../render/fx/houseMarks.ts';
import { createGalleryVitrine } from '../render/galleryVitrine.ts';
import { createMintHopper, HOPPER_HEIGHT } from '../render/mintHopper.ts';
import { createFlights } from '../render/flights.ts';
import { DISC_Z, createDiscFactory, createDiscsView } from '../render/discsView.ts';
import { createMotes } from '../render/fx/motes.ts';
import { createParticles } from '../render/fx/particles.ts';
import { createPopups } from '../render/fx/popups.ts';
import { createSpotlight } from '../render/fx/spotlight.ts';
import { createMobiusBand } from '../render/mobiusBand.ts';
import {
  GUARD_COLOR,
  HAZARD_COLORS,
  TIER_FINISHES,
  mintFinish,
  NEGA_FINISH,
  PART_COLORS,
  STAMP_COLORS,
} from '../render/palette.ts';
import { nearestByX, nearestPeg, screenDistance } from '../render/picking.ts';
import { createPlayback, type LivePlayback } from '../render/playback.ts';
import type { Prefs } from '../render/prefs.ts';
import { createReplayView, type Recording } from '../render/replayView.ts';
import type { DisplayTrack } from '../render/dropTracks.ts';
import { createStage } from '../render/stage.ts';
import { createLooks } from '../render/looks/looks.ts';
import { critLabel, mountAimBar } from '../ui/aimBar.ts';
import { mountAnnouncer } from '../ui/announce.ts';
import { afterBootPaint, failBootScreen, liftBootScreen } from '../ui/bootScreen.ts';
import { button, compactScore, el, money, score } from '../ui/dom.ts';
import { mountHud, relicListBody, type RelicChip } from '../ui/hud.ts';
import { mountMenu, TITLE_PLACES, type TitlePlace } from '../ui/menu.ts';
import { mountTitleSwipe } from '../ui/titleSwipe.ts';
import { createTitleTurn } from '../ui/titleTurn.ts';
import { clearSparkle, GOLD_INKS, PLONK_INKS, rays, shower } from '../ui/sparkle.ts';
import { scatterTitle } from '../ui/titleScatter.ts';
import { playTally, type TallyShow } from '../ui/tallyShow.ts';
import { COUNT_FROM, tallySteps, tallyWeight, type TallyStep } from '../ui/tallySteps.ts';
import {
  mintIntroBody,
  mountRunGuide,
  dropSummaryPage,
  recapScore,
  roundIntroPage,
} from '../ui/runGuide.ts';
import { bookInk } from '../ui/narration.ts';
import { walkthroughDrop, walkthroughPegs, walkthroughPractice } from './walkthroughDrop.ts';
import type { LiveDemoScene } from './cardDemos.ts';
import { mountPegDrag } from '../ui/pegDrag.ts';
import { mountBoardZoom } from '../ui/boardZoom.ts';
import { mountPegShowcase } from '../ui/pegShowcase.ts';
import {
  readJson,
  readText,
  writeText,
  markTutorialSeen,
  tutorialSeen,
} from '../platform/storage.ts';
import { awayBody, mountMint, type UpgradeId } from '../ui/mint.ts';
import { confirm, createModalHost, type Modal } from '../ui/modal.ts';
import { pegDetails, pegDestinations, pegStats } from '../ui/pegDetails.ts';
import { pegMark } from '../ui/pegMark.ts';
import { mountPegInspector } from '../ui/pegInspector.ts';
import {
  contractBody,
  endBody,
  helpBody,
  mintMenuBody,
  pauseBody,
  recordsBody,
  settingsBody,
} from '../ui/screens.ts';
import type { RunChoice } from '../ui/runPicker.ts';
import { mountScreenFlash } from '../ui/screenFlash.ts';
import type { TutorialBookHandle } from '../ui/tutorial.ts';
import '@fontsource-variable/eb-garamond/wght.css';
import '@fontsource-variable/eb-garamond/wght-italic.css';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/archivo/wght-italic.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '../ui/styles.css';
import '../ui/cardFeedback.css';
import '../ui/shopLeaf.css';
import '../ui/bookPages.css';
import '../ui/chrome.css';
import '../ui/pegShowcase.css';
import '../ui/aimBar.css';
import '../ui/critLaunch.css';
import '../ui/insights.css';
import '../ui/tactile.css';
import {
  createDaily,
  dailyShareText,
  dailyStreak,
  dayDate,
  dayNumber,
  prepareDaily,
} from './daily.ts';
import { ALBUM_PAGES, albumKey, cardsInPlay, createAlbum } from './album.ts';
import { cardAlbumBody } from '../ui/cardAlbum.ts';
import { holdCard } from '../ui/cardHold.ts';
import '../ui/cardPlate.css';
import '../ui/motifCoat.css';
import '../ui/cardAlbum.css';
import '../ui/landscape.css';
import '../ui/showtime.css';
import '../ui/motion.css';
import '../ui/metalwork.css';
import '../ui/lot.css';
import { fitShopPage } from '../ui/shopLayout.ts';
import { relicShopFace, mountWorkshop } from '../ui/workshop.ts';
import { savantProfile } from '../ui/savantProfile.ts';
import { hasSavantProfile } from '../ui/workshopArt.ts';
import { itemArt } from '../ui/workshopArt.ts';
import { relicLabel } from '../ui/relicLabel.ts';
import { inventionsFor, canTradeDraft } from '../meta/inventions.ts';
import { chooseInvention } from '../ui/inventionPicker.ts';
import { builtFiles, createFreshBuild, fetchThisPage } from './freshBuild.ts';
import { bindSteering, createSteering } from './tilt.ts';
import { createController, type DispatchResult } from './controller.ts';
import {
  describe,
  dropReceipt,
  galleryTag,
  lineText,
  opsText,
  type ReceiptLine,
} from './receipt.ts';
import { receiptBody, signedScore, type SourceChip } from '../ui/receiptView.ts';
import {
  roundContributions,
  resumeContributions,
  loadContributions,
  type RoundContributions,
} from './roundContributions.ts';
import { contributionsBody } from '../ui/contributions.ts';
import { measureAway } from './measureAway.ts';
import { createMintController } from './mintController.ts';
import { readCabinetEntry, reloadCabinet, type CabinetEntry } from './saveRecovery.ts';
import {
  brassText,
  contractHint,
  levelUnlocks,
  awayModel,
  mintModel,
  mintRecordRows,
  mintPauseRows,
} from './mintModels.ts';
import {
  candidateSockets,
  discSummary,
  discRankHint,
  css,
  endModel,
  hudModel,
  hudCounters,
  mintPlacingModel,
  hazardSwatch,
  recordRows,
  relicChips,
  ruleBadge,
  darkEdgeNote,
  dropRecapModel,
  landingSummary,
  roundClearModel,
  catcherRuleId,
  roundIntroModel,
  roundTitle,
  busiestOpen,
  catcherLabel,
  socketMarks,
  withHeat,
  workshopModel,
  runUpgradeChoices,
  dailyName,
} from './models.ts';
import { runTag } from './ladder.ts';
import { cardNames } from './unlocks.ts';
import { DROP_SPEEDS, loadSettings, saveSettings, type Settings } from './settings.ts';
import { escherReturned, liveCards } from './liveCards.ts';
import { offThreadSearch } from './offThreadSearch.ts';
import { cardActivity } from './cardActivity.ts';
import { galleryGuide, launchPreview } from './cardGuide.ts';
import { pegGuide } from './pegGuide.ts';
import { cardDiagram, diagramFor } from '../ui/cardDiagram.ts';
import { cardControls } from '../ui/cardControls.ts';
import { placementNote } from './placementNote.ts';
import {
  comboHint,
  comboPath,
  createComboLog,
  openCombos,
  readyCombos,
  type ComboPath,
} from './pegCombos.ts';

/**
 * Wiring: settings → presentation preferences, the controllers → Mint and run state, playback
 * → director, sound and HUD, and the screens around them (title, Mint, workshop, pause, end).
 *
 * Screens: the title screen leads into the Mint, the home screen; Contracts start from the
 * Mint and return to it. The Contract HUD follows the drop ledger as the discs move.
 * Contract drops reserve the launch immediately and commit when simulation finishes.
 * In the Mint, a drop is banked when the hopper releases
 * it, and the bank on screen counts it when the chip lands.
 */

/** A new game's special pegs: wait for the board, then one every step. */
const PART_REVEAL_DELAY_MS = 450;
const PART_REVEAL_STEP_MS = 260;
/** The last peg locks into its socket, then the drop opens. */
const PART_REVEAL_SETTLE_MS = 340;
/** How long the next round's plate stays before the round opens by itself (a tap opens it sooner). */
const ROUND_INTRO_MS = 2600;
/** The title cabinet is shown 7% larger than its Mint-style fit. */
const TITLE_BOARD_SCALE = 1.07;
/**
 * The placement showcase holds a new peg at up to this many times the fit, this many slot
 * heights above the board's middle, clear of the placard under it.
 */
const SHOWCASE_ZOOM = 2.1;
const SHOWCASE_LIFT = 0.12;
/** A new card's close-up: the pool round its frame, in world units (a frame is 0.92 tall). */
const CARD_REACH = 0.62;
/** Steered drops before the "Hold to lean" labels go. */
const STEER_LESSONS = 3;
const STEER_LESSONS_KEY = 'steer-drops/v1';
/** World units above a catcher's mouth where the last PLONK's finale starts, and where it lets go. */
const FINALE_ENTER = 1.5;
const FINALE_LEAVE = 2.3;
const FINALE_ZOOM = 1.13;
const GOLD = 0xffd35b;
/** The gilt a new card lights the pegs it works on in. */
const CARD_GILT = 0xe2bf6a;
/** Commands that hang a new card in the gallery, and so open its showcase. */
const TAKES_CARD: ReadonlySet<Command['type']> = new Set([
  'buyShopOffer',
  'buyRelic',
  'pickPack',
  'claimSavant',
]);
/** While the Mint is on screen, it saves the time this often, so a closed tab loses little. */
const MINT_HEARTBEAT_S = 10;

const UPGRADE_COMMANDS = {
  slot: 'buySlot',
  hopper: 'upgradeHopper',
  polish: 'upgradePolish',
  shift: 'upgradeShift',
} as const satisfies Record<UpgradeId, MintCommand['type']>;

/** A new player's practice score, kept until the Mint's chapter opens on the first visit. */
const MINT_INTRO_KEY = 'mint-intro/v1';

const BOARD_KEY = 'board/v1';
const RUNG_KEY = 'rung/v1';
/** The board and ladder step last chosen. */
const lastChoice = (): RunChoice => {
  const rung = Number(readText(RUNG_KEY));
  return { board: boardIdOf(readText(BOARD_KEY) ?? ''), rung: isRung(rung) ? rung : 1 };
};
function rememberChoice({ board, rung }: RunChoice): void {
  writeText(BOARD_KEY, board);
  writeText(RUNG_KEY, String(rung));
}
/** `?ladder` opens every step and card, for testing. */
const ALL_STEPS = new URLSearchParams(window.location.search).has('ladder');

function contractSeed(): number {
  const fromUrl = Number(new URLSearchParams(window.location.search).get('seed'));
  if (Number.isInteger(fromUrl) && fromUrl > 0) return fromUrl >>> 0;
  return randomU32();
}

/** Presentation randomness (demo drops): never a Contract's stream. */
function randomU32(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!;
}

/** Parts installed on the title-screen demo board. */
const DEMO_PARTS: readonly { row: number; col: number; part: PartId }[] = [
  { row: 2, col: 1, part: 'mint' },
  { row: 2, col: 4, part: 'furnace' },
  { row: 4, col: 2, part: 'chainBell' },
  { row: 5, col: 0, part: 'stitchPair' },
  { row: 5, col: 6, part: 'stitchPair' },
  { row: 6, col: 3, part: 'parityAmplifier' },
];

type Playing = 'none' | 'run' | 'demo' | 'guide';

function main(): void {
  const boot = readCabinetEntry();
  // Title and recovery must not re-stamp saves or bank outstanding rewards.
  const mint = createMintController(randomU32, false);
  const saveWarning = button('Unsaved · Retry', 'save-warning', () => {
    if (!controller.retrySave()) announcer.toast('Still unsaved. Keep this tab open.');
  });
  saveWarning.hidden = true;
  saveWarning.setAttribute('aria-live', 'polite');
  saveWarning.setAttribute('aria-label', 'Contract unsaved. Retry saving.');
  document.body.append(saveWarning);
  let saveTimer: number | undefined;
  const controller = createController(mint, false, (pending) => {
    saveWarning.hidden = !pending;
    window.clearTimeout(saveTimer);
    if (pending) saveTimer = window.setTimeout(() => controller.retrySave(), 3000);
  });
  const cabinetId =
    boot === 'contract' || boot === 'contract-new'
      ? controller.savedRun()?.cabinetId
      : boot === 'daily'
        ? STARTER_CABINET.id
        : mint.state().cabinetId;
  const cabinet = cabinetById(cabinetId ?? '') ?? STARTER_CABINET;
  const pegs = buildPegs(cabinet);
  const demoPlacements = new Map<number, PartId>();
  for (const { row, col, part } of DEMO_PARTS) {
    const peg = pegs.find((p) => p.row === row && p.col === col);
    if (peg) demoPlacements.set(peg.id, part);
  }
  /** Rare pegs set out like jewels on the Shöppe's side of the title. */
  const shopWares = new Map<number, PartId>();
  const RARE_PEGS = PART_IDS.filter((id) => PARTS[id].rarity === 'rare');

  // Settings and the live preferences every presentation module reads.
  let settings = loadSettings();
  const steering = createSteering();
  void steering.select(settings.steering);
  let steeringLive = false;
  let force = 0;
  const canSteer = () =>
    steeringLive &&
    settings.steering !== 'off' &&
    !paused &&
    !modals.isOpen() &&
    (!guide || practice !== null);
  let steerLessons = readJson(STEER_LESSONS_KEY, { drops: 0 }).drops;
  let steerLearned = false;
  const showPads = (on: boolean): void => {
    steerPads.hidden =
      !on || settings.steering !== 'touch' || (!practice && steerLessons >= STEER_LESSONS);
    delete steerPads.dataset.lean;
  };
  const leanPads = (pull: number): void => {
    if (steerPads.hidden) return;
    const lean = pull < 0 ? 'left' : pull > 0 ? 'right' : '';
    if ((steerPads.dataset.lean ?? '') !== lean) steerPads.dataset.lean = lean;
  };
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const prefs: Prefs & { sound: boolean; music: boolean; volume: number; haptics: boolean } = {
    reducedMotion: false,
    popups: true,
    flashes: true,
    sound: true,
    music: true,
    volume: 0.7,
    haptics: true,
  };
  const applySettings = (): void => {
    prefs.reducedMotion =
      settings.motion === 'reduced' || (settings.motion === 'system' && motionQuery.matches);
    prefs.popups = settings.popups;
    prefs.flashes = settings.flashes;
    prefs.sound = settings.sound;
    if (!settings.music) sound.music.stop();
    prefs.music = settings.music;
    prefs.volume = settings.volume;
    if (prefs.haptics && !settings.haptics) haptics.stop();
    prefs.haptics = settings.haptics;
    document.documentElement.dataset.motion = prefs.reducedMotion ? 'reduced' : 'full';
    document.documentElement.toggleAttribute('data-no-flashes', !prefs.flashes);
    if (prefs.reducedMotion) clearSparkle();
    if (prefs.reducedMotion || !prefs.popups) deposits.clear();
    if (playing === 'run') playback.setSpeed(settings.speed);
    sound.refresh();
  };
  const changeSettings = (next: Settings): void => {
    settings = next;
    saveSettings(settings);
    applySettings();
    render();
  };

  const cycleSpeed = (): number => {
    const next = DROP_SPEEDS[(DROP_SPEEDS.indexOf(settings.speed) + 1) % DROP_SPEEDS.length]!;
    changeSettings({ ...settings, speed: next });
    return next;
  };

  // Scene
  const frame = cabinetFrame(cabinet);
  // Choose subdivision once at setup. The physical radii and the CSS labels stay unchanged.
  const compact = window.matchMedia('(pointer: coarse), (max-width: 640px)').matches;
  const makeDisc = createDiscFactory(cabinet, frame, compact);
  const view = createCabinetView(cabinet, frame, { prefs, makeDisc, compact });
  const phoneBoard = window.matchMedia(
    '(max-width: 640px), (pointer: coarse) and (max-height: 640px)',
  );
  const sizePegFaces = (): void => view.setPhonePegFaces(phoneBoard.matches);
  sizePegFaces();
  phoneBoard.addEventListener('change', sizePegFaces);
  const hopper = createMintHopper(cabinet, frame, makeDisc, (chute) => {
    if (mode !== 'mint' || modals.isOpen() || placingItem()) return;
    sound.unlock();
    sound.cue('click');
    selectMintChute(chute);
  });
  const openVitrineCard = (id: RelicId, sourceEvent?: number): void => {
    const def = RELICS[id] as RelicDef;
    const edition = mode === 'game' ? shown?.cardStamps?.[id] : undefined;
    const inspect = (body: HTMLElement): void => {
      if (mode === 'game' && shown?.relics.includes(id)) {
        const run = shown;
        const diagram = diagramFor(id, cabinet, run, lastDrop);
        if (diagram && id !== 'euclidsChord') body.append(cardDiagram(id, diagram));
        body.append(
          el('p', 'item-description card-insight', galleryGuide(id, cabinet, run, lastDrop)),
        );
        // On a continuing recap, a replay hit can still configure the next drop.
        if (
          !run.daily &&
          playing === 'none' &&
          (!busy || sourceEvent !== undefined) &&
          (run.phase === 'aiming' || run.phase === 'workshop')
        ) {
          const setup =
            sourceEvent === undefined
              ? run
              : {
                  ...run,
                  exhibits: {
                    ...run.exhibits,
                    choices: { ...run.exhibits?.choices, [id]: [sourceEvent] },
                  },
                };
          const controls = cardControls(id, cabinet, setup, (cmd) => {
            if (command(cmd, 'click')) modal.close();
          });
          if (controls) body.append(controls);
        }
      }
      if (edition)
        body.append(
          el('p', 'item-description', STAMPS[edition].name + ' · ' + CARD_STAMP_EFFECT[edition]),
        );
      const pending = shown?.workshop?.pending;
      if (mode === 'game' && shown?.phase === 'placing' && pending?.source === 'stamp') {
        const stamp = pending.stamp;
        const reason = cardStampBlock(
          shown.relics,
          shown.cardStamps,
          id,
          stamp,
          shown.relicRanks?.[id],
        );
        body.append(el('p', 'item-description', CARD_STAMP_EFFECT[stamp]));
        const strike = button(
          reason ??
            `${edition ? 'Replace with' : 'Apply'} ${STAMPS[stamp].name} · ${money(pending.price)}`,
          'btn btn-primary',
          () => {
            if (command({ type: 'stampCard', relic: id }, 'place')) {
              modal.close();
              vitrine.pulse(id);
            }
          },
        );
        strike.disabled = Boolean(reason);
        body.append(strike);
      }
      const frameOf = shown?.relics.indexOf(id) ?? -1;
      if (
        mode === 'game' &&
        !shown?.daily &&
        playing === 'none' &&
        !busy &&
        frameOf >= 0 &&
        (shown?.relics.length ?? 0) > 1 &&
        (shown?.phase === 'aiming' || shown?.phase === 'workshop' || shown?.phase === 'placing')
      ) {
        // Where a card hangs decides which chips read it first: blue from the left, red from the
        // right. Drag it along the rail, or lift it here and tap the card to trade with.
        body.append(
          el(
            'p',
            'item-description',
            `Frame ${frameOf + 1} of ${shown!.relics.length} · Blue → · Red ←`,
          ),
        );
        const rearrange = button('Rearrange', 'btn gallery-rearrange', () => {
          modal.close();
          vitrine.lift(id);
        });
        rearrange.setAttribute(
          'aria-label',
          `Rearrange ${def.name}: tap another card to trade places`,
        );
        body.append(rearrange);
      }
      if (
        mode === 'game' &&
        playing === 'none' &&
        shown?.phase === 'workshop' &&
        shown.relics.includes(id)
      ) {
        const payout = money(relicSaleValue(id));
        const sell = button(`Sell · ${payout}`, 'btn btn-danger gallery-sell', () => {
          if (command({ type: 'sellRelic', relic: id }, 'buy')) modal.close();
        });
        sell.setAttribute('aria-label', `Sell ${def.name} for ${payout}`);
        body.append(sell);
      }
      const modal = modals.open({ title: def.name, className: 'modal-small', body });
    };
    if (hasSavantProfile(id)) {
      const held = document.createElement('span');
      held.className = 'gallery-plate leaf-frame leaf-preview kind-relic rarity-legendary';
      held.append(relicShopFace(id, edition));
      holdCard(held);
      const profile = savantProfile(id, held);
      profile.classList.add('modal-body', 'leaf-detail');
      inspect(profile);
      return;
    }
    const body = document.createElement('div');
    body.className = 'modal-body vitrine-inspect';
    const face = relicShopFace(id, edition);
    holdCard(face);
    stampRank(face, shown?.relicRanks?.[id] ?? 0);
    const copy = document.createElement('div');
    copy.className = 'vitrine-inspect-copy';
    const classification = document.createElement('span');
    classification.className = 'vitrine-inspect-style';
    classification.textContent = relicLabel(def);
    copy.append(classification);
    if (def.style || def.era) {
      const meta = document.createElement('div');
      meta.className = 'vitrine-inspect-meta';
      if (def.style) {
        const badge = document.createElement('span');
        badge.className = 'vitrine-inspect-style';
        badge.textContent = def.style;
        meta.append(badge);
      }
      if (def.era) {
        const era = document.createElement('span');
        era.className = 'vitrine-inspect-era';
        era.textContent = def.era;
        meta.append(era);
      }
      copy.append(meta);
    }
    const desc = document.createElement('p');
    desc.className = 'vitrine-inspect-desc item-description';
    desc.textContent = def.summary;
    copy.append(desc);
    body.append(face, copy);
    inspect(body);
  };
  const vitrine = createGalleryVitrine(
    cabinet,
    frame,
    (id) => {
      if (mode === 'mint' || modals.isOpen()) return;
      openVitrineCard(id);
    },
    {
      surface: document.getElementById('board')!,
      // Rearranging is free and never an undo step; core refuses it during a drop.
      move: (from, to) => command({ type: 'reorderGallery', from, to }, 'click'),
      announce: (text) => {
        status = text;
        render();
      },
    },
  );
  const band = createMobiusBand(cabinet, frame, makeDisc);
  const particles = createParticles();
  const board = document.getElementById('board')!;
  const boardStamp = mountBoardStamp(board);
  const steerRibbon = mountSteerRibbon(board);
  const ribbonHead = frame.toWorld(0, 0);
  /** Join the steering thumb to the PLONK, from the camera that just drew it. */
  function drawRibbon(camera: THREE.Camera, width: number, height: number): void {
    let found = false;
    discs.forEachFlying((chip) => {
      if (found) return;
      found = true;
      ribbonHead.copy(chip.position).project(camera);
    });
    if (!found || !steeringLive) return steerRibbon.hide();
    steerRibbon.draw(
      ((1 + ribbonHead.x) * width) / 2,
      ((1 - ribbonHead.y) * height) / 2,
      force / MAX_TILT,
    );
  }

  board.dataset.cabinet = cabinet.id;
  const launchLeft = frame.toWorld(meterX(cabinet, 0), cabinet.launchY, DISC_Z);
  const launchRight = frame.toWorld(meterX(cabinet, AIM.span), cabinet.launchY, DISC_Z);
  // End the guide at the red launch mouth, or the bin lip on single-ended cabinets.
  const redY = launchHeight(cabinet, 1);
  const binY = frame.toWorld(0, redY > cabinet.launchY ? redY : cabinet.binTop, DISC_Z).y;
  const projected = launchLeft.clone();
  let launchScreenY = 0;
  let screenPxPerUnit = 0;
  /**
   * How far (cabinet units) a launched PLONK falls in from just under the drop track before it
   * reaches the launch line: presentation only, so it is measured on screen each drop.
   */
  const leadInUnits = (): number => {
    if (prefs.reducedMotion || screenPxPerUnit <= 0) return 0;
    const track = document.querySelector<HTMLElement>('.hud-drop-slot .meter:not([hidden])');
    if (!track) return 0;
    const from = track.getBoundingClientRect().bottom + 6;
    // The track starts its plunge this far above the launch line (dropTracks' entry point).
    const entry = cabinet.launchY - ((cabinet.topBins ? cabinet.topBins.bottom : 0) - 26);
    return Math.max(0, Math.min(420, (launchScreenY - from) / screenPxPerUnit - entry));
  };
  let clearPaths: HTMLElement | null = null;
  function hidePaths() {
    clearPaths?.remove();
    clearPaths = null;
  }
  function showPaths(routes: readonly PathPoint[][], focus?: LandingFocus) {
    hidePaths();
    clearPaths = el('div', 'clear-paths');
    clearPaths.innerHTML = clearPathArt(
      cabinet,
      frame.top,
      frame.bottom - frame.top,
      routes,
      focus,
    );
    stage.renderer.domElement.after(clearPaths);
  }
  let shopPage: HTMLElement | null = null;
  const projectPage = boardPageProjection(
    frame.len(cabinet.railRight - cabinet.railLeft),
    frame.worldHeight,
    CASE_FRONT,
    fitShopPage,
  );
  let guideWidth = 0;
  let guideHeight = 0;
  const profiling = new URLSearchParams(window.location.search).has('perf');
  const stage = createStage(document.getElementById('stage')!, {
    measurePlay: () => !profiling && mode !== 'menu' && !tutDemo,
    cover() {
      if (tutDemo?.scene && !tutDemo.paused) return null;
      if (!paused && (playing === 'run' || playing === 'guide')) return null;
      return modals.current() ?? (mode === 'game' ? shopPage : null);
    },
    setQuality(quality) {
      view.setQuality(quality);
      looks.setQuality(quality);
      hopper.setLightGlass(quality === 'light');
    },
    isPaused: () => (tutDemo ? !tutDemo.scene || tutDemo.paused : paused),
    onReady: liftBootScreen,
    afterRender(camera, width, height, scores) {
      view.protectChips(camera, width, height, discs, scores);
      vitrine.letPass(discs, camera, width, height);
      if (!exhibitGlass.overlay.hidden) projectGlass(exhibitGlass.overlay, camera, width, height);
      if (!heatmap.overlay.hidden) projectGlass(heatmap.overlay, camera, width, height);
      if (!houseVisitors.overlay.hidden) projectGlass(houseVisitors.overlay, camera, width, height);
      if (clearPaths) projectGlass(clearPaths, camera, width, height);
      if (shopPage) projectPage(shopPage, camera, width, height);
      if (steerRibbon.held()) drawRibbon(camera, width, height);
      if (!meter && playing !== 'run') return;
      // The guide is parked during a drop. Re-measure only if the viewport changes.
      if (playing === 'run' && width === guideWidth && height === guideHeight) return;
      guideWidth = width;
      guideHeight = height;
      // Where the launch line and a point 100 units above it sit on screen, for the lead-in fall.
      launchScreenY = ((1 - projected.copy(launchLeft).project(camera).y) * height) / 2;
      projected
        .copy(launchLeft)
        .setY(launchLeft.y + frame.len(100))
        .project(camera);
      screenPxPerUnit = (launchScreenY - ((1 - projected.y) * height) / 2) / 100;
      const left = ((1 + projected.copy(launchLeft).project(camera).x) * width) / 2;
      const right = ((1 + projected.copy(launchRight).project(camera).x) * width) / 2;
      projected.lerpVectors(launchLeft, launchRight, meterAt / AIM.span).project(camera);
      const x = ((1 + projected.x) * width) / 2;
      launchScreenY = ((1 - projected.y) * height) / 2;
      projected
        .lerpVectors(launchLeft, launchRight, meterAt / AIM.span)
        .setY(binY)
        .project(camera);
      aim.positionGuide({
        left,
        right,
        at: meterAt,
        x,
        y: launchScreenY,
        binX: ((1 + projected.x) * width) / 2,
        binY: ((1 - projected.y) * height) / 2,
        bottomLaunch: redY > cabinet.launchY,
      });
    },
    fitTarget: board,
    // The board plus its lacquer caps and rail housings.
    fitWidth: frame.worldWidth,
    fitHeight: frame.worldHeight + 0.4,
    prefs,
  });
  // ?perf: frame timing and render switches for measuring on a real phone (loaded only then).
  if (profiling) {
    void import('../render/perfOverlay.ts').then(({ createPerfOverlay }) =>
      createPerfOverlay(stage, {
        describe: () =>
          `${settings.speed}× · steering ${settings.steering} · ${playing === 'none' ? 'idle' : playing}`,
      }),
    );
  }
  const discs = createDiscsView(
    frame,
    makeDisc,
    frame.len(drawnDiscRadius(cabinet)),
    prefs,
    particles,
    stage.seam,
  );
  const popups = createPopups(prefs);
  const motes = createMotes(prefs);
  const seal = createLandingSeal(cabinet, frame, view, prefs);
  stage.scene.add(seal.root);
  const histories = new Map<number, Journey>();
  // The receipt can outlive the stage. Release a recording when its last
  // journey leaves both the landed chips and the receipt.
  const recordings = new WeakMap<Journey, Recording>();
  let replayView: ReturnType<typeof createReplayView> | undefined;
  let print: PrintRecord | null = null;
  const playback = createPlayback(discs, cabinet, band.isRiding);
  /** Plays a newly placed part's example drop while the Workshop's board is otherwise idle. */
  const showcasePlayer = createPlayback(discs, cabinet, band.isRiding);
  const spotlight = createSpotlight(prefs);
  // The last PLONK's finale: a lighter dim round the chip, and gold on the catchers that win.
  const finaleDim = createSpotlight(prefs, { name: 'finale-dim', dim: 0.5, rim: 0, order: 900 });
  const winGlow = createWinGlow(
    frame.len((cabinet.railRight - cabinet.railLeft) / cabinet.bins.length),
    frame.len(cabinet.binBottom - cabinet.binTop),
    cabinet.bins.length,
    prefs,
  );
  const comboPaths = createComboPaths(
    pegs.map((peg) => view.pegPosition(peg.id)),
    frame.len(cabinet.pegRadius),
    prefs,
  );
  const comboLog = createComboLog();
  const daily = createDaily();
  const album = createAlbum(comboLog.list);
  function clearLanded() {
    boardCount?.finish();
    playback.clearResting();
    histories.clear();
    seal.clear();
    deposits.clear();
  }
  const flights = createFlights(discs, cabinet);
  const houseMarks = createHouseMarks(cabinet, pegs, frame);
  stage.scene.add(
    houseMarks.root,
    hopper.root,
    vitrine.root,
    motes.root,
    band.root,
    view.root,
    discs.root,
    particles.root,
    popups.root,
    spotlight.mesh,
    finaleDim.mesh,
    winGlow.mesh,
    comboPaths.mesh,
  );
  const looks = createLooks({
    stage,
    view,
    makeDisc,
    prefs,
    binWidth: frame.len((cabinet.railRight - cabinet.railLeft) / cabinet.bins.length),
  });
  const screen = mountScreenFlash(document.body, prefs);
  const director = createDirector({
    trackOf: (id) =>
      tutDemo
        ? tutDemo.player.trackOf(id)
        : (playback.trackOf(id) ?? flights.trackOf(id) ?? showcasePlayer.trackOf(id)),
    vitrine,
    cabinet,
    frame,
    view,
    discs,
    band,
    particles,
    popups,
    rig: stage.rig,
    seam: stage.seam,
    flash: (colour, from, strength) => screen.flash(colour, from, strength),
    speed: () => (playing === 'run' ? settings.speed : 1),
    prefs,
  });
  const sound = createSound(cabinet, prefs);
  const haptics = createHaptics(cabinet, prefs);

  // App state
  let mode: 'menu' | 'mint' | 'game' = 'menu';
  /** Bumped whenever the screen changes hands, so stale async steps do nothing. */
  let generation = 0;
  let shown: RunState | null = null;
  let tally: DropTally | null = null;
  /** The parts on the board when the playing drop launched, for naming who scored. */
  const liveGallery = liveCards(vitrine.readout, vitrine.pulse, playback.ledgerId);
  /** The gallery's lights and counts during a new card's example drop. */
  const showcaseCards = liveCards(vitrine.readout, vitrine.pulse, showcasePlayer.ledgerId);
  let watchKlein = false;
  const loopPegs = new Set<number>();
  const bankSources = new Map<number, number>();
  const temporaryBadges = new Set<number>();
  function routeCue(e: LedgerEvent) {
    if (e.kind === 'contact' && watchKlein && !e.passed && loopPegs.size < 4) {
      loopPegs.add(e.pegId);
      if (loopPegs.size === 4) {
        const first = loopPegs.values().next().value!;
        view.flashPeg(first, 1.4);
        view.flashPeg(e.pegId, 1.4);
        view.setInspect(first, [e.pegId], 0x75bde0);
      }
    }
    if (e.kind === 'split' && !e.sourceRelic && dropParts.get(e.pegId) === 'splitterPrism') {
      temporaryBadges.add(e.pegId);
      view.setPegMemory(e.pegId, 1);
    }
    if (
      e.kind === 'contact' ||
      e.kind === 'bin' ||
      e.kind === 'cross' ||
      e.kind === 'loopRelease'
    ) {
      const old = bankSources.get(e.discId);
      const left = e.kind === 'contact' ? (e.bankRemaining ?? 0) : 0;
      const next = e.kind === 'contact' && e.part === 'bankShot' && left > 0 ? e.pegId : old;
      if (old !== undefined && (next !== old || !left)) {
        view.setPegMemory(old, 0);
        bankSources.delete(e.discId);
      }
      if (next !== undefined && left) {
        bankSources.set(e.discId, next);
        temporaryBadges.add(next);
        view.setPegMemory(next, left);
      }
    }
  }
  let lastDrop: DropResult | undefined;
  let dropParts = new Map<number, PartId>();
  let contributions: RoundContributions | null = null;
  /** Why the last drop took points away, for its recap and for Run over. */
  let lossNote = '';
  let playing: Playing = 'none';
  let skipping = false;
  let paused = false;
  let busy = false;
  let audited: boolean | null = null;
  let dropRule: RoundRuleId | null = null;
  const liveTax = () => (playing === 'run' ? settlementTaxMilli(dropRule, audited === true) : null);
  let status = '';
  let openLastReceipt: (() => void) | null = null;
  let selectedSocket: number | null = null;
  let orientation: Facing | undefined;
  let demoWait = 0.6;
  let placementsKey = '';
  let extrasKey = '';
  let socketsKey = '';
  let stampsKey: string | null = null;
  let pauseModal: Modal | null = null;
  // A tab left open keeps running the version it loaded, so look for a newer one on the way back to it.
  const freshBuild = createFreshBuild(
    new Set(builtFiles(document.documentElement.outerHTML)),
    fetchThisPage,
    showUpdate,
  );
  const pauseUpdate = button('Update ready', 'btn btn-wide update-ready', takeUpdate);
  function showUpdate(): void {
    menu.setUpdate(freshBuild.ready);
    // Never in the middle of a drop.
    pauseUpdate.hidden = !freshBuild.ready || playing !== 'none' || busy;
  }
  function takeUpdate(): void {
    const kept = [controller.retrySave(), daily.retrySave()].every(Boolean);
    if (kept) window.location.reload();
    else announcer.toast('Your run is not saved yet. Try again in a moment.');
  }

  // The drop meter while a Contract is aiming. The marker's position is a pure function of how
  // long this drop's meter has been sweeping (core `meterPosition`); a launch uses the position
  // on screen, so the drop starts where the player saw the disc.
  let idleCount = 1;
  let critExtra = 1;
  let meter: Meter | null = null;
  let meterKey = '';
  let meterClock = 0;
  let meterAt = 0;
  let meterZone: MeterZoneKind | null = null;
  // The board also handles inspections and pans. Hold the visible marker until a board tap
  // is confirmed, and use that exact position even if a frame runs before its click.
  let boardPress: { pointer: number; at: number; held: boolean } | null = null;
  /** The drop playing (or last played) is a negadisc. */
  let nega = false;

  // Mint state on screen. Chips in the air by rack slot, with the brass each has banked.
  const airborne = new Map<number, { lane: number; brass: number; deadline: number }>();
  let manualSlot: number | null = null;
  let nextMintHitLabel = 0;
  /** Where each lane's chip last landed, for its brass popup. */
  const landingAt = new Map<number, THREE.Vector3>();
  let hopperWait = 0;
  let lastSlot = -1;
  let mintClock = 0;
  let mintSince = 0;
  const landed: { at: number; brass: number }[] = [];
  let shownLevel = 1;
  let contractLabel = '';
  /** Brass paid for time away, kept off the bank on screen until the player collects it. */
  let pendingAway = 0;
  let awayModal: Modal | null = null;
  let heartbeat = 0;

  // UI
  const app = document.getElementById('app')!;
  const overlays = document.getElementById('overlays')!;
  const modals = createModalHost(overlays);
  const zoomKey = 'boardZoom/v1';
  // Claim a lifted peg before zoom can interpret the same motion as a pan.
  const pegDrag = mountPegDrag(board, {
    source: (e) => {
      if (!canEditBoard()) return null;
      const id = tappedSpecialPeg(e);
      const source = installedPegs().find((p) => p.pegId === id);
      return source
        ? { type: 'editPeg', pegId: source.pegId, part: source.part, rank: source.rank ?? 0 }
        : null;
    },
    begin: beginPegMove,
    preview: previewPegMove,
    finish: finishPegMove,
  });
  const boardZoom = mountBoardZoom(
    board,
    readJson(zoomKey, { scale: 1 }).scale,
    (scale, x, y) => {
      // The viewport can stay unchanged during zoom or a pan. Reproject
      // the parked drop bar on the next frame as well as on rotation.
      guideWidth = 0;
      stage.setBoardView(scale, x, y);
    },
    (scale) => {
      writeText(zoomKey, JSON.stringify({ scale }));
    },
  );
  const announcer = mountAnnouncer(overlays);
  let inspectedPeg: number | null = null;
  let inspectPinned = false;
  const pegInspector = mountPegInspector(() => clearInspect());
  board.append(pegInspector.element);
  /** The close-up on a part just placed (app/pegShowcase.ts); null when none is on screen. */
  let showcase: ShowcaseTimeline | null = null;
  /**
   * The Shoppe page is projected onto the cabinet, so it waits until the camera is back out;
   * shown during the pull-back it would arrive cropped and shrinking.
   */
  let shoppeWaiting = false;
  const showcasePlate = mountPegShowcase(
    () => showcase?.next(),
    () => showcase?.replonk(),
  );
  board.append(showcasePlate.element);

  /** The board as it stands: the Mint's or the run's placements and Vane facings. */
  const boardNow = () => {
    const placed = mode === 'mint' ? mint.state().placements : shown ? shown.placements : [];
    return { placements: placementMap(placed), facing: facingMap(placed), placed };
  };
  /** Pegs a part on `sockets` reaches, judged after it replaces what is there (core/rules/links). */
  const previewOf = (sockets: readonly number[], part: PartId) => {
    const now = boardNow();
    const rank = now.placed.find((p) => p.pegId === sockets[0] && p.part === part)?.rank;
    return placementPreview(cabinet, now.placements, sockets, part, now.facing, rank);
  };
  /** Placement paths on the board: what the part in hand would combine with, or answer. */
  let combosReady: PathMark[] = [];
  /** The Collector and a pawned peg can break a pair, so a Contract judges the whole run. */
  const comboRun = () => (mode === 'game' ? (shown ?? undefined) : undefined);
  const readyMarks = (paths: readonly ComboPath[]): PathMark[] =>
    paths.map((p) => ({
      from: p.partner,
      to: p.socket,
      colour: PAIR_RULES[p.effect].color,
      style: 'ready',
    }));
  const answerMarks = (links: readonly HazardLink[]): PathMark[] =>
    links.map((l) => ({ from: l.target, to: l.socket, colour: GUARD_COLOR, style: 'ready' }));
  const openMarks = (paths: readonly ComboPath[]): PathMark[] =>
    paths.map((p) => ({
      from: p.socket,
      to: p.partner,
      colour: PAIR_RULES[p.effect].color,
      style: 'open',
    }));
  const pegTargets = (pegId: number, part: PartId | undefined): number[] =>
    part ? previewOf([pegId], part).links.map((link) => link.pegId) : [];
  function clearInspect(): void {
    if (inspectedPeg === null && !inspectPinned) return;
    inspectedPeg = null;
    inspectPinned = false;
    pegInspector.show(null);
    if (!placingItem()) view.setInspect(null);
  }

  function hazardSummary(hazard: HazardId, run: RunState | null): string {
    if (!run || (hazard !== 'rustPeg' && hazard !== 'leechPeg')) return HAZARDS[hazard].summary;
    const level = run.workshop?.nextRound ?? run.round;
    const factor =
      roundInfo(level, run.seed).boss === 'leechKing' ? BOSSES.leechKing.params.factor : 1;
    const percent = (hazardDrainMilli(level) * factor) / 10;
    const excess = (HAZARD_DRAIN.excessMilli * factor) / 10;
    const rust = hazard === 'rustPeg';
    const unit = rust ? 'PLONKS' : 'mult';
    const loss = rust
      ? -HAZARDS.rustPeg.params.chips * factor
      : formatMilli(-HAZARDS.leechPeg.params.multMilli * factor);
    const threshold = rust
      ? HAZARDS.rustPeg.params.threshold
      : formatMilli(HAZARDS.leechPeg.params.threshold);
    const levelLoss = percent ? ` + ${percent}% of all ${unit}` : '';
    return `Lose ${loss} ${unit}${levelLoss} + ${excess}% of ${unit} above ${threshold}.${rust ? ' Slows the bounce.' : ''}`;
  }

  function inspectPeg(pegId: number | null, pinned: boolean): void {
    if (pegId === null) {
      clearInspect();
      return;
    }
    const placements =
      mode === 'mint'
        ? placementMap(mint.state().placements)
        : shown
          ? placementMap(shown.placements)
          : new Map<number, PartId>();
    const stamps = shownStamps();
    const hazards =
      mode === 'game' && shown ? hazardMap(boardHazards(shown)) : new Map<number, HazardId>();
    const part = placements.get(pegId);
    const stamp = stamps.get(pegId);
    const hazard = !part ? hazards.get(pegId) : undefined;
    if (!part && !stamp && !hazard) {
      clearInspect();
      return;
    }
    inspectedPeg = pegId;
    inspectPinned = pinned;
    const mintRuns =
      mode === 'mint'
        ? mint.state().placements.find((p) => p.pegId === pegId)?.runsLeft
        : undefined;
    if (part) {
      const def = PARTS[part];
      const rank =
        (mode === 'mint' ? mint.state().placements : shown?.placements)?.find(
          (p) => p.pegId === pegId,
        )?.rank ?? 0;
      const tag =
        mintRuns !== undefined
          ? `${mintRuns} ${mintRuns === 1 ? 'use' : 'uses'}`
          : RARITY_LABEL[itemRarity('part', part)];
      const hex = PART_COLORS[part];
      pegInspector.show({
        icon: part,
        name: def.name,
        colour: css(hex),
        tag: rank ? tag + ' · ' + (rank === PLONK_RANK ? 'PLONKed' : 'Lv ' + rank) : tag,
        summary:
          def.summary +
          (mode === 'game' && shown ? ' ' + pegGuide(part, shown, lastDrop, pegId, rank) : '') +
          (mode === 'game' && shown?.boardMemory?.coats?.[pegId]
            ? ' Wet Paint · +' + shown.boardMemory.coats[pegId] / 10 + '% at landing.'
            : ''),
        ...(stamp
          ? { stamp, stampName: STAMPS[stamp].name, stampSummary: STAMPS[stamp].summary }
          : {}),
        pinned,
      });
      view.setInspect(pegId, pegTargets(pegId, part), hex);
    } else if (hazard) {
      const def = HAZARDS[hazard];
      const hex = HAZARD_COLORS[hazard];
      const summary = hazardSummary(hazard, shown);
      pegInspector.show({
        icon: hazard,
        name: def.name,
        colour: css(hex),
        tag: forecast ? 'Next level' : 'Hazard',
        summary,
        pinned,
      });
      view.setInspect(pegId, [], hex);
    } else if (stamp) {
      const def = STAMPS[stamp];
      const hex = STAMP_COLORS[stamp];
      pegInspector.show({
        name: `${def.name} Peg`,
        colour: css(hex),
        tag: 'Motif',
        summary: def.summary,
        stamp,
        stampName: def.name,
        pinned,
      });
      view.setInspect(pegId, [], hex);
    }
  }

  const openRelics = (relics: readonly RelicChip[]) =>
    modals.open({
      title: 'Relics',
      className: 'modal-small',
      body: relicListBody(relics, openVitrineCard),
    });

  const hud = mountHud(document.getElementById('hud-top')!, board, {
    onPause: () => openPause(),
    onToggleSpeed: cycleSpeed,
    onRelic: (relic) =>
      isExhibit(relic.id) || hasSavantProfile(relic.id)
        ? openVitrineCard(relic.id)
        : announcer.toast(el('span', 'item-description', `${relic.name}: ${relic.summary}`)),
    onRelics: openRelics,
  });
  const deposits = scoreFlight(hud.scoreTarget, prefs, ({ row, bin }) => {
    const p = projected.copy(view.binPosition(row, bin)).project(stage.camera);
    const rect = stage.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + ((1 + p.x) * rect.width) / 2,
      y: rect.top + ((1 - p.y) * rect.height) / 2,
    };
  });
  function mechanical(kind: 'latch' | 'detent' | 'lock' | 'forge') {
    sound.cue(kind);
    haptics.action(kind, prefs.reducedMotion);
  }
  const objective = mountBossPlate(cabinet);
  hud.dropSlot.before(objective.plate);
  const aim = mountAimBar(
    {
      onSelectChute: (i) => {
        if (mode === 'mint') selectMintChute(i);
      },
      onDropAction: () =>
        practice ? launchPractice() : mode === 'mint' ? launchMint() : dropAction(),
    },
    cabinet.chutes,
    makeDisc.trimCanvas,
  );
  let seeingBoard = false;
  const setupDock = el('section', 'setup-dock');
  setupDock.hidden = true;
  setupDock.tabIndex = -1;
  setupDock.setAttribute('aria-label', 'Board setup');
  const setupTitle = el('h2', 'setup-title', 'Board setup');
  const setupHint = el('p', 'setup-hint');
  const shopButton = button('Back to Shoppe', 'btn', () => {
    seeingBoard = false;
    render();
    workshop.panel.focus({ preventScroll: true });
  });
  function nextRound(): void {
    if (command({ type: 'leaveWorkshop' }, 'click')) {
      tally = START_TALLY;
      hud.showSource(null);
      announceRound();
    }
  }
  const setupNext = button('Enter level', 'btn btn-primary', nextRound);
  const setupActions = el('div', 'setup-actions');
  const moments = pegMoments();
  const heatmap = mountHeatmap(cabinet, frame.top, frame.bottom - frame.top, (mode, peg) => {
    const match = moments.find(mode, peg);
    if (!match) return false;
    showHistory(match.list, match.journey, { index: match.index, last: match.last });
    return true;
  });
  const testDrop = button('Test drop', 'btn', () => {
    if (shown?.workshop && seeingBoard) showTestDrop(modals, cabinet, shown);
  });
  const rackButton = button('', 'plonk-rack', openRack);
  rackButton.hidden = true;
  rackButton.setAttribute('aria-haspopup', 'dialog');
  // Let the meter keep the same center and width with or without a loaded PLONK.
  boardZoom.controls.prepend(rackButton);
  const setupRack = button('Rack', 'btn', openRack);
  function openRack() {
    const run = shown;
    if (!run || playing !== 'none' || guide || mode !== 'game') return;
    const copies = rackOf(run);
    const body = el('div', 'modal-body rack-options');
    const dialog = modals.open({
      title: 'PLONK rack · ' + copies.length + '/' + RACK_SIZE,
      body,
      className: 'modal-small',
    });
    body.append(
      el(
        'p',
        'rack-hint',
        'Choose one for the next drop. Dark launches save it. Ranks last this Contract.',
      ),
    );
    const choose = (disc: DiscId | null) => {
      if (command({ type: 'armDisc', disc }, 'click')) dialog.close();
    };
    for (const id of new Set(copies)) {
      const rank = designRanks(run)[id] ?? 0;
      const selected = run.loadedDisc === id;
      const count = copies.filter((c) => c === id).length;
      const tile = button('', 'rack-choice', () => choose(id));
      tile.setAttribute('aria-pressed', String(selected));
      const art = el('span', 'upgrade-plate');
      art.append(itemArt(id));
      stampRank(art, rank);
      const words = el('span', 'rack-details');
      words.append(
        el(
          'strong',
          '',
          DISCS[id].name + (count > 1 ? ' ×' + count : '') + (rank ? ' · Rank ' + rank : ''),
        ),
        el('span', '', discSummary(id, rank)),
      );
      if (rank) words.append(el('small', '', discRankHint(rank)));
      tile.append(art, words, el('b', '', selected ? 'Ready' : 'Use'));
      body.append(tile);
    }
    const hold = button('Standard · Save all specials', 'btn', () => choose(null));
    hold.setAttribute('aria-pressed', String(!run.loadedDisc));
    body.append(hold);
  }
  const tools = el('div', 'setup-tools');
  const deals = button('Deals', 'btn', () => {
    if (!shown?.workshop) return;
    const box = el('div', 'modal-body');
    const modal = modals.open({ title: 'Workshop deals', body: box, className: 'modal-small' });
    const hold = shown.exhibits?.hold;
    if (hold?.due === shown.workshop.nextRound && holdUnavailable(shown)) {
      box.append(
        el(
          'p',
          'card-insight',
          'Make room for ' + offerName(hold.offer) + ' or get your $1 back on exit.',
        ),
      );
    } else if (hold?.due === shown.workshop.nextRound) {
      box.append(
        button('Collect ' + offerName(hold.offer) + ' · $' + hold.price, 'btn btn-primary', () => {
          if (command({ type: 'collectHold' }, 'buy')) modal.close();
        }),
      );
    }
    for (const id of ['pawnShop', 'layaway'] as const)
      if (shown.relics.includes(id))
        box.append(
          button(RELICS[id].name, 'btn', () => {
            modal.close();
            openVitrineCard(id);
          }),
        );
  });
  tools.append(heatmap.toggle, testDrop, setupRack, deals);
  setupActions.append(shopButton, setupNext);
  const setupCaption = el('div', 'setup-caption');
  setupCaption.append(setupTitle, setupHint);
  const setupHead = el('div', 'setup-head');
  setupHead.append(setupCaption, heatmap.bar);
  setupDock.append(setupHead, tools, setupActions);
  const houseVisitors = mountHouseVisitors(
    board,
    cabinet,
    frame.top,
    frame.bottom - frame.top,
    modals,
    (offer) => command({ type: 'bid', offer }, 'buy'),
  );
  const exhibitGlass = mountExhibitGlass(cabinet, frame.top, frame.bottom - frame.top);
  let flight: DropFrame | undefined;
  const projectGlass = boardPageProjection(
    frame.len(cabinet.railRight - cabinet.railLeft),
    frame.worldHeight,
    DISC_Z,
  );
  function takeWorkshopCard(
    id: string | undefined,
    action: Extract<Command, { type: 'buyShopOffer' | 'buyRelic' | 'pickPack' }>,
  ): void {
    if (!isLedger(id)) {
      command(action, 'buy');
      return;
    }
    const run = shown;
    const body = el('div', 'modal-body');
    if (run && lastDrop)
      body.append(cardDiagram('rowLedger', { cab: cabinet, run, last: lastDrop }));
    for (const [axis, relic] of [
      ['row', 'rowLedger'],
      ['column', 'columnLedger'],
    ] as const) {
      const choice = button(RELICS[relic].name, 'btn', () => {
        modal.close();
        if (shown === run) command({ ...action, ledgerAxis: axis }, 'buy');
      });
      body.append(choice, el('p', 'item-description', RELICS[relic].summary));
      if (run) body.append(el('p', 'card-insight', galleryGuide(relic, cabinet, run, lastDrop)));
    }
    const modal = modals.open({ title: 'Choose a ledger', body, className: 'modal-small' });
  }
  const workshop = mountWorkshop(modals, {
    onPrizes() {
      const run = shown;
      if (!run?.workshop) return;
      showPrizes(
        modals,
        run,
        (cmd) => command(cmd, 'click'),
        openRunCardUpgrades,
        (offer, pick) => comparePegs(modals, cabinet, run, contributions, offer, pick),
        hoverSocket,
      );
    },
    onStats() {
      if (shown) showPegStats(modals, cabinet, shown, contributions);
    },
    onCompare(card, pick) {
      if (shown)
        comparePegs(
          modals,
          cabinet,
          shown,
          contributions,
          {
            id: card.id as PartId,
            price: card.price,
            ...(card.edition && { edition: card.edition }),
          },
          pick,
        );
    },
    onTrialSocket(id) {
      if (shown?.phase === 'placing') hoverSocket(id);
    },
    onDelivery: async () => {
      const run = shown;
      if (!run || !canTradeDraft(run)) return;
      try {
        const error = mint.refresh();
        if (error) throw Error(error);
        const pick = await chooseInvention(modals, mint.state(), run, true);
        if (!pick || shown !== run) return;
        shown = controller.deliver(pick);
        sound.cue('place');
        render();
      } catch (e) {
        announcer.toast(e instanceof Error ? e.message : 'Could not collect the delivery.');
      }
    },
    onPreview(id, price) {
      if (shown) showRelicPreview(modals, cabinet, shown, id, price);
    },
    onDraft: (index) => command({ type: 'pickDraft', index }, 'click'),
    onPack: (pack) => command({ type: 'buyPack', pack }, 'buy'),
    onPickPack: (pack, index) =>
      takeWorkshopCard(shown?.workshop?.packs?.[pack]?.cards[index], {
        type: 'pickPack',
        pack,
        index,
      }),
    onSkipPack: (pack) => command({ type: 'skipPack', pack }, 'click'),
    onShop: (index) => {
      const w = shown?.workshop;
      if (!w) return;
      if (w.shopOffers) {
        const offer = w.shopOffers[index];
        if (offer?.kind === 'relic') {
          takeWorkshopCard(offer.relic, { type: 'buyShopOffer', index });
          return;
        }
        const cue = offer?.kind === 'disc' ? 'buy' : 'click';
        command({ type: 'buyShopOffer', index }, cue);
        return;
      }
      // Legacy save fallback: relics, part, stamps, discs.
      const relics = w.shopRelics.length;
      const stamps = w.shopStamps?.length ?? 0;
      if (index < relics) takeWorkshopCard(w.shopRelics[index], { type: 'buyRelic', index });
      else if (index === relics) command({ type: 'buyPart' }, 'click');
      else if (index < relics + 1 + stamps)
        command({ type: 'buyStamp', index: index - relics - 1 }, 'click');
      else {
        const disc = DISC_IDS[index - relics - 1 - stamps];
        if (disc) command({ type: 'buyDisc', disc }, 'buy');
      }
    },
    onReroll: () => {
      if (command({ type: 'reroll' }, 'shuffle')) haptics.cards('shuffle');
    },
    onCardUpgrades: () => openRunCardUpgrades(),
    onFlip: () => {
      sound.unlock();
      sound.cue('flip');
    },
    onCard: (moment, card) => {
      if (moment === 'inspect') return;
      sound.cue(card.kind === 'relic' ? 'lock' : 'flip');
      haptics.cards('land');
    },
    onUndo: () => command({ type: 'undo' }, 'click'),
    onStart: nextRound,
    onSetup: () => {
      seeingBoard = true;
      render();
      shopButton.focus({ preventScroll: true });
    },
    onSelectSocket: (pegId) => hoverSocket(pegId),
    onRotatePreview: () => {
      if (selectedSocket === null) return;
      orientation = turnFacing(orientation ?? defaultFacing(cabinet, pegs[selectedSocket]!));
      hoverSocket(selectedSocket);
    },
    onPlaceSelected: () => {
      if (selectedSocket !== null) void tryPlace(selectedSocket);
    },
    onCancelPlacement: () => {
      if (mode === 'mint') cancelMintPlacement();
      else command({ type: 'cancelPlacement' }, 'click');
    },
  });
  const bottom = document.getElementById('hud-bottom')!;
  bottom.append(aim.element, setupDock, workshop.placeBar);
  app.append(workshop.panel);

  const mintView = mountMint({
    onMenu: openMintPause,
    onCardUpgrades: () => openMintPegUpgrades(),
    onBuyChip: () => mintCommand({ type: 'buyChip' }, 'buy'),
    onQueue: (slot) => mintCommand({ type: 'queueChip', slot, now: Date.now() }, 'click'),
    onMerge: mergeChips,
    onMove: (from, to) => {
      if (!airborne.has(from) && !airborne.has(to))
        mintCommand({ type: 'move', from, to }, 'click');
    },
    onUpgrade: (id) => mintCommand({ type: UPGRADE_COMMANDS[id] }, 'buy'),
    onContract: () => openContracts(),
    onSealShop: () => openSealShop(),
  });
  document.getElementById('hud-top')!.append(mintView.top);
  bottom.append(mintView.bottom);

  const menu = mountMenu(app, {
    onEnter: playFromTitle,
    onDaily: () => {
      if (titleReady()) openDaily();
    },
    onNewGame: () => {
      if (titleReady()) openContracts();
    },
    onUpdate: takeUpdate,
    onPlace: turnTitleTo,
  });
  let guide: ReturnType<typeof mountRunGuide> | null = null;
  let leavingTitle = false;
  let tutDemo: {
    scene: LiveDemoScene | null;
    player: ReturnType<typeof createPlayback>;
    windowFor: typeof import('./cardDemos.ts').demoWindow;
    loopAt: number;
    amount: number;
    paused: boolean;
    loopWait: number;
    handle: TutorialBookHandle | null;
  } | null = null;
  let practice: RunState | null = null;
  let titleGallery: RelicId[] = [];
  let titlePlace: TitlePlace = 'plonk';
  const titleTurn = createTitleTurn();
  const titleReady = () => mode === 'menu' && !guide && !leavingTitle && !modals.isOpen();
  /** Someone who has not played yet is taught PLÖNK before the other places. */
  const placesOpen = () => tutorialSeen() || !!controller.savedRun();
  mountTitleSwipe({
    ready: () => titleReady() && placesOpen(),
    onDrag(share) {
      if (!prefs.reducedMotion) titleTurn.drag(share);
      swipeShare = share;
    },
    onRelease(speed) {
      if (!prefs.reducedMotion) {
        if (titleTurn.release(speed)) sound.cue('flip');
      } else if (Math.abs(swipeShare) > 0.15) swapTitle(swipeShare < 0 ? 1 : -1);
    },
  });
  let swipeShare = 0;

  // Rendering the DOM from state
  let mintPendingPack: { readonly index: number; readonly part: PartId } | null = null;
  const cancelMintPlacement = (): void => {
    if (!mintPendingPack) return;
    mintPendingPack = null;
    selectedSocket = null;
    view.setHover([], null);
    sound.cue('click');
    render();
  };
  /** What is waiting for a peg: a part (Mint or workshop) or a stamp (workshop). */
  type Placing =
    | { readonly part: PartId; readonly stamp?: undefined }
    | { readonly part?: undefined; readonly stamp: StampId };
  const placingItem = (): Placing | null => {
    if (mode === 'mint') return mintPendingPack ? { part: mintPendingPack.part } : null;
    const pending = shown?.phase === 'placing' ? shown.workshop?.pending : null;
    if (!pending) return null;
    return pending.source === 'stamp' ? { stamp: pending.stamp } : { part: pending.part };
  };
  /** Pegs the item would take if placed on `pegId`; a stamp takes any one peg. */
  const socketsOf = (item: Placing, pegId: number): number[] | null =>
    item.part
      ? socketsFor(cabinet, item.part, pegId)
      : item.stamp !== 'nonEuclidean' && pegs[pegId]
        ? [pegId]
        : null;
  const candidatesOf = (item: Placing): number[] =>
    item.part
      ? candidateSockets(cabinet, item.part)
      : item.stamp === 'nonEuclidean'
        ? []
        : pegs.map((peg) => peg.id);
  const shownStamps = (): Map<number, StampId> =>
    mode === 'game' && shown ? stampMap(shown.stamps) : new Map();

  let memoryKey = '';
  /** A new game's special pegs arriving one by one after the plain board (see revealParts). */
  let partReveal: {
    readonly shown: Set<number>;
    /** Seat every peg still waiting, now. */
    hurry(): void;
  } | null = null;
  // Only See board, placement mode and a new peg's close-up show a forecast. It never becomes
  // saved run state.
  let forecast: ReturnType<typeof forecastFor> = null;
  let quotaOpen = false;
  /** A new peg's close-up is up, or the camera is still coming back from it. */
  let showingPart = false;
  /** Hazards just answered that still look live: the light from the new peg hasn't arrived. */
  const arming = new Set<number>();
  function settleHazards(): void {
    if (!arming.size) return;
    arming.clear();
    syncBoard();
  }
  /** A boss entrance's hazards that have slammed in so far; null shows them all. */
  let hazardReveal: Set<number> | null = null;
  const boardHazards = (run: RunState) =>
    quotaOpen
      ? []
      : hazardReveal
        ? run.hazards.filter((h) => hazardReveal!.has(h.pegId))
        : (forecast?.hazards ?? run.hazards);
  // Test the actual placement command without committing it, including paired sockets.
  function forecastFor(run: RunState) {
    if (!run.workshop || (!seeingBoard && !showingPart && run.phase !== 'placing')) return null;
    const board =
      run.phase === 'placing' && selectedSocket !== null && placingItem()?.part
        ? step(run, { type: 'place', pegId: selectedSocket }).state
        : run;
    const plan = planHazards(
      run.workshop.nextRound,
      cabinet,
      board.placements,
      termsOf(run.rung).hazardsEarly,
    );
    const { active, ranks } = activeBoard(cabinet, board);
    const hazards = hazardMap(plan.hazards);
    return {
      ...plan,
      guards: hazardGuards(cabinet, active, hazards, ranks),
      calms: hazardCalms(cabinet, active, hazards, ranks),
    };
  }
  function penaltyLabel(h: HazardPlacement): string {
    const peg = pegs[h.pegId]!;
    return `${HAZARDS[h.hazard].name} · Row ${peg.row + 1}, peg ${peg.col + 1}`;
  }
  let liveJackpots: Record<number, number> = {};
  let liveLit: number[] = [];

  function catcherShift(run: RunState): number {
    const choice =
      run.relics.includes('carousel') && launchPreview(run, cabinet).relics.includes('carousel')
        ? run.exhibits?.choices?.carousel?.[0]
        : 0;
    return choice === 2 ? -1 : (choice ?? 0);
  }
  const catchersSwapped = (run: RunState): boolean =>
    !run.workshop &&
    visitorFor(run.seed, run.round) === 'illusionist' &&
    !!encounter(run, cabinet).swapped;

  // Live jackpots and lit columns can change every tick. They never change the installed pegs.
  function syncSlabs(run: RunState | null): void {
    const memory = run?.boardMemory;
    const flags = run?.relics ?? [];
    const last = memory?.lastSlab;
    const target =
      flags.includes('lookingGlass') && last != null ? 2 * cabinet.bins.length - 1 - last : null;
    const lit = flags.includes('fullHouse')
      ? playing === 'run'
        ? liveLit
        : (memory?.lit ?? [])
      : [];
    const columns = run && isHardClosing(run) ? (run.closingColumns ?? []) : null;
    const pots = playing === 'run' ? liveJackpots : (memory?.jackpots ?? {});
    const swapped = !!run && catchersSwapped(run);
    const centers =
      playing === 'run'
        ? liveGallery.galtonCharge()
        : run &&
            flags.includes('savantGalton') &&
            launchPreview(run, cabinet).relics.includes('savantGalton')
          ? (run.galtonCenterChips ?? 0)
          : 0;
    view.setSlabs(target, lit, columns, centers);
    view.setJackpots(pots, swapped, run ? catcherShift(run) : 0);
  }
  const syncBoard = (): void => {
    const placements =
      mode === 'mint'
        ? placementMap(mint.state().placements)
        : mode === 'menu' || !shown
          ? guide
            ? walkthroughPegs
            : titlePegs()
          : placementMap(
              partReveal
                ? shown.placements.filter((p) => partReveal!.shown.has(p.pegId))
                : shown.placements.filter((p) => p.pegId !== shown?.exhibits?.pawn),
            );
    const ranked =
      mode === 'mint' ? mint.state().placements : mode === 'game' ? shown?.placements : undefined;

    const ranks = new Map(ranked?.filter((p) => p.rank).map((p) => [p.pegId, p.rank!]));
    const visitor = mode === 'game' && shown && !guide ? encounter(shown, cabinet) : undefined;
    const taken = visitor?.taken ?? [];
    const key = [...placements].join(';') + ':' + [...ranks].join(';') + ':' + taken.join(',');
    if (key !== placementsKey) {
      placementsKey = key;
      view.setPlacements(placements, ranks, taken);
    }
    // Vane Magnet facings (Mint and Contract) and this round's hazards (Contract only).
    const run = mode === 'game' ? shown : null;
    const facing =
      mode === 'mint'
        ? facingMap(mint.state().placements)
        : run
          ? facingMap(run.placements)
          : new Map();
    forecast = run ? forecastFor(run) : null;
    const hazards = run ? hazardMap(boardHazards(run)) : new Map<number, HazardId>();
    const reversed =
      !(playing === 'run' && nega) &&
      !!run?.relics.some((r, i) => r === 'turnabout' && !visitor?.covered.includes(i));
    const answered = forecast ? [...forecast.guards, ...forecast.calms].join(';') : '';
    const extras = `${key}|${[...facing].join(';')}|${[...hazards].join(';')}|${reversed}|${answered}|${[...arming].join(',')}`;
    if (extras !== extrasKey) {
      extrasKey = extras;
      view.setFacing(facing);
      const active = new Map(placements);
      for (const id of taken) active.delete(id);
      const guards = new Map(forecast?.guards ?? hazardGuards(cabinet, active, hazards, ranks));
      const calms = reversed
        ? new Map<number, number>()
        : new Map(forecast?.calms ?? hazardCalms(cabinet, active, hazards, ranks));
      for (const id of arming) {
        guards.delete(id);
        calms.delete(id);
      }
      view.setHazards(hazards, guards, reversed, calms);
      houseMarks.set(hazards, guards, reversed, calms);
      houseMarks.reset(run?.boardMemory?.hazardStacks);
    }
    const memory = run?.boardMemory;
    const charges = mode === 'mint' ? mint.state().pegCarry?.pegs : memory?.pegs;
    if (playing !== 'run') houseMarks.reset(memory?.hazardStacks);
    const nextMemory = key + '|' + run?.roundsCleared + '|' + JSON.stringify(charges);
    if (nextMemory !== memoryKey || playing !== 'run') {
      // A live hit owns its badge until playback ends.
      for (const [id, part] of placements)
        view.setPegMemory(
          id,
          part === 'scalingCore' ? (run?.roundsCleared ?? 0) : (charges?.[id] ?? 0),
        );
      memoryKey = nextMemory;
    }
    syncSlabs(run);
    // Stamps sit on the pegs whatever parts come and go.
    const stamps = shownStamps();
    const stampKey = [...stamps].join(';');
    if (stampKey !== stampsKey) {
      stampsKey = stampKey;
      view.setStamps(stamps);
    }
    const item = placingItem();
    const nextSockets = item ? `${item.part ?? item.stamp}|${key}|${stampKey}` : '';
    if (nextSockets !== socketsKey) {
      socketsKey = nextSockets;
      // Gold rings mark what placing there replaces: a part, or for a stamp the old stamp.
      view.setSockets(
        !item
          ? null
          : item.part
            ? withHeat(socketMarks(cabinet, item.part, placements), contributions?.pegHits)
            : candidatesOf(item).map((pegId) => ({ pegId, occupied: stamps.has(pegId) })),
      );
      combosReady = item?.part
        ? [
            ...readyMarks(readyCombos(cabinet, placements, item.part, comboRun())),
            ...(run
              ? answerMarks(readyHazardLinks(cabinet, run, item.part, new Set(candidatesOf(item))))
              : []),
          ]
        : [];
      if (item || !showcase) comboPaths.mark(combosReady);
      if (!item) {
        selectedSocket = null;
        orientation = undefined;
        view.setHover([], null);
        view.setFieldPreview(null);
        if (inspectedPeg === null) view.setInspect(null);
      } else {
        clearInspect();
      }
    }
    if (mode === 'menu' || playing !== 'none') clearInspect();
    const aiming =
      mode === 'game' && shown?.phase === 'aiming' && playing === 'none' && !busy && !partReveal
        ? shown
        : null;
    syncMeter(practice ?? aiming);
    if (!meter) {
      view.setIdleZone(null);
      view.setIdleCount(1);
    }
    hopper.root.visible = mode === 'mint' && !mintPendingPack;
    // Six empty frames are dead space over the board, so a run hides them while aiming until it
    // owns a relic. A height-bound board grows into the freed space; a width-bound one (a
    // portrait phone) moves up under the drop bar. The Workshop and peg placement keep them:
    // that is where relics are bought and arranged.
    vitrine.root.visible =
      (mode === 'menu' && !guide) ||
      (mode === 'game' &&
        ((shown?.phase === 'aiming' && shown.relics.length > 0) ||
          shown?.phase === 'workshop' ||
          shown?.phase === 'placing'));
    vitrine.setRelics(
      mode === 'menu' ? titleGallery : (shown?.relics ?? []),
      mode === 'game' ? shown?.cardStamps : undefined,
      mode === 'game' ? shown?.relicRanks : undefined,
    );
    // Both live drops and previews lock the gallery.
    vitrine.setArrangeable(
      mode === 'game' &&
        !shown?.daily &&
        !showcase &&
        !shoppeWaiting &&
        playing === 'none' &&
        !busy &&
        (shown?.phase === 'aiming' || shown?.phase === 'workshop' || shown?.phase === 'placing'),
    );
    stage.setHeadroom(hopper.root.visible || vitrine.root.visible ? HOPPER_HEIGHT : 0);
    // On a phone the run's board fills the width and rests above the bottom buttons.
    // Placing a peg zooms in from the smaller fit, so the edge sockets stay on screen.
    stage.setTopAligned(
      mode === 'game' && shown?.phase !== 'workshop' && shown?.phase !== 'placing',
    );
    view.showMintChute(hopper.root.visible);
    if (mode === 'mint') {
      view.setSelectedChute(mint.state().chute);
      view.setIdleDiscVisible(false);
    } else {
      if (!meter) {
        view.setIdleFinish(undefined);
        if (mode === 'menu' && playing === 'none') view.setSelectedChute(guide ? 0 : 2);
      }
      view.setIdleDiscVisible(playing === 'none' && (mode === 'menu' || aiming !== null));
    }
    board.classList.toggle('is-picking', item !== null);
    board.classList.toggle('is-tappable', mode === 'mint');
    // A Contract's board takes taps between drops (stop the meter, turn a magnet) and in the
    // workshop (turn a magnet).
    board.classList.toggle(
      'is-live',
      mode === 'game' && (shown?.phase === 'aiming' || shown?.phase === 'workshop'),
    );
  };

  /** Lay out the meter for the Contract's next drop, or hide it (null: not aiming). */
  function syncMeter(run: RunState | null): void {
    const key = run ? `${run.seed}:${run.round}:${run.dropIndex}:${run.relics.join()}` : '';
    if (key !== meterKey) {
      boardPress = null;
      meterKey = key;
      meter = run ? meterFor(run) : null;
      if (run) {
        const preview = launchPreview(run, cabinet);
        idleCount = discsForDrop({ ...run, relics: preview.relics }) + preview.extra;
        critExtra = preview.critExtra;
      }
      meterClock = 0;
      view.setMeter(meter?.zones ?? null);
    }
    tickMeter(0);
  }

  /** Sweep the marker on by `ms` and show the drop a launch would make there. */
  function tickMeter(ms: number): void {
    const aiming = practice ?? shown;
    if (!meter || !aiming) return;
    meterClock += ms;
    meterAt = meterPosition(meterClock, meter.sweepMs);
    meterZone = zoneAt(meter, meterAt);
    view.setMeterPosition(meterAt);
    view.setIdleZone(meterZone);
    view.setIdleFinish(
      meterZone === 'red' || meterZone === 'void'
        ? NEGA_FINISH
        : aiming.loadedDisc
          ? specialFinish(aiming.loadedDisc)
          : undefined,
    );
    view.setIdleCount(idleCount + (meterZone === 'crit' ? critExtra : 0));
    aim.setZone(meterZone);
  }

  /** Rail flips so far in this drop. The sky shows its red side while the count is odd. */
  let crossings = 0;
  function restSky(): void {
    crossings = 0;
    stage.untwistSky();
  }
  function setCabinetScene(
    backdrop: 'game' | 'mint',
    level: number,
    roundStage?: RunState['stage'],
  ): void {
    stage.setBackdrop(backdrop, level);
    looks.setScene(backdrop, level);
    view.setFinish(level, roundStage);
    vitrine.setFinish(level);
  }

  function render(): void {
    if (!canEditBoard()) pegDrag.cancel();
    editPegs.hidden = !editablePhase() || !installedPegs().length;
    document.body.classList.toggle('plonk-in-flight', mode === 'game' && playing === 'run');
    syncBoard();
    if (mode === 'game' && shown)
      looks.setRound(shown.dropsLeft, stageDrops(shown), shown.roundScore, runQuota(shown));
    else looks.setRound(0, 0, 0, 0);
    const visit =
      mode === 'game' &&
      shown &&
      !guide &&
      (shown.phase === 'aiming' || (shown.phase === 'workshop' && seeingBoard))
        ? encounter(shown, cabinet)
        : null;
    // The same exposed cards shape the marker, flying discs and banked chips.
    const equipped =
      mode === 'game' && !guide && shown
        ? shown.relics.filter((_, i) => shown?.workshop || !visit?.covered.includes(i))
        : [];
    makeDisc.setRelics(equipped);
    discs.setScale(discRadiusMilli(equipped, shown?.relicRanks) / 1000);
    // The title screen shares the Mint's bright window and starting brass hardware.
    const level = mode === 'game' && shown ? (shown.workshop?.nextRound ?? shown.round) : 1;
    // Each place on the title has its own sky: golden hour for brass, a clouded gallery for cards.
    const away = mode === 'menu' && !guide && titlePlace !== 'plonk';
    setCabinetScene(
      guide || mode === 'game' || away ? 'game' : 'mint',
      away ? (titlePlace === 'mint' ? 7 : 6) : level,
      mode === 'game' && !guide && !shown?.workshop ? shown?.stage : 1,
    );
    stage.setFrameScale(mode === 'menu' && !guide ? TITLE_BOARD_SCALE : 1);
    app.dataset.screen = mode;
    if (mode !== 'menu' || guide) endTurn();
    const betweenRounds = mode === 'game' && playing !== 'run' && shown?.phase === 'workshop';
    if (!betweenRounds) seeingBoard = false;
    const setup = betweenRounds && seeingBoard;
    const rackCount = shown && mode === 'game' && !guide ? rackOf(shown).length : 0;
    rackButton.hidden = !rackCount || shown?.phase !== 'aiming' || playing === 'run';
    setupRack.hidden = !setup || !rackCount;
    if (rackCount && shown) {
      const ready = shown.loadedDisc;
      const label = ready ? DISCS[ready].name : 'Rack';
      rackButton.classList.toggle('is-armed', !!ready);
      rackButton.textContent = ready ? DISCS[ready].symbol + ' Ready' : 'Rack ' + rackCount;
      rackButton.setAttribute(
        'aria-label',
        'PLONK rack, ' +
          rackCount +
          ' of ' +
          RACK_SIZE +
          (ready ? ', ' + label + ' ready' : ', standard'),
      );
      rackButton.title = label;
      setupRack.textContent = 'Rack ' + rackCount;
    }
    deals.hidden =
      !setup ||
      !(shown?.exhibits?.hold || shown?.relics.some((id) => id === 'pawnShop' || id === 'layaway'));
    deals.textContent =
      shown?.exhibits?.hold?.due === shown?.workshop?.nextRound && shown?.exhibits?.hold
        ? 'Collect · $' + shown.exhibits.hold.price
        : 'Deals';
    const active = mode === 'game' && shown && (shown.phase === 'aiming' || setup) ? shown : null;
    houseVisitors.show(active, visit, playing === 'run');
    exhibitGlass.show(active, equipped, playing === 'run' ? flight : undefined);
    view.setPhased(
      active && equipped.includes('vanishingPoint')
        ? (activeChoices(active, cabinet).vanishingPoint ?? [])
        : [],
    );
    objective.show(!guide && !setup && !busy ? active : null);
    vitrine.setCovered(!setup && visit ? visit.covered : []);
    if (playing === 'none' && active) liveGallery.reset(active, equipped);

    // A new peg's showcase holds the Shoppe back until the camera has moved out again.
    const shopOpen = betweenRounds && !seeingBoard && !showcase && !shoppeWaiting;
    workshop.panel.hidden = !shopOpen;
    shopPage = shopOpen ? workshop.panel : null;
    if (shopOpen) stage.invalidate();
    const placingPart =
      mode === 'game' && shown?.phase === 'placing' && shown.workshop?.pending?.source !== 'stamp';
    boardZoom.show(
      mode !== 'menu' &&
        !shopOpen &&
        !(mode === 'game' && shown?.phase === 'placing' && !placingPart),
      placingPart,
    );
    const zoomHost = setup ? setupHead : board;
    if (boardZoom.controls.parentElement !== zoomHost) zoomHost.append(boardZoom.controls);
    setupDock.hidden = !setup;
    heatmap.update(!!setup, contributions);
    const leaders = setup
      ? Object.entries(contributions?.pegPoints ?? {})
          .filter(([id, points]) => pegs[Number(id)] && points > 0)
          .sort(([a, x], [b, y]) => y - x || Number(a) - Number(b))
          .slice(0, 3)
          .map(([id]) => Number(id))
      : placingPart && placingItem()?.part
        ? busiestOpen(
            socketMarks(cabinet, placingItem()!.part!, placementMap(shown!.placements)),
            contributions?.pegHits,
          )
        : [];
    view.setTopPegs(leaders);
    if (setup) {
      const next = shown!.workshop!.nextRound;
      const penalty = forecast?.addition;
      setupNext.textContent = `Enter level ${next}`;
      setupTitle.textContent = penalty
        ? `New · ${penaltyLabel(penalty)}`
        : `Level ${next} · ${forecast?.hazards.length ?? 0} hazards`;
      setupHint.textContent = 'Drag pegs · Tap hazards';
    }
    // In a Contract, the sleek drop meter docks directly beneath Chips × Mult = Payout inside
    // the condensed top Glass Bridge. In the Mint, the 3D hopper's numbered slots on the cabinet
    // are tapped directly instead of showing a duplicate 1–6 bar.
    const dock = practice && guide ? guide.rail : hud.dropSlot;
    if (aim.element.parentElement !== dock) {
      dock.append(aim.element);
    }
    if (mode === 'mint') {
      renderMint();
      return;
    }
    const run = shown;
    if (mode === 'menu' || !run) {
      app.dataset.phase = 'menu';
      document.body.dataset.phase = 'menu';
      return;
    }
    const phase = playing === 'run' ? 'aiming' : run.phase;
    app.dataset.phase = betweenRounds ? 'setup' : phase;
    document.body.dataset.phase = app.dataset.phase;
    updateHud(run);
    aim.element.hidden = phase === 'workshop' || phase === 'placing';
    workshop.placeBar.hidden = phase !== 'placing';
    if (run.workshop && (shopOpen || phase === 'placing')) {
      const model = workshopModel(
        cabinet,
        run,
        placementMap(run.placements),
        selectedSocket,
        lastDrop,
      );
      if (model.placing)
        workshop.updatePlacing({
          ...model.placing,
          canRotate: model.placing.id === 'vaneMagnet' && selectedSocket !== null,
          ...(selectedSocket !== null && status ? { hint: status } : {}),
        });
      else
        workshop.update(
          model,
          canTradeDraft(run) &&
            inventionsFor(mint.state(), run.cabinetId, run.mintOpening).length > 0,
        );
    }
    const preview = launchPreview(run, cabinet);
    aim.update({
      chute: 0,
      chutes: cabinet.chutes,
      meter: meterFor(run).zones,
      launchCount: idleCount,
      critExtra: preview.critExtra,
      redLaunch: preview.red,
      ...(preview.ghostAt === undefined ? {} : { ghostAt: preview.ghostAt }),
      action:
        playing === 'run'
          ? 'skip'
          : run.phase === 'aiming' && !busy && !partReveal && playing === 'none'
            ? 'drop'
            : 'wait',
      twin: run.phase === 'aiming' && idleCount >= 2,
    });
  }

  function updateHud(run: RunState): void {
    hud.update(
      hudModel({
        run,
        tally,
        nega,
        audited,
        liveTaxMilli: liveTax(),
        speed: settings.speed,
        status,
      }),
    );
  }

  // Commands
  /** Run a command, show the result and play a cue. False if it was refused. */
  function command(cmd: Command, cue: 'click' | 'buy' | 'place' | 'shuffle' | null): boolean {
    if (mode !== 'game' || playing === 'run' || showcase) return false;
    // Commands act on the saved run. The daily board is the same for everyone and takes none.
    if (shown?.daily) return false;
    sound.unlock();
    const had = shown?.relics ?? [];
    const result = controller.dispatch(cmd);
    if (result.rejected) {
      sound.cue('deny');
      announcer.toast(result.rejected);
      return false;
    }
    shown = result.state;
    if (cmd.type === 'upgradePart' || cmd.type === 'upgradeCard') mechanical('forge');
    else if (cue) sound.cue(cue);
    if (shown.phase === 'placing' && selectedSocket === null) status = '';
    // announceRound hides the new penalties before the first board sync.
    if (cmd.type !== 'leaveWorkshop') render();
    const taken = TAKES_CARD.has(cmd.type)
      ? shown.relics.find((id) => !had.includes(id))
      : undefined;
    if (taken) {
      // After the caller tidies up: a Savant claim closes its dialog once this returns.
      const run = shown;
      queueMicrotask(() => {
        if (shown === run && !modals.isOpen()) startRelicShowcase(taken);
      });
    }
    return true;
  }

  // Drops
  let countersDirty = false;
  let slabsDirty = false;
  let ruleDirty = false;
  type Cue = { chip: SourceChip; priority: number; impact: number; multiplies: boolean };
  let pendingCue: Cue | null = null;
  let shownPriority = 0;
  let holdUntil = 0;
  /** The goal this drop could still reach, or null once met or on a drop that subtracts. */
  let goalAhead: number | null = null;
  const GOAL_AT = frame.toWorld(0, cabinet.launchY, 0.3);
  const paintDrop = (): void => {
    if (playing === 'run' && shown) {
      if (slabsDirty) syncSlabs(shown);
      if (ruleDirty) updateHud(shown);
      else if (countersDirty) hud.updateCounters(hudCounters(shown, tally, nega, liveTax()));
      if (countersDirty) heatMusic(shown);
      if (countersDirty && goalAhead !== null) checkGoal(shown, goalAhead);
      if (pendingCue) {
        const now = performance.now();
        if (now >= holdUntil || pendingCue.priority > shownPriority) {
          hud.showSource([pendingCue.chip], pendingCue.multiplies);
          shownPriority = pendingCue.priority;
          holdUntil = now + (shownPriority > 1 ? 700 : 350);
          pendingCue = null;
        }
      }
    }
    countersDirty = slabsDirty = ruleDirty = false;
  };
  /** Ring the bell once per drop, when the live score first covers the round goal. */
  function checkGoal(run: RunState, target: number): void {
    if (hudCounters(run, tally, nega, liveTax()).roundScore < target) return;
    if (isHardClosing(run) && (run.closingColumns?.length ?? 0) < HARD_CLOSING_COLUMNS) return;
    goalAhead = null;
    if (skipping) return;
    popups.word(GOAL_AT, 'Goal reached', 'popup-goal');
    hud.playGoal();
    view.showGoal();
    looks.triumph(1.6);
    sound.cue('goal');
    haptics.goal();
    if (finaleNear) {
      // The last PLONK just won it: answer from the catcher, not only the score.
      winGlow.release(true);
      stage.rig.shake(0.5);
      if (prefs.flashes && !prefs.reducedMotion && finaleAt)
        particles.burst({
          foil: true,
          at: finaleAt,
          colour: GOLD,
          count: 70,
          speed: 4.6,
          life: 1.1,
          size: 0.07,
          gravity: 4,
        });
    }
  }

  // The last PLONK
  const finaleClock = createFinaleClock();
  /** Each PLONK's own running score, kept only on a drop that can end the round. */
  const accounts = new Map<number, DropTally>();
  let finaleArmed = false;
  let finaleNear = false;
  let finaleShown = false;
  let finaleDirty = true;
  let finaleGap = Infinity;
  let finaleTop = false;
  let finaleWins: number[] = [];
  let finaleAt: THREE.Vector3 | null = null;
  const finaleFocus = frame.toWorld(0, 0);
  const bottomMouth = frame.toWorld(0, cabinet.binTop).y;
  const topMouth = cabinet.topBins ? frame.toWorld(0, cabinet.topBins.bottom).y : 0;

  function armFinale(on: boolean): void {
    endFinale();
    finaleArmed = on;
    finaleShown = false;
    accounts.clear();
  }
  /** Let the board go: the gold drains, the light and the camera come back. */
  function endFinale(missed = false): void {
    finaleArmed = finaleNear = false;
    finaleGap = Infinity;
    finaleDirty = true;
    finaleAt = null;
    finaleClock.reset();
    winGlow.release(false, missed);
    finaleDim.hide();
    if (!showcase) stage.setFocus(null);
  }
  /** Playback speed for the finale. Follows the one PLONK left in the air near a catcher. */
  function updateFinale(dt: number): number {
    if (!finaleArmed || !shown || playing !== 'run') return 1;
    const chip = goalAhead === null && !finaleNear ? null : discs.soleFlying();
    let near = false;
    let repaint = false;
    if (chip) {
      const top = chip.face === 1 && cabinet.gravityFollowsFace && !!cabinet.topBins;
      const gap = top ? topMouth - chip.at.y : chip.at.y - bottomMouth;
      if (top !== finaleTop) {
        finaleTop = top;
        finaleDirty = true;
        finaleGap = Infinity;
      }
      near = finaleNear ? gap < FINALE_LEAVE : gap < FINALE_ENTER && gap < finaleGap;
      finaleGap = gap;
      if (near && finaleDirty && goalAhead !== null) {
        finaleDirty = false;
        // A PLONK a Rift turned dark scores in reverse, so no catcher helps it.
        const now = playback.tick();
        const dark = playback
          .trackOf(chip.id)
          ?.negadisc?.some(({ from, until }) => now >= from && now < until);
        const own = dark ? undefined : accounts.get(chip.id);
        finaleWins =
          own && tally
            ? winningCatchers({
                bins: catcherBins(cabinet, top, catcherShift(shown), catchersSwapped(shown)),
                ...(!top && { jackpots: liveJackpots }),
                tally,
                own,
                taxMilli: liveTax() ?? 1000,
                banked: shown.roundScore,
                target: goalAhead,
                rule: catcherRuleId(shown),
                columns: isHardClosing(shown) ? (shown.closingColumns ?? []) : null,
              })
            : [];
        repaint = true;
      }
      // No suspense where every catcher wins, or none does.
      if (!finaleWins.length || finaleWins.length === cabinet.bins.length) near = false;
      if (near) {
        if (repaint)
          winGlow.show(finaleWins.map((i) => view.binPosition(top ? 'top' : 'bottom', i)));
        finaleAt = chip.at;
        finaleShown = true;
        finaleDim.show(chip.at, 0.5);
        // The board already fills a phone's width, so push in gently and lean the frame between
        // the PLONK and the nearest way to win: neither may leave the screen.
        const row = top ? 'top' : 'bottom';
        let nearest = Infinity;
        for (const i of finaleWins) {
          const { x } = view.binPosition(row, i);
          if (Math.abs(x - chip.at.x) < Math.abs(nearest - chip.at.x)) nearest = x;
        }
        finaleFocus.set((chip.at.x + nearest) * 0.2, top ? topMouth : bottomMouth, 0);
        stage.setFocus(finaleFocus, FINALE_ZOOM, top ? 0.36 : -0.36);
      }
    }
    if (near !== finaleNear) {
      finaleNear = near;
      sound.music.setTense(near);
      if (!near) {
        finaleDirty = true;
        finaleDim.hide();
        stage.setFocus(null);
        // Keep the gold up through the landing; it drains if the PLONK bounced away.
        if (chip) winGlow.release(false);
      }
    }
    const factor = finaleClock.update(dt, near);
    return prefs.reducedMotion ? 1 : factor;
  }

  let chainDepth = 0;
  function heatMusic(run: RunState): void {
    const target = runQuota(run);
    const live = nega ? 0 : hudCounters(run, tally, nega, liveTax()).roundScore;
    sound.music.setHeat(dropHeat(live, target, chainDepth));
  }

  // Staged moments: a cleared level and a boss's entrance
  const show = createShowtime();
  /** Any press during a show cuts to its end and does nothing else. */
  let swallowClick = false;
  const cutShow = (event: Event): void => {
    if (event.type === 'click') {
      if (!swallowClick) return;
      swallowClick = false;
    } else {
      swallowClick = false;
      if (!show.playing()) return;
      if (event instanceof KeyboardEvent && ['Tab', 'Shift'].includes(event.key)) return;
      swallowClick = event.type === 'pointerdown';
      show.finish();
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const name of ['pointerdown', 'keydown', 'click'])
    window.addEventListener(name, cutShow, true);

  /** The board answers a cleared round before the results open. Resolves when it ends or is cut. */
  function celebrate(drop: DropResult, heading: string, big: boolean): Promise<void> {
    return new Promise((resolve) => {
      const cues: ShowCue[] = [];
      const moving = !prefs.reducedMotion;
      boardStamp.show('clear', heading);
      looks.triumph(big ? 2.3 : 1.5);
      if (moving && prefs.flashes) {
        stage.setMood(big ? 1.6 : 1.3);
        const hits: number[] = [];
        for (const event of drop.ledger)
          if (event.kind === 'contact' && !event.passed && !hits.includes(event.pegId))
            hits.push(event.pegId);
        const wave = big ? 1.1 : 0.6;
        hits.forEach((pegId, i) =>
          cues.push({
            at: 0.12 + (i / hits.length) * wave,
            run: () => view.flashPeg(pegId, 1.6, GOLD),
          }),
        );
        const { left, top, width, height } = hud.scoreTarget.getBoundingClientRect();
        const canvas = stage.renderer.domElement.getBoundingClientRect();
        // The score tile's direction from the board, as a point on the glass.
        const tile = frame
          .toWorld(0, 0)
          .set(
            (((left + width / 2 - canvas.left) / canvas.width) * 2 - 1) * (frame.worldWidth / 2),
            (1 - ((top + height / 2 - canvas.top) / canvas.height) * 2) *
              (frame.worldHeight / 2 + 1),
            0.3,
          );
        cues.push({
          at: 0.2 + wave,
          run() {
            for (const id of histories.keys()) {
              const at = discs.positionOf(id);
              if (!at) continue;
              particles.burst({
                foil: true,
                at,
                colour: GOLD,
                count: big ? 26 : 14,
                speed: 6,
                life: 0.9,
                size: 0.06,
                direction: tile.clone().sub(at).normalize(),
                bias: 0.86,
              });
            }
            stage.rig.shake(0.2);
          },
        });
        cues.push({ at: 0.6 + wave, run: () => hud.playGoal() });
      }
      const length = !moving ? 0.9 : big ? 2.3 : 1.5;
      show.play(cues, length, () => {
        boardStamp.hide();
        stage.setMood(1);
        resolve();
      });
    });
  }

  /** Lights down, the name struck across the glass, then each hazard slams into its socket. */
  function bossEntrance(run: RunState, name: string, detail: string, after: () => void): void {
    const order = [...new Set(run.hazards.map((h) => h.pegId))].sort((a, b) => a - b);
    const landed = new Set<number>();
    const moving = !prefs.reducedMotion;
    boardStamp.show('boss', name, detail);
    sound.cue('boss');
    haptics.goal();
    const cues: ShowCue[] = [];
    let length = 1.6;
    if (moving) {
      hazardReveal = landed;
      render();
      stage.setMood(0.28);
      stage.rig.shake(0.45);
      const gap = Math.min(0.26, 1.5 / Math.max(1, order.length));
      order.forEach((pegId, i) => {
        const hazard = run.hazards.find((h) => h.pegId === pegId)!.hazard;
        const impactAt = 0.8 + i * gap;
        const warnTime = Math.min(0.4, 3 * gap);
        cues.push({
          at: impactAt - warnTime,
          run() {
            director.warn(pegId, HAZARD_COLORS[hazard], warnTime);
          },
        });
        cues.push({
          at: impactAt,
          run() {
            landed.add(pegId);
            render();
            view.flashPeg(pegId, 2.2, HAZARD_COLORS[hazard]);
            stage.rig.shake(0.3);
            sound.cue('punch');
          },
        });
      });
      length = 1.5 + order.length * gap;
    }
    show.play(cues, length, () => {
      director.stopWarnings();
      hazardReveal = null;
      boardStamp.hide();
      stage.setMood(1);
      after();
    });
  }
  function applyPegMemory(event: LedgerEvent) {
    if (event.kind !== 'contact') return;
    if (event.quasarCharges)
      for (const { pegId, amount } of event.quasarCharges) view.setPegMemory(pegId, amount);
    if (event.pegMemory !== undefined) view.setPegMemory(event.pegId, event.pegMemory);
    // Mark spent sockets after their reset, including remote Quasar detonations.
    if (event.novaBursts)
      for (const { pegId, bonusMilli } of event.novaBursts) view.setPegMemory(pegId, 0, bonusMilli);
  }
  const onEvent = (event: LedgerEvent): void => {
    const before = tally;
    if (playing === 'run') {
      objective.event(event);
      // Advance only the displayed wallet. The controller settles the whole drop once.
      if (shown && 'cash' in event && event.cash)
        shown = { ...shown, cash: shown.cash + event.cash };
      const litBin =
        event.kind === 'bin'
          ? event.bin
          : event.kind === 'relic' && event.relic === 'violetFusion' && event.splashes?.length
            ? event.splashes[0]! % cabinet.bins.length
            : undefined;
      if (litBin !== undefined && shown && isHardClosing(shown)) {
        const columns = lightColumn(shown.closingColumns ?? [], litBin);
        if (columns !== shown.closingColumns) {
          shown = { ...shown, closingColumns: columns };
          slabsDirty = ruleDirty = true;
        }
      }
      if (event.kind === 'contact' && event.jackpot) {
        liveJackpots[event.jackpot.bin] = event.jackpot.total;
        slabsDirty = true;
      }
      if ('after' in event || 'dropAfter' in event) countersDirty = true;
    }
    if (playing === 'run' && event.kind === 'bin') houseVisitors.land(event.bin);
    if (playing === 'run' && event.kind === 'bin' && !skipping) looks.land(event);
    if (event.kind === 'house') houseMarks.event(event);
    if ('dropAfter' in event && event.dropAfter) tally = event.dropAfter;
    else if ('after' in event) tally = event.after;
    if (finaleArmed && 'after' in event && 'discId' in event) {
      accounts.set(event.discId, event.after);
      finaleDirty = true;
    }
    if (skipping && event.kind === 'fling' && event.spring) view.holdSpring(event.pegId, false);
    applyPegMemory(event);
    if (event.kind === 'bin' && playing === 'run' && shown?.relics.includes('fullHouse')) {
      const slab = event.bin + (event.row === 'top' ? cabinet.bins.length : 0);
      if (!liveLit.includes(slab)) {
        liveLit.push(slab);
        slabsDirty = true;
      }
    }
    if (event.kind === 'cross') {
      if (playing === 'run' && !audited) ruleDirty = true;
      audited = true;
      if (playing === 'demo') menu.onRailCross(event.from, event.face);
    }
    if (!skipping) {
      if (playing === 'run') discs.scoreEvent(event);
      const comboDepth = director.onEvent(event);
      if (playing === 'run') {
        chainDepth = comboDepth;
        // A straight crossing turns nothing over, so the sky stays put too.
        if (event.kind === 'cross' && !event.straight) {
          if (++crossings % 2) stage.twistSky(1, event.from);
          else stage.untwistSky();
        }
      }
      if (playing === 'run') {
        const returned =
          event.kind === 'bin' &&
          !!flight?.ledger.some(
            (e) =>
              e.tick === event.tick &&
              e.kind === 'split' &&
              e.sourceRelic === 'savantEscher' &&
              event.discId === playback.displayedId(e.discId),
          );
        const centers = liveGallery.galtonCharge();
        liveGallery.event(event, cabinet.bins.length, returned);
        if (centers !== liveGallery.galtonCharge()) slabsDirty = true;
        routeCue(event);
        if (!prefs.reducedMotion)
          playback.holdImpact(Math.max(impactSeconds(event, comboDepth), director.scoreHold()));
        sound.event(event, comboDepth);
        haptics.event(event);
        const line = describe(event, (id) => dropParts.get(id));
        if (line && shown) {
          // Prefer a named source over a plain hit, and hold it long enough to read.
          const share = line.shares.findLast((item) => !item.continuation) ?? line.shares[0]!;
          const { source, ops, cash, payoutFactor } = share;
          const verdict = event.kind === 'verdict';
          const priority = verdict
            ? 4
            : payoutFactor || (event.kind === 'relic' && event.fusion)
              ? 3
              : source.id === 'plain'
                ? 1
                : 2;
          const tax = liveTax();
          const delta =
            hudCounters(shown, tally, nega, tax).roundScore -
            hudCounters(shown, before, nega, tax).roundScore;
          const impact = Math.abs(delta);
          if (
            !pendingCue ||
            priority > pendingCue.priority ||
            (priority === pendingCue.priority && impact >= pendingCue.impact)
          ) {
            const text = verdict
              ? [delta ? signedScore(delta) : '', cash ? opsText([], cash) : '']
                  .filter(Boolean)
                  .join(' · ') || '0'
              : payoutFactor
                ? `×${formatMilli(payoutFactor)} payout`
                : opsText(ops, cash);
            pendingCue = {
              chip: { ...source, text },
              priority,
              impact,
              multiplies: line.multiplies,
            };
          }
        }
      }
    }
  };

  function launch(at = meterAt): void {
    // The second half of a double tap on the title must not spend a drop.
    if (app.classList.contains('is-arriving')) return;
    if (guideLoad === generation || quotaOpen || show.playing()) return;
    if (spentPress) return;
    // Someone still tapping is still skipping: the guard lasts until they stop.
    if (performance.now() < aimFrom) {
      aimFrom = performance.now() + AIM_GRACE_MS;
      return;
    }
    if (mode !== 'game' || !shown || shown.phase !== 'aiming' || playing !== 'none' || busy) return;
    sound.unlock();
    // A press while the pegs are still going in hurries them. It never spends a drop.
    if (partReveal) return partReveal.hurry();
    // A press over a banner dismisses it without launching.
    if (announcer.showing()) {
      announcer.clear();
      return;
    }
    announcer.clear();
    const before = shown;
    // Freeze input mode at release. An automatic drop can safely run ahead of the picture.
    const automatic = settings.steering === 'off';
    const live = (before.daily ? daily : controller).beginTilt(at);
    if (typeof live === 'string') return announcer.toast(live);
    album.collect(cardsInPlay(before));
    const { frame: drop, aim: stop } = live;
    let result: DispatchResult | undefined;
    const zone = stop.zone;
    dropRule = roundInfo(before.round, before.seed).rule;
    // Parts the drop used up, and the ones a Crucible melted on a clear, named for a toast.
    const installed = placementMap(
      before.placements.filter((p) => p.pegId !== before.exhibits?.pawn),
    );
    dropParts = installed;
    pendingCue = null;
    shownPriority = holdUntil = 0;
    hud.showSource(null);
    openLastReceipt = null;
    const recordContributions = (resolved: DispatchResult) => {
      contributions = roundContributions(
        resumeContributions(contributions, before),
        before,
        resolved.drop!,
        installed,
        zone === 'red' || zone === 'void',
        resolved.applied!,
      );
      // The saved run keeps its own history while a daily board is played.
      if (!before.daily) writeText('round-contributions/v1', JSON.stringify(contributions));
    };
    const source: LivePlayback = {
      frame: drop,
      automatic,
      advance(tick) {
        result = live.advance(tick, Number.isFinite(tick) && canSteer() ? force : 0);
        if (result) {
          steeringLive = false;
          steering.release();
          aim.steer(null);
          showPads(false);
          if (!result.rejected) recordContributions(result);
        }
        return result?.drop;
      },
    };
    steeringLive = !automatic;
    steering.release();
    force = 0;
    aim.steer(steeringLive ? 0 : null);
    showPads(steeringLive);
    houseMarks.reset(before.boardMemory?.hazardStacks);
    liveJackpots = { ...before.boardMemory?.jackpots };
    liveLit = [...(before.boardMemory?.lit ?? [])];
    const { relics } = launchPreview(before, cabinet);
    liveGallery.reset(before, relics);
    watchKlein = relics.includes('kleinLoop');
    loopPegs.clear();
    bankSources.clear();
    temporaryBadges.clear();
    playing = 'run';
    flight = drop;
    popups.setLane(hud.comboLane);
    tally = START_TALLY;
    nega = zone === 'red' || zone === 'void';
    const target = runQuota(before);
    goalAhead = nega || before.roundScore >= target ? null : target;
    audited = false;
    status = '';
    shown = { ...before, dropsLeft: before.dropsLeft - 1 };
    armFinale(goalAhead !== null && before.dropsLeft === 1);
    chainDepth = 0;
    steerLearned = false;
    if (settings.music) sound.music.start();
    director.startDrop(!!nega);
    deposits.clear();
    playback.setSpeed(settings.speed);
    render();
    // Measure the fall from the track in its playback layout.
    const leadIn = leadInUnits();
    aim.recoil(stop);
    sound.cue('release');
    haptics.launch(zone);
    if (zone) {
      // Name the drop where it starts: a crit or a negadisc.
      const at = frame.toWorld(meterX(cabinet, stop.at), cabinet.launchY + 46, 0.3);
      if (zone === 'crit') {
        popups.word(at, critLabel(drop.ledger), 'popup-crit');
        hud.playCrit();
      } else {
        popups.word(at, 'Nega-PLONK', `popup-${zone}`);
      }
      sound.cue(zone === 'crit' ? 'crit' : 'nega');
    }
    const token = generation;
    let sealed = false;
    seal.clear();
    let tracks: readonly DisplayTrack[] = [];
    playback.start(
      source,
      {
        get waitForLanding() {
          return result?.outcome !== 'lost';
        },
        onEvent,
        onBank(landing) {
          const record = landing.points > (print?.points ?? 0);
          const highest = !result?.drop?.discScores.some((s) => s.points > landing.points);
          const mark =
            !sealed && !nega && highest && (record || landing.points >= LANDING_MILESTONE);
          if (mark) {
            sealed = true;
            seal.show(landing.row, landing.bin, record);
          }
          deposits.send(landing, !!nega, mark && prefs.flashes);
        },
        // An early landing can still change until the last chip settles.
        onPending: (row, bin) => view.holdBin(row, bin),
        onSettle: () => view.releaseBins(),
        onRebound: (touch) => view.markRail(touch.side, touch.y, touch.face),
        onRecord: (finished) => {
          tracks = finished;
        },
        onFinish: (done) => {
          view.clearRailMarks();
          view.releaseBins();
          sound.music.stop();
          const suspense = finaleShown && goalAhead !== null;
          endFinale(suspense && !skipping && result?.outcome === 'lost');
          restSky();
          // Cut short by leaving the screen: the drop is already committed, just stop playing.
          playing = 'none';
          popups.setLane(null);
          // Discard the final batch of live cues before the receipt takes over (also on Skip).
          paintDrop();
          if (token !== generation || !result) return;
          if (result.rejected) {
            if (before.daily) showMenu();
            else enterMint();
            announcer.toast(result.rejected);
            return;
          }
          const applied = result.applied!;
          const worn = [...new Set(done.spent.map((id) => PARTS[installed.get(id)!].name))].map(
            (name) => `${name} is used up`,
          );
          const melted = (result.melted ?? []).map(
            ({ part }) => `The Crucible melted the ${PARTS[part].name}`,
          );
          const losses = [...worn, ...melted];
          const seals = result.seals ?? 0;
          const rewardLabel = result.rewardPendingSave
            ? `${seals} seals pending save`
            : `+${seals} seals`;
          void finishDrop(
            done,
            tracks,
            before,
            at,
            result.state,
            applied,
            result.outcome ?? 'continue',
            result.newRecords,
            rewardLabel,
            losses,
            suspense,
            result.newCards,
          );
        },
      },
      nega ? NEGA_FINISH : undefined,
      leadIn,
    );
  }

  function replayActions(j: Journey, event: number) {
    // A clear still displays the previous stage. Only the committed path can set a target.
    const run = shown;
    if (
      !run ||
      run !== controller.run() ||
      run.phase !== 'aiming' ||
      playing !== 'none' ||
      run.stats.drops !== j.number
    )
      return [];
    return (['bookmark', 'stencil', 'badPress'] as const)
      .filter(
        (id) =>
          run.relics.includes(id) &&
          !(id === 'bookmark' && run.exhibits?.used?.bookmark) &&
          traceOptions(id, run.exhibits?.trace).some((h) => h.event === event),
      )
      .map((id) => ({ name: RELICS[id].name, use: () => openVitrineCard(id, event) }));
  }
  const mountReplay = (host: HTMLElement) => {
    replayView ??= createReplayView(stage, cabinet, frame, prefs);
    const viewer = replayView(host);
    looks.lend(true);
    return {
      close() {
        looks.lend(false);
        viewer.close();
      },
      select(j: Journey, impacts: ReplayImpacts) {
        const cuts = new Set<number>();
        j.route.forEach((p, i) => {
          if (p[3]) cuts.add(j.routeTicks[i]!);
        });
        return viewer.select(recordings.get(j)!, j.score.discId, cuts, impacts, j.origin, j.stops);
      },
    };
  };
  function shareClip(j: Journey): void {
    const { before, record = false, landed } = recordings.get(j)!;
    const catcher = landed?.get(j.score.discId);
    sound.unlock();
    openClipStudio(modals, j, {
      place: before.daily
        ? dailyName(before.daily.day)
        : `Level ${before.round} · ${STAGES[before.stage ?? 1].name}`,
      record,
      catcher: catcher ? 'Landed in ' + catcher : null,
      mount: mountReplay,
      hear: (event) => sound.event(event),
      land: () => sound.cue('goal'),
      listen: () => sound.listen(),
    });
  }
  function showHistory(
    list: readonly Journey[],
    selected: Journey,
    initial?: { index: number; last: number },
  ) {
    openHistory(modals, cabinet, list, selected, mountReplay, replayActions, initial, {
      can: canClip,
      open: shareClip,
    });
  }

  interface DropCount {
    readonly steps: TallyStep[];
    readonly before: number;
    readonly weight: number;
    readonly debit: boolean;
  }
  const countsUp = (count: DropCount): boolean =>
    count.steps.length > 0 && !skipping && !prefs.reducedMotion && prefs.popups;
  /** One part of the count lands: its sound, its tap, and the board's answer to the last. */
  function landCount({ weight, debit }: DropCount, index: number, last: boolean): void {
    sound.count(index, weight, last);
    haptics.action(last ? 'latch' : 'detent', false);
    if (!last) return;
    // A sheet lets the board rest. Wake it for the shake and the sparks.
    stage.invalidate();
    if (debit) return;
    stage.rig.shake(0.12 + 0.5 * weight);
    if (prefs.flashes && weight > 0.35)
      particles.burst({
        foil: true,
        at: frame.toWorld(cabinet.width / 2, (frame.top + frame.bottom) / 2),
        colour: GOLD,
        count: Math.round(70 * weight),
        speed: 3 + 3 * weight,
        life: 0.9,
        size: 0.06,
      });
  }

  /** The count now running on the board. A press ends it, and does nothing else. */
  let boardCount: TallyShow | null = null;
  let spentPress = false;
  /**
   * Skip and the meter share a place, and a press meant for Skip or the count can land just after
   * the drop it was for. It must not spend the next one.
   */
  let aimFrom = 0;
  const AIM_GRACE_MS = 380;
  window.addEventListener(
    'pointerdown',
    () => {
      spentPress = boardCount !== null;
      boardCount?.finish();
    },
    true,
  );
  window.addEventListener(
    'keydown',
    (event) => {
      spentPress = false;
      if (!boardCount || (event.key !== ' ' && event.key !== 'Enter')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) boardCount.finish();
    },
    true,
  );
  /**
   * Celebrate a drop over the live board. The score above it has climbed all the way down, so a
   * small drop has nothing left to say and goes straight back to aiming.
   */
  function countOnBoard(count: DropCount): Promise<void> {
    if (!countsUp(count) || (!count.debit && count.weight < COUNT_FROM)) return Promise.resolve();
    // The big numeral carries the points up. The catcher's tag would say the same thing twice.
    deposits.clear();
    return new Promise((resolve) => {
      const destination = hud.scoreTarget;
      destination.classList.remove('bank-arrived', 'bank-debit');
      boardCount = playTally(board, count.steps, {
        weight: count.weight,
        debit: count.debit,
        destination,
        fast: settings.speed > 1,
        onStep: (index, last) => landCount(count, index, last),
        onBank(progress) {
          if (progress < 1) return;
          boardCount = null;
          resolve();
        },
      });
    });
  }

  function showDropSummary(
    result: ReturnType<typeof roundClearModel> | ReturnType<typeof dropRecapModel>,
    adjustment: string | null,
    landed: string | null,
    routes: readonly PathPoint[][],
    onReceipt: () => void,
    focus: LandingFocus | undefined,
    big: boolean,
    count: DropCount,
  ): Promise<void> {
    return new Promise((resolve) => {
      let tallyShow: TallyShow | null = null;
      const page = dropSummaryPage(
        { ...result, adjustment, landed },
        () => modal.close(),
        () => {
          if (contributions)
            modals.open({ title: 'Round stats', body: contributionsBody(contributions) });
        },
        onReceipt,
        focus && {
          number: focus.journey.score.discId + 1,
          points: focus.journey.score.points,
          play: () => showHistory([...histories.values()], focus.journey),
          ...(big && canClip(focus.journey) && { share: () => shareClip(focus.journey) }),
        },
      );
      // The camera tracks #board. Give it the remaining grid cell beside the results
      // so a wrapped or rotated sheet can never consume the entire camera slot.
      const boardHome = document.createComment('cabinet position');
      if (!skipping) stage.glide('recap');
      board.after(boardHome);
      app.classList.add('is-stage-clear');
      const modal = modals.open({
        title:
          'remaining' in result
            ? [result.heading, result.goal, result.remaining].join(' · ')
            : result.heading + ' · ' + score(result.points) + ' points',
        body: page,
        fullPage: true,
        dismissable: false,
        className: 'stage-summary-overlay',
        onClose: () => {
          tallyShow?.finish();
          deposits.clear();
          hidePaths();
          if (mode === 'game' && !skipping) stage.glide('recap');
          boardHome.replaceWith(board);
          app.classList.remove('is-stage-clear');
          boardZoom.restore();
          resolve();
        },
      });
      modal.element.prepend(board);
      const total = page.querySelector<HTMLElement>(
        '.stage-earned, .recap-progress > span:first-child',
      );
      if (total) deposits.redirect(total);
      if (skipping) page.classList.add('is-instant');
      showPaths(routes, focus);
      stage.setBoardView(1, 0, 0);
      stage.setTopAligned(false);
      if (!countsUp(count)) return;
      const { weight, debit, before } = count;
      tallyShow = playTally(modal.element, count.steps, {
        weight,
        debit,
        destination: total,
        fast: settings.speed > 1,
        onStep: (index, last) => landCount(count, index, last),
        onBank: (progress) => {
          recapScore(page, before, result.points, progress);
          if (progress > 0 && progress < 1 && focus && prefs.flashes && !prefs.reducedMotion)
            clearPaths?.classList.add('follow-lead');
        },
      });
      // Any press lands the figure at once and still does its own job.
      const land = () => tallyShow?.finish();
      modal.element.addEventListener('pointerdown', land, { once: true, capture: true });
      modal.element.addEventListener('keydown', land, { once: true, capture: true });
    });
  }

  async function finishDrop(
    drop: DropResult,
    tracks: readonly DisplayTrack[],
    before: RunState,
    at: number,
    after: RunState,
    applied: AppliedDrop,
    outcome: LaunchOutcome,
    newRecords: readonly string[],
    rewardLabel: string,
    losses: readonly string[] = [],
    /** The last PLONK had a winning catcher in reach and missed it. */
    suspense = false,
    newCards: readonly CollectibleId[] = [],
  ): Promise<void> {
    const token = generation;
    playing = 'none';
    if (losses.length > 0) announcer.toast(`${losses.join('. ')}.`);
    discs.clearScores();
    tally = drop.finalTally;
    lossNote = nega ? darkEdgeNote(applied) : '';
    const payout = drop.settlement.payout;
    const taxed =
      drop.settlement.taxMilli !== 1000 ? ' Halved by the audit: no PLONK crossed.' : '';
    // Keep a settlement adjustment visible, with every source in the full receipt.
    liveGallery.clear();
    if (watchKlein && loopPegs.size === 4) view.setInspect(null);
    for (const id of temporaryBadges) view.setPegMemory(id, 0);
    lastDrop = drop;
    const journeys = traceJourneys(drop, before.stats.drops + 1, !!nega, before.stamps);
    moments.add([before.seed, before.round].join('/'), journeys, !!nega);
    const record = strongestPrint(before, journeys, print, !!nega);
    const recordDisc =
      record !== print ? landingFocus(drop, journeys, !!nega)?.journey.score.discId : undefined;
    const bestDrop = newRecords.includes('bestDrop');
    const landed = new Map<number, string>();
    for (const event of drop.ledger) {
      const label = event.kind === 'bin' ? catcherLabel(event) : null;
      if (event.kind === 'bin' && label) landed.set(event.discId, label);
    }
    const recording = {
      landed,
      before,
      tracks,
      record: bestDrop,
      ...(recordDisc !== undefined && { recordDisc }),
    };
    for (const [id, j] of journeys) {
      histories.set(playback.displayedId(id), j);
      recordings.set(j, recording);
    }
    if (record && record !== print) {
      print = record;
      if (!before.daily) writeText('run-print/v1', JSON.stringify(record));
    }
    const receipt = dropReceipt(drop, (id) => dropParts.get(id), applied);
    const activity = cardActivity(before, cabinet, at, drop, receipt.lines);
    const chipOf = (line: ReceiptLine) => ({
      id: line.source.id,
      label: line.source.label,
      colour: line.source.colour,
      text: lineText(line),
      worth: line.worth,
    });
    const top = receipt.lines.find((line) => line.worth !== 0);
    const verdict = receipt.lines.find((line) => line.source.id === 'verdict');
    const mirror = receipt.lines.find((line) => line.payoutFactor);
    const adjustment = verdict ?? mirror;
    const headline = adjustment ?? top ?? receipt.lines.find((line) => line.cash);
    const headlineText = headline
      ? [
          headline.worth ? signedScore(headline.worth) : '',
          headline.cash ? opsText([], headline.cash) : '',
        ]
          .filter(Boolean)
          .join(' · ') || lineText(headline)
      : '';
    const landedThisStage = [...histories.values()];
    const openReceipt = (openLastReceipt = () => {
      sound.cue('flip');
      modals.open({
        title: 'Receipt',
        body: receiptBody({
          activity,
          rows: receipt.lines.map((line) => ({
            ...chipOf(line),
            hits: line.hits,
            structuralOnly: !!line.triggered && line.hits === 0,
            ...(line.gallery && { reads: galleryTag(line.gallery) }),
          })),
          discScores: drop.discScores,
          onHistory: (id) => {
            const j = journeys.get(id);
            if (j) showHistory(landedThisStage, j);
          },
          chips: receipt.chips,
          mult: formatMilli(receipt.multMilli, receipt.multMilli % 10 ? 3 : 2),
          ...(drop.finalTally.mirrorFactor && { mirror: drop.finalTally.mirrorFactor }),
          tax: drop.settlement.taxMilli,
          payout: receipt.payout,
          cash: receipt.cash,
          applied: applied.delta,
          downloadTrace: () => {
            const json = JSON.stringify(traceDrop(drop, applied, after.cash), null, 2);
            const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `plonk-${after.seed}-drop-${after.dropIndex}.json`;
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          },
        }),
      });
    });
    hud.showSource(null);
    const best = top ? ` Most from ${top.source.label}.` : '';
    status =
      nega || payout < 0
        ? `Nega-PLONK · ${score(Math.abs(applied.delta))} deducted.${taxed}`
        : `Drop paid ${score(payout)}.${taxed}${best}`;
    if (bestDrop) {
      status += ' New best drop.';
      announcer.toast(`New best drop: ${score(payout)}`);
    }
    const goal = runQuota(before);
    if (outcome !== 'lost') {
      const continuing = outcome === 'continue' || outcome === 'finished';
      busy = true;
      // A clear has already reset the saved score. Keep the stage that just played
      // on screen. A continuing drop already has the right score and drop budget.
      shown = continuing
        ? after
        : {
            ...before,
            dropsLeft: before.dropsLeft - 1,
            roundScore: applied.after,
            cash: applied.cashAfterDrop,
            ...(after.closingColumns && { closingColumns: after.closingColumns }),
          };
      render();
      if (!continuing) {
        if (!skipping) mechanical('latch');
        sound.cue(outcome === 'won' ? 'win' : 'clear');
      }
      const summary = continuing
        ? dropRecapModel(after, applied)
        : roundClearModel(shown, after, rewardLabel);
      if (!continuing && !skipping) {
        await celebrate(
          drop,
          outcome === 'won' ? 'You win' : outcome === 'stage' ? 'Round clear' : 'Level clear',
          outcome !== 'stage',
        );
        if (token !== generation) return;
      }
      const count: DropCount = {
        steps: tallySteps(drop),
        before: applied.before,
        weight: tallyWeight(payout, goal),
        debit: !!nega,
      };
      const showSheet = (counted: DropCount) =>
        showDropSummary(
          summary,
          [lossNote, adjustment ? `${adjustment.source.label} ${headlineText}` : '']
            .filter(Boolean)
            .join(' · ') || null,
          landingSummary(drop),
          clearRoutes(drop, journeys, !!nega),
          openReceipt,
          landingFocus(drop, journeys, !!nega || applied.delta < 0),
          // A record, a cleared level, or one drop worth a whole round.
          bestDrop ||
            outcome === 'cleared' ||
            outcome === 'won' ||
            payout >= goal ||
            !!before.daily,
          counted,
        );
      // Most drops just lead to the next one. They count on the board, and the sheet waits
      // behind the strip under the track for whoever wants it.
      const onBoard = outcome === 'continue' && !settings.fullResults && !bestDrop;
      if (onBoard) await countOnBoard(count);
      else await showSheet(count);
      if (token !== generation) return;
      if (onBoard) aimFrom = performance.now() + AIM_GRACE_MS;
      busy = false;
      if ('remaining' in summary && outcome === 'continue')
        hud.showResult({ gain: applied.delta, goal: summary.goal }, () => {
          if (playing !== 'none' || modals.isOpen()) return;
          sound.cue('flip');
          void showSheet({ ...count, steps: [] });
        });
      if (!continuing) clearLanded();
    }
    // The recap keeps the just-played state. Return to armed sockets for the next aim.
    view.resetMotifs();
    if (outcome === 'stage' && after.stage) {
      hud.showSource(null);
      shown = after;
      audited = null;
      tally = START_TALLY;
      const target = runQuota(after);
      status = `Round ${after.stage}/3 · ${STAGES[after.stage].name} · ${score(target)} in ${after.dropsLeft} drops`;
      render();
      return;
    }
    if (outcome === 'finished') {
      shown = after;
      audited = null;
      render();
      showDailyResult(after.daily!.day);
      return;
    }
    if (outcome === 'continue') {
      // Keep any replay choice committed from the recap or its receipt.
      audited = null;
      render();
      return;
    }
    if (outcome === 'lost') {
      if (suspense && !skipping) {
        // A held breath before the result, while the gold drains from the catchers.
        busy = true;
        sound.cue('miss');
        await new Promise<void>((resolve) => show.play([], 1, resolve));
        if (token !== generation) return;
        busy = false;
      }
      deposits.clear();
      sound.cue('lose');
    }
    shown = after;
    audited = null;
    status = outcome === 'cleared' ? 'Level cleared' : '';
    render();
    if (outcome === 'cleared') workshop.panel.focus({ preventScroll: true });
    if (outcome === 'cleared' && newCards.length)
      announcer.toast(
        `New ${newCards.length > 1 ? 'cards' : 'card'} for your next run: ${cardNames(newCards)}.`,
      );
    if (outcome === 'won' || outcome === 'lost') openEnd();
  }

  function skip(): void {
    seal.clear();
    deposits.clear();
    haptics.stop();
    show.finish();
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
    const item = placingItem();
    if (pegId !== selectedSocket) orientation = undefined;
    selectedSocket = item && pegId !== null && socketsOf(item, pegId) ? pegId : null;
    if (item && selectedSocket !== null) {
      const sockets = socketsOf(item, selectedSocket) ?? [];
      view.setHover(sockets, item.part ?? null);
      let note = '';
      if (item.part) {
        const preview =
          item.part === 'vaneMagnet' && mode === 'game'
            ? placementPreview(
                cabinet,
                boardNow().placements,
                sockets,
                item.part,
                new Map([
                  [selectedSocket, orientation ?? defaultFacing(cabinet, pegs[selectedSocket]!)],
                ]),
              )
            : previewOf(sockets, item.part);
        const layout = boardNow().placements;
        const combo = comboPath(cabinet, layout, sockets, item.part, comboRun());
        const open = openCombos(cabinet, layout, sockets, item.part, comboRun());
        comboPaths.mark([...combosReady, ...openMarks(open)]);
        // Aegis sends its shield with the PLONK, so no line from the socket stands for it.
        const answers =
          mode === 'game' && shown && item.part !== 'aegisPeg'
            ? hazardLinks(cabinet, fitted(cabinet, shown, item.part, sockets), item.part, sockets)
            : [];
        const colour = combo
          ? PAIR_RULES[combo.effect].color
          : answers.length
            ? GUARD_COLOR
            : PART_COLORS[item.part];
        view.setInspect(
          selectedSocket,
          combo
            ? [combo.partner]
            : answers.length
              ? answers.map((link) => link.target)
              : preview.links.map((link) => link.pegId),
          colour,
        );
        view.setFieldPreview(
          preview.field
            ? {
                pegId: selectedSocket,
                colour,
                field: preview.field,
                ...(preview.kick ? { kick: preview.kick } : {}),
              }
            : null,
        );
        const before = boardNow().placements;
        const replaced = sockets
          .map((id) => before.get(id))
          .filter((p): p is PartId => p !== undefined);
        const sourceRank = preview.copies
          ? (mode === 'mint' ? mint.state().placements : shown?.placements)?.find(
              (p) => p.pegId === preview.sourceId,
            )?.rank
          : undefined;
        const plan = mode === 'game' && shown ? forecastFor(shown) : null;
        note = placementNote(
          item.part,
          preview,
          pegs,
          selectedSocket,
          replaced,
          sourceRank,
          before,
          cabinet,
          mode === 'game' ? lastDrop : undefined,
          mode === 'game' ? (plan?.hazards ?? shown?.hazards) : undefined,
          plan?.guards,
        );
        const lead = combo ? PAIR_RULES[combo.effect].name : comboHint(item.part, open);
        if (lead) note = note ? lead + ' · ' + note : lead;
      } else {
        view.setInspect(null);
        view.setFieldPreview(null);
      }
      const peg = pegs[selectedSocket]!;
      const oldStamp = item.stamp ? shownStamps().get(selectedSocket) : undefined;
      const existing = item.stamp
        ? undefined
        : mode === 'mint'
          ? placementMap(mint.state().placements).get(selectedSocket)
          : shown
            ? placementMap(shown.placements).get(selectedSocket)
            : undefined;
      const replaces = existing ? PARTS[existing].name : oldStamp ? STAMPS[oldStamp].name : null;
      const where = `Row ${peg.row + 1}, peg ${peg.col + 1}`;
      status = note ? `${where}: ${note}` : `${where}${replaces ? `: replaces ${replaces}` : ''}`;
    } else {
      view.setHover([], null);
      view.setInspect(null);
      view.setFieldPreview(null);
      if (item?.part) comboPaths.mark(combosReady);
      status = '';
    }
    render();
  }

  function seatPegs(sockets: readonly number[]) {
    mechanical('lock');
    for (const id of sockets) {
      view.installPeg(id);
      view.flashPeg(id, 0.8);
    }
    // The Shoppe reopens on a purchase. Let the peg seat underneath the returning page.
    if (shopPage && !prefs.reducedMotion)
      shopPage.animate([{ opacity: 0.08 }, { opacity: 0.18, offset: 0.55 }, { opacity: 1 }], {
        duration: 385,
      });
  }
  /** Both pegs of a finished combination light, spark and ring together. */
  function strikeCombo({ effect, socket, partner }: ComboPath): void {
    const colour = PAIR_RULES[effect].color;
    board.style.setProperty('--combo', css(colour));
    for (const id of [socket, partner]) {
      view.flashPeg(id, 2.4, colour);
      if (!prefs.reducedMotion)
        particles.burst({
          foil: true,
          at: view.pegPosition(id).clone().setZ(0.25),
          colour,
          count: 30,
          speed: 2,
          life: 0.7,
          size: 0.05,
          brightness: 3,
        });
    }
    sound.cue('combo');
    haptics.goal();
  }
  /** The light from a new peg reaches the hazard it answers: the post locks and changes colour. */
  function strikeHazard({ socket, target, hazard }: HazardLink, lead: boolean): void {
    if (arming.delete(target)) syncBoard();
    board.style.setProperty('--combo', css(GUARD_COLOR));
    view.flashPeg(socket, 1.6, GUARD_COLOR, undefined, 'refund');
    view.flashPeg(target, 2.4, GUARD_COLOR, undefined, 'refund');
    if (!prefs.reducedMotion)
      for (const [colour, count] of [
        [HAZARD_COLORS[hazard], 22],
        [GUARD_COLOR, 14],
      ] as const)
        particles.burst({
          foil: true,
          at: view.pegPosition(target).clone().setZ(0.25),
          colour,
          count,
          speed: 1.8,
          life: 0.7,
          size: 0.05,
          brightness: 3,
        });
    if (!lead) return;
    sound.cue('guard');
    haptics.goal();
  }
  /** One path to each hazard. Aegis only readies a shield, so its ring passes and nothing locks. */
  const answerPaths = (links: readonly HazardLink[]): JoinedPath[] =>
    links.map((l) => ({
      from: l.socket,
      to: l.target,
      colour: GUARD_COLOR,
      seal: l.part === 'aegisPeg' ? 'pass' : 'hold',
    }));
  function armHazards(links: readonly HazardLink[]): void {
    arming.clear();
    for (const l of links) if (l.part !== 'aegisPeg') arming.add(l.target);
  }
  /** Fitting a motif never issues another purchase, even on Replonk. */
  function showFitting(stamp: StampId, sockets: readonly number[], before: RunState) {
    const rims = motifFitting(view, sockets, stampMap(before.stamps), shownStamps());
    return {
      open: rims.open,
      finish: rims.finish,
      fit(progress: number) {
        rims.fit(progress);
        if (progress !== 1) return;
        mechanical('lock');
        for (const id of sockets) {
          view.flashPeg(id, 1.4, STAMP_COLORS[stamp]);
          if (!prefs.reducedMotion)
            particles.burst({
              foil: true,
              at: view.pegPosition(id).clone().setZ(0.25),
              colour: STAMP_COLORS[stamp],
              count: 14,
              speed: 1.1,
              life: 0.55,
              size: 0.035,
              brightness: 2.6,
            });
        }
      },
    };
  }

  function startStampShowcase(stamp: StampId, id: number, before: RunState): void {
    showcase?.cancel();
    const owner = generation;
    const centre = view.pegPosition(id).clone();
    const fitting = showFitting(stamp, [id], before);
    const part = placementMap(before.placements).get(id);
    const peg = pegs[id]!;
    const def = STAMPS[stamp];
    const timeline = showcaseTimeline(
      {
        open() {
          clearInspect();
          board.classList.add('is-showcasing');
          fitting.open();
          stage.setFocus(centre, 4, SHOWCASE_LIFT);
          spotlight.show(centre, frame.len(49));
          showcasePlate.show({
            item: stamp,
            kicker: `Peg motif · Row ${peg.row + 1}, peg ${peg.col + 1}`,
            name: def.name,
            rarity: itemRarity('stamp', stamp),
            colour: css(STAMP_COLORS[stamp]),
            summary: def.summary,
            ...(part && { part, stampLine: `Fitted to ${PARTS[part].name}` }),
          });
        },
        feature() {
          view.setInspect(id, [], STAMP_COLORS[stamp]);
        },
        fit: fitting.fit,
        close(now) {
          fitting.finish();
          if (showcase === timeline) showcase = null;
          view.setInspect(null);
          wrapShowcase(now, owner);
        },
      },
      null,
      () => prefs.reducedMotion,
    );
    showcase = timeline;
  }

  /** The new part, its links and field, then a preview drop on a Contract board. */
  function startShowcase(
    part: PartId,
    sockets: readonly number[],
    upgrade?: { stamp: StampId; before: RunState },
  ): void {
    showcase?.cancel();
    if (sockets.length === 0) return;
    const owner = generation;
    const stamp = upgrade?.stamp;
    const fitting = upgrade && showFitting(upgrade.stamp, sockets, upgrade.before);
    const lead = sockets[0]!;
    const centre = view.pegPosition(lead).clone();
    for (const id of sockets.slice(1)) centre.add(view.pegPosition(id));
    centre.divideScalar(sockets.length);
    const before = placementMap(
      (mode === 'mint' ? mint.state().placements : (shown?.placements ?? [])).filter(
        (p) => !sockets.includes(p.pegId),
      ),
    );
    const combo = comboPath(cabinet, before, sockets, part, comboRun());
    const open = openCombos(cabinet, before, sockets, part, comboRun());
    const found = combo && comboLog.find(combo.effect);
    const preview = previewOf(sockets, part);
    const run = mode === 'game' ? shown : null;
    const inShop = run?.phase === 'workshop';
    const answers = inShop ? hazardLinks(cabinet, run, part, sockets) : [];
    const words = answers.length ? linkWords(answers) : null;
    const colour = combo ? PAIR_RULES[combo.effect].color : PART_COLORS[part];
    const paths: JoinedPath[] = combo
      ? [{ from: combo.socket, to: combo.partner, colour }]
      : answers.length
        ? []
        : preview.links.map((link) => ({ from: lead, to: link.pegId, colour }));
    paths.push(...answerPaths(answers));
    // The pool holds the part and its neighbours (both ends of a pair); the sight-lines to
    // the pegs it works with lead out of it. Zoom only as far as keeps the pool in view.
    // A hazard it answers belongs in the picture too, and Aegis can answer one far away.
    const pictured = [...sockets, ...answers.map((l) => l.target)];
    if (answers.length) {
      const low = view.pegPosition(lead).clone();
      const high = low.clone();
      for (const id of pictured) {
        low.min(view.pegPosition(id));
        high.max(view.pegPosition(id));
      }
      centre.addVectors(low, high).multiplyScalar(0.5);
    }
    let reach = frame.len(96);
    for (const id of pictured)
      reach = Math.max(reach, view.pegPosition(id).distanceTo(centre) + frame.len(60));
    const zoom = Math.min(SHOWCASE_ZOOM, Math.max(1.15, frame.worldWidth / (2.8 * reach)));
    const search = inShop
      ? offThreadSearch({
          kind: 'part',
          run,
          cab: cabinet,
          part,
          sockets,
          ...(answers.length && {
            house: { hazards: comingHazards(cabinet, run), links: answers },
          }),
        })
      : null;
    const rarity = itemRarity('part', part);
    const reveal = (example: ShowcaseExample) =>
      showcasePlate.example(exampleLine(example.cue), example.special);
    const clip = showcaseClip(reveal);
    const host: ShowcaseHost = {
      ...(fitting && { fit: fitting.fit }),
      open() {
        clip.reset();
        comboPaths.clear();
        boardStamp.hide();
        view.setInspect(null);
        view.setFieldPreview(null);
        // The coming level's hazards stay up, and the ones this peg answers start out live.
        showingPart = inShop;
        armHazards(answers);
        syncBoard();
        fitting?.open();
        clearInspect();
        board.classList.add('is-showcasing');
        stage.setFocus(centre, zoom, SHOWCASE_LIFT);
        spotlight.show(centre, reach);
        showcasePlate.show({
          item: part,
          part,
          kicker: `${sockets.length > 1 ? 'New pair' : 'New peg'} · ${RARITY_LABEL[rarity]}`,
          name: PARTS[part].name,
          rarity,
          colour: css(PART_COLORS[part]),
          summary: PARTS[part].summary,
          ...(combo
            ? {
                comboLine: `${PAIR_RULES[combo.effect].name} · ${PAIR_RULES[combo.effect].detail}`,
                comboColour: css(colour),
              }
            : words
              ? { comboLine: words.line, comboColour: css(GUARD_COLOR) }
              : open.length
                ? {
                    comboLine: comboHint(part, open) + '.',
                    comboColour: css(PAIR_RULES[open[0]!.effect].color),
                  }
                : {}),
          ...(stamp && { stampLine: `${STAMPS[stamp].name} motif: ${STAMPS[stamp].summary}` }),
        });
      },
      feature() {
        view.setInspect(lead, [], colour);
        // A field's wash would hide the path, so a combination shows only its own light.
        if (paths.length)
          comboPaths.join(paths, ({ from, to }) => {
            const answer = answers.find((l) => l.socket === from && l.target === to);
            if (answer) {
              const lead = answer === answers[0] && !combo;
              strikeHazard(answer, lead);
              if (lead && words) boardStamp.show('combo', words.title, words.detail);
            } else if (combo) {
              strikeCombo(combo);
              boardStamp.show(
                'combo',
                PAIR_RULES[combo.effect].name,
                found?.fresh ? `New combo · ${found.count} of ${found.total} found` : 'Combo',
              );
            } else if (boardNow().placements.has(to)) {
              view.flashPeg(to, 1.4, colour);
              sound.cue('detent');
            }
          });
        else comboPaths.mark(openMarks(open));
        view.setFieldPreview(
          preview.field && !combo
            ? {
                pegId: lead,
                colour,
                field: preview.field,
                ...(preview.kick ? { kick: preview.kick } : {}),
              }
            : null,
        );
        for (const id of sockets) view.flashPeg(id, 2, PART_COLORS[part]);
      },
      play(example) {
        if (!clip.play(example)) return false;
        // The placard still names the hazard. The sign would cover the pegs the drop plays on.
        if (answers.length) boardStamp.hide();
        // A toll is taken out at the rail, so the camera pulls back to the whole cabinet for it.
        if (answers.some((l) => l.hazard === 'toll') && example.special) {
          stage.setFocus(null);
          spotlight.hide();
        }
        return true;
      },
      step: clip.step,
      reveal(example) {
        reveal(example);
        for (const id of sockets) view.flashPeg(id, 2, PART_COLORS[part]);
      },
      close(now) {
        clip.reset();
        if (showcase === timeline) showcase = null;
        comboPaths.clear();
        boardStamp.hide();
        view.setInspect(null);
        view.setFieldPreview(null);
        fitting?.finish();
        settleHazards();
        wrapShowcase(now, owner);
      },
    };
    const timeline = showcaseTimeline(host, search, () => prefs.reducedMotion);
    showcase = timeline.active() ? timeline : null;
  }
  /** One player owns the preview chips and their effects, including on a mid-flight restart. */
  function showcaseClip(
    reveal: (example: ShowcaseExample) => void,
    card?: { id: RelicId; prepare(example: ShowcaseExample): void },
  ) {
    let played: ShowcaseExample | null = null;
    return {
      reset() {
        if (!played) return;
        // Detach before skip flushes the remaining events. They must be silent.
        played = null;
        showcasePlayer.skip();
        showcasePlayer.clearResting();
        if (card) showcaseCards.clear();
        director.reset();
        director.setCalm(mode !== 'game');
      },
      play(example: ShowcaseExample) {
        // The Mint's flights and a live drop already own the chips.
        if (mode !== 'game' || playing !== 'none' || playback.isPlaying()) return false;
        if (playback.restingCount() > 0) return false;
        played = example;
        const { cue } = example;
        director.reset();
        director.setCalm(false);
        director.startDrop();
        card?.prepare(example);
        showcasePlayer.setSpeed(1);
        showcasePlayer.start(example.drop, {
          fromTick: example.fromTick,
          onEvent(event) {
            if (!played) return;
            director.onEvent(event);
            sound.event(event);
            if (card)
              showcaseCards.event(
                event,
                cabinet.bins.length,
                escherReturned(example.drop.ledger, event, showcasePlayer.displayedId),
              );
            if (
              event.kind === cue.kind &&
              event.tick === cue.tick &&
              (card && example.special
                ? relicCue(card.id, event)
                : ('pegId' in event ? event.pegId : -1) === ('pegId' in cue ? cue.pegId : -1))
            )
              reveal(example);
          },
          onFinish() {},
        });
        return true;
      },
      step(dt: number) {
        if (!played) return true;
        // Let a crossing on the cue's tick finish without starting one past the slice.
        const seconds = slicePlayable(
          dt * director.timeScale(),
          showcasePlayer.tick(),
          played.untilTick,
        );
        if (seconds > 0) showcasePlayer.update(seconds);
        if (card) showcaseCards.tick(showcasePlayer.tick());
        return (
          (!showcasePlayer.isPlaying() || showcasePlayer.tick() >= played.untilTick) &&
          !band.isRiding()
        );
      },
    };
  }
  function wrapShowcase(now: boolean, owner: number): void {
    if (now) stage.resetFocus();
    else stage.setFocus(null);
    spotlight.hide(now);
    showcasePlate.hide(now);
    if (now || generation !== owner) {
      shoppeWaiting = showingPart = false;
      board.classList.remove('is-showcasing');
      return;
    }
    // The frame loop brings the Shoppe and the board controls back once the camera is out
    // (`shoppeWaiting`); until then the zoom control would show through the fading placard.
    shoppeWaiting = true;
    render();
  }
  /**
   * The close-up on a card just taken: the camera moves in on its frame, the rest of the gallery
   * steps back, and a placard names it. Then, on a Contract board, the camera pulls back out to the
   * whole cabinet, the pegs the card works on light, and a preview drop shows the card at work on
   * the player's own pegs (app/relicShowcase.ts), its frame answering as it fires.
   */
  function startRelicShowcase(id: RelicId): void {
    showcase?.cancel();
    const run = mode === 'game' ? shown : null;
    if (!run || run.phase !== 'workshop' || !vitrine.root.visible) return;
    const centre = vitrine.framePosition(id);
    if (!centre) return;
    const owner = generation;
    const def = RELICS[id];
    const rarity = itemRarity('relic', id);
    const next = nextDropState(run);
    const staged = relicStage(id, next.relicRanks?.[id] ?? 0);
    const search = offThreadSearch({ kind: 'card', next, cab: cabinet, id });
    const zoom = Math.min(SHOWCASE_ZOOM, Math.max(1.15, frame.worldWidth / (2.8 * CARD_REACH)));
    const reveal = (example: ShowcaseExample) =>
      showcasePlate.example(
        example.special ? relicLine(id, example.cue) : 'Watch the PLONK move',
        example.special,
      );
    const clip = showcaseClip(reveal, {
      id,
      prepare(example) {
        // Out to the whole cabinet: the card answers in its frame, the chips play below it.
        stage.setFocus(null);
        spotlight.hide();
        const hazards = staged.hazards ? hazardMap(next.hazards) : new Map<number, HazardId>();
        for (const peg of relicPegs(
          id,
          cabinet,
          pegs,
          placementMap(next.placements),
          hazards,
          next.chord,
        ))
          view.flashPeg(peg, 1.4, CARD_GILT);
        showcaseCards.reset(next, staged.gallery ? next.relics : [id]);
        // Playback skips the drop's events before the slice; the counters must not.
        showcaseCards.catchUp(example.drop.ledger, example.fromTick, cabinet.bins.length);
      },
    });
    const host: ShowcaseHost = {
      open() {
        clip.reset();
        clearInspect();
        board.classList.add('is-showcasing');
        stage.setFocus(centre, zoom, SHOWCASE_LIFT);
        spotlight.show(centre, CARD_REACH);
        vitrine.feature(id);
        showcasePlate.show({
          item: id,
          kicker: `${isSavant(id) ? 'New Savant' : 'New card'} · ${RARITY_LABEL[rarity]}`,
          name: def.name,
          rarity,
          colour: css(CARD_GILT),
          summary: def.summary,
          ...(staged.note && { note: staged.note }),
        });
      },
      feature() {
        // The card wakes in its frame: the engraving sweep a drop lights it with.
        vitrine.pulse(id);
      },
      play: clip.play,
      step: clip.step,
      reveal(example) {
        reveal(example);
        vitrine.pulse(id);
      },
      close(now) {
        clip.reset();
        if (showcase === timeline) showcase = null;
        vitrine.feature(null);
        wrapShowcase(now, owner);
      },
    };
    const timeline = showcaseTimeline(host, search, () => prefs.reducedMotion);
    showcase = timeline.active() ? timeline : null;
    render();
  }
  /** Leaving the screen: no showcase, no pull-back, nothing waiting on one. */
  function endShowcase(): void {
    showcase?.cancel();
    shoppeWaiting = showingPart = false;
    board.classList.remove('is-showcasing');
    stage.resetFocus();
    spotlight.hide(true);
  }
  async function tryPlace(pegId: number): Promise<void> {
    if (mode === 'mint' && mintPendingPack) {
      const { index, part } = mintPendingPack;
      const sockets = socketsFor(cabinet, part, pegId);
      if (!sockets) {
        sound.cue('deny');
        announcer.toast('A Stitch Pair goes on the outer pegs of a row.');
        return;
      }
      const map = placementMap(mint.state().placements);
      const displaced = displacedBy(cabinet, map, sockets);
      if (displaced.length > 0) {
        const names = [...new Set(displaced.map((id) => PARTS[map.get(id)!].name))];
        const ok = await confirm(
          modals,
          'Replace a Mint part?',
          `Installing the ${PARTS[part].name} here replaces the ${names.join(' and the ')}${
            displaced.length > 1 && names.length === 1 ? ' (both ends)' : ''
          } on your Mint board.`,
          'Replace',
        );
        if (!ok || mode !== 'mint' || mintPendingPack?.part !== part) return;
      }
      if (!mintCommand({ type: 'installPackPart', index, pegId }, null)) return;
      mintPendingPack = null;
      selectedSocket = null;
      view.setHover([], null);
      seatPegs(sockets);
      for (const id of sockets) {
        if (!prefs.reducedMotion) {
          particles.burst({
            foil: true,
            at: view.pegPosition(id).clone().setZ(0.25),
            colour: PART_COLORS[part],
            count: 26,
            speed: 1.8,
            life: 0.6,
            size: 0.05,
            brightness: 3,
          });
        }
      }
      stage.rig.shake(0.12);
      announcer.toast(`${PARTS[part].name} installed (${SEAL_SHOP.partRuns} runs).`);
      startShowcase(part, sockets);
      render();
      return;
    }
    const run = shown;
    const pending = run?.workshop?.pending;
    if (!run || !pending || run.phase !== 'placing') return;
    if (pending.source === 'stamp') {
      // A stamp is cheap and goes on any peg: no confirm, even over an old stamp.
      if (!command({ type: 'place', pegId }, 'place')) return;
      startStampShowcase(pending.stamp, pegId, run);
      status = `${STAMPS[pending.stamp].name} motif applied on row ${pegs[pegId]!.row + 1}.`;
      render();
      return;
    }
    const sockets = socketsFor(cabinet, pending.part, pegId);
    if (!sockets) {
      sound.cue('deny');
      announcer.toast(
        pending.part === 'rubberBandPeg'
          ? 'Choose a highlighted pair of adjacent pegs.'
          : pending.part === 'wormholePair'
            ? 'A Wormhole Pair needs a peg off the centre of its row.'
            : 'A Stitch Pair goes on the outer pegs of a row.',
      );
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
    if (
      !command(
        {
          type: 'place',
          pegId,
          ...(orientation !== undefined && pending.part === 'vaneMagnet'
            ? { facing: orientation }
            : {}),
        },
        null,
      )
    )
      return;
    seatPegs(sockets);
    for (const id of sockets) {
      if (!prefs.reducedMotion) {
        particles.burst({
          foil: true,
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
    status = pending.stamp
      ? `${PARTS[pending.part].name} (${STAMPS[pending.stamp].name}) installed.`
      : `${PARTS[pending.part].name} installed.`;
    startShowcase(pending.part, sockets, pending.stamp && { stamp: pending.stamp, before: run });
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
  function turnMagnet(pegId: number): void {
    if (mode === 'mint') {
      if (!mintCommand({ type: 'turnMagnet', pegId }, 'click')) return;
      view.flashPeg(pegId, 1.2);
      render();
      return;
    }
    if (!command({ type: 'turnMagnet', pegId }, 'click')) return;
    view.flashPeg(pegId, 1.2);
    status = `Vane Magnet turned: it points ${facingName(shown!, pegId)}.`;
    render();
  }
  function canEditBoard() {
    return heatmap.overlay.hidden && editablePhase() && !modals.isOpen() && !announcer.showing();
  }
  function editablePhase() {
    return (
      !busy &&
      !guide &&
      !placingItem() &&
      (mode === 'mint' ||
        (mode === 'game' &&
          !shown?.daily &&
          playing === 'none' &&
          (shown?.phase === 'aiming' || (shown?.phase === 'workshop' && seeingBoard))))
    );
  }
  function installedPegs() {
    return mode === 'mint' ? mint.state().placements : (shown?.placements ?? []);
  }
  const editPegs = button('Edit pegs', 'edit-pegs', () => {
    if (!canEditBoard()) return;
    const body = el('div', 'modal-body peg-list');
    for (const { pegId, part } of installedPegs()) {
      const peg = pegs[pegId]!;
      body.append(
        button(
          PARTS[part].name + ' · Row ' + (peg.row + 1) + ', peg ' + (peg.col + 1),
          'btn',
          () => {
            picker.close();
            openPeg(pegId);
          },
        ),
      );
    }
    const picker = modals.open({ title: 'Edit pegs', body, className: 'modal-small' });
  });
  board.append(editPegs);
  function moveTargets(edit: PegEdit) {
    const installed = installedPegs();
    const blocked = new Set(mode === 'game' ? shown?.hazards.map((h) => h.pegId) : []);
    return new Set(
      pegIds.filter((to) => editInstalledPeg(cabinet, installed, { ...edit, to }, blocked)),
    );
  }
  let moving: { edit: PegEdit; targets: Set<number>; over: number | null; home: boolean } | null =
    null;
  function beginPegMove(edit: PegEdit) {
    if (!canEditBoard()) return false;
    const targets = moveTargets(edit);
    if (!targets.size) return false;
    boardPress = null;
    clearInspect();
    sound.unlock();
    moving = { edit, targets, over: null, home: mode === 'mint' };
    view.setSockets([...targets].map((pegId) => ({ pegId, occupied: false })));
    const held = new Set(socketsFor(cabinet, edit.part, edit.pegId) ?? [edit.pegId]);
    combosReady = [
      ...readyMarks(readyCombos(cabinet, boardWithout(edit), edit.part, comboRun(), targets)),
      ...(mode === 'game' && shown
        ? answerMarks(
            readyHazardLinks(
              cabinet,
              { ...shown, placements: shown.placements.filter((p) => !held.has(p.pegId)) },
              edit.part,
              targets,
            ),
          )
        : []),
    ];
    comboPaths.mark(combosReady);
    view.setInspect(edit.pegId, [], PART_COLORS[edit.part]);
    sound.cue('click');
    return true;
  }
  /** The board while a peg is in hand: its own sockets are free. */
  function boardWithout(edit: PegEdit) {
    const rest = new Map(boardNow().placements);
    for (const id of socketsFor(cabinet, edit.part, edit.pegId) ?? [edit.pegId]) rest.delete(id);
    return rest;
  }
  function previewPegMove(e: PointerEvent) {
    if (!moving || !canEditBoard()) return null;
    const hit = socketAt(e, pickReach());
    const to = hit !== null && moving.targets.has(hit) ? hit : null;
    if (to !== moving.over) {
      moving.over = to;
      if (to !== null) mechanical('detent');
      const sockets = to === null ? null : socketsFor(cabinet, moving.edit.part, to);
      view.setHover(sockets ?? [], sockets ? moving.edit.part : null);
    }
    if (to === null) return null;
    const p = projected.copy(view.pegPosition(to)).setZ(0.2).project(stage.camera);
    const rect = stage.renderer.domElement.getBoundingClientRect();
    return {
      id: to,
      x: rect.left + ((1 + p.x) * rect.width) / 2,
      y: rect.top + ((1 - p.y) * rect.height) / 2,
    };
  }
  function finishPegMove(edit: PegEdit, to: number | null) {
    if (!moving) return;
    const { home } = moving;
    moving = null;
    comboPaths.clear();
    view.setSockets(null);
    view.setHover([], null);
    view.setInspect(null);
    if (to === null || !canEditBoard() || home !== (mode === 'mint')) return;
    const sockets = socketsFor(cabinet, edit.part, to) ?? [to];
    const combo = comboPath(cabinet, boardWithout(edit), sockets, edit.part, comboRun());
    const cmd = { ...edit, to };
    const ok = home ? mintCommand(cmd, null) : command(cmd, null);
    if (!ok) return;
    seatPegs(sockets);
    const answers = !home && shown ? hazardLinks(cabinet, shown, edit.part, sockets) : [];
    if (answers.length) {
      armHazards(answers);
      syncBoard();
      comboPaths.join(
        answerPaths(answers),
        ({ to }) => {
          const answer = answers.find((l) => l.target === to)!;
          strikeHazard(answer, answer === answers[0]);
          const { title, detail } = linkWords(answers);
          if (answer === answers[0]) announcer.toast(`${title} · ${detail}`);
        },
        1.6,
      );
      return;
    }
    if (!combo) return;
    const { fresh, count, total } = comboLog.find(combo.effect);
    const { name, color } = PAIR_RULES[combo.effect];
    comboPaths.join(
      [{ from: combo.socket, to: combo.partner, colour: color }],
      () => {
        strikeCombo(combo);
        announcer.toast(fresh ? `New combo · ${name} · ${count} of ${total} found` : name);
      },
      1.6,
    );
  }
  const pegAt = (event: PointerEvent): number | null => {
    const item = placingItem();
    if (!item) return null;
    return nearestPeg(
      stage.camera,
      stage.renderer.domElement,
      event.clientX,
      event.clientY,
      candidatesOf(item),
      (id) => view.pegPosition(id),
      pickReach(),
    );
  };
  board.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !placingItem()) return;
    const id = pegAt(event);
    if (id !== selectedSocket) hoverSocket(id);
  });
  const pegIds = pegs.map((p) => p.id);
  const socketAt = (event: MouseEvent, reach: number) =>
    nearestPeg(
      stage.camera,
      stage.renderer.domElement,
      event.clientX,
      event.clientY,
      pegIds,
      (id) => view.pegPosition(id),
      reach,
    );
  function tappedSpecialPeg(event: MouseEvent): number | null {
    // Pick the nearest socket first so a special peg cannot steal taps on a neighbouring plain peg.
    const hit = socketAt(event, Math.max(22, pickReach()));
    if (hit === null) return null;
    const installed = mode === 'mint' ? mint.state().placements : shown?.placements;
    if (installed?.some((part) => part.pegId === hit)) return hit;
    if (
      mode === 'game' &&
      (shown?.stamps?.some((stamp) => stamp.pegId === hit) ||
        (shown && boardHazards(shown).some((hazard) => hazard.pegId === hit)))
    )
      return hit;
    return null;
  }
  board.addEventListener('click', (event) => {
    if (mode !== 'mint' || modals.isOpen() || placingItem()) return;
    const pocket = hopper.coolingSlotAt(event, stage.camera, stage.renderer.domElement);
    if (pocket !== null && (mint.state().readyAt[pocket] ?? 0) > Date.now()) {
      mintCommand({ type: 'queueChip', slot: pocket, now: Date.now() }, 'click');
      return;
    }
    const mouthChute = hopper.mouthAt(event, stage.camera, stage.renderer.domElement);
    if (mouthChute !== null) {
      sound.unlock();
      sound.cue('click');
      selectMintChute(mouthChute);
      return;
    }
    const peg = tappedSpecialPeg(event);
    if (peg !== null) {
      openPeg(peg);
      return;
    }
    const chutes = Array.from({ length: cabinet.chutes }, (_, i) =>
      frame.toWorld(chuteX(cabinet, i), cabinet.launchY, 0),
    );
    sound.unlock();
    selectMintChute(nearestByX(stage.camera, stage.renderer.domElement, event.clientX, chutes));
    launchMint();
  });
  const specialPegAt = (event: MouseEvent): number | null => {
    if (placingItem() || modals.isOpen() || playing !== 'none') return null;
    const ids = new Set<number>();
    if (mode === 'mint') {
      for (const p of mint.state().placements) ids.add(p.pegId);
    } else if (
      mode === 'game' &&
      shown &&
      (shown.phase === 'aiming' || shown.phase === 'workshop')
    ) {
      for (const p of shown.placements) ids.add(p.pegId);
      for (const s of shown.stamps ?? []) ids.add(s.pegId);
      for (const h of boardHazards(shown)) ids.add(h.pegId);
    }
    if (ids.size === 0) return null;
    return nearestPeg(
      stage.camera,
      stage.renderer.domElement,
      event.clientX,
      event.clientY,
      [...ids],
      (id) => view.pegPosition(id),
      pickReach() * 0.72,
    );
  };
  // Drawn in the strip under the board. The board itself takes the press.
  const steerPads = el('div', 'steer-pads');
  steerPads.hidden = true;
  steerPads.setAttribute('aria-hidden', 'true');
  steerPads.append(el('span', '', 'Hold to lean'), el('span', '', 'Hold to lean'));
  board.append(steerPads);
  bindSteering(board, steering, canSteer, (at) => {
    if (!at) return steerRibbon.drop();
    steerRibbon.hold(at.x, at.y);
    if (steerLearned || practice || steerLessons >= STEER_LESSONS) return;
    steerLearned = true;
    steerLessons++;
    writeText(STEER_LESSONS_KEY, JSON.stringify({ drops: steerLessons }));
  });
  // A stray tap on the cabinet or gallery must neither dismiss the preview nor operate the board.
  const showcasePress = (event: Event): void => {
    if (!showcase || modals.isOpen()) return;
    const { target } = event;
    if (target instanceof Node && showcasePlate.element.contains(target)) return;
    const onBoard = target instanceof Node && board.contains(target);
    const onFrame = target instanceof Element && target.closest('.vitrine-frame') !== null;
    if (!onBoard && !onFrame) return;
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener('pointerdown', showcasePress, true);
  window.addEventListener('click', showcasePress, true);
  board.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    boardPress = null;
    if (
      event.target !== board ||
      !meter ||
      mode !== 'game' ||
      modals.isOpen() ||
      announcer.showing() ||
      vitrine.relicAt(event) !== null ||
      tappedSpecialPeg(event) !== null
    )
      return;
    boardPress = { pointer: event.pointerId, at: meterAt, held: true };
  });
  window.addEventListener(
    'pointerup',
    (event) => {
      if (boardPress?.pointer === event.pointerId) boardPress.held = false;
    },
    true,
  );
  window.addEventListener(
    'pointercancel',
    (event) => {
      if (boardPress?.pointer === event.pointerId) boardPress = null;
    },
    true,
  );
  window.addEventListener('blur', () => {
    boardPress = null;
  });
  board.addEventListener('click', (event) => {
    if (mode === 'mint' || modals.isOpen() || placingItem()) return;
    if ((event.target as HTMLElement).closest('.peg-inspector')) return;
    const vitrineRelic = vitrine.relicAt(event);
    if (vitrineRelic !== null) {
      sound.unlock();
      sound.cue('click');
      openVitrineCard(vitrineRelic);
      return;
    }
    if (mode !== 'game' || event.target !== board) return;
    if (!heatmap.overlay.hidden) {
      const hit = socketAt(event, pickReach());
      if (hit !== null) heatmap.inspect(hit);
      return;
    }
    const peg = tappedSpecialPeg(event);
    if (peg !== null) {
      openPeg(peg);
      return;
    }
    if (meter) {
      clearInspect();
      const press = boardPress;
      boardPress = null;
      const matches =
        event.detail > 0 && press && (!('pointerId' in event) || event.pointerId === press.pointer);
      launch(matches ? press.at : meterAt);
    }
  });
  board.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !heatmap.overlay.hidden || showcase) return;
    const overVitrine = vitrine.relicAt(event) !== null;
    const overSpecial = !placingItem() ? specialPegAt(event) : null;
    board.classList.toggle('is-over-magnet', overVitrine || overSpecial !== null);
    if (!placingItem() && !inspectPinned) {
      if (overSpecial !== inspectedPeg) inspectPeg(overSpecial, false);
    }
  });
  board.addEventListener('pointerleave', () => {
    if (!inspectPinned && !showcase) clearInspect();
  });
  board.addEventListener('click', (event) => {
    if (!placingItem() || modals.isOpen()) return;
    const card = vitrine.relicAt(event);
    if (card && placingItem()?.stamp) {
      openVitrineCard(card);
      return;
    }
    const id = pegAt(event as PointerEvent);
    if (id === null) return;
    // A mouse previews on hover, so its click places. A tap selects first, showing the preview;
    // Place (or a second tap on the same socket) confirms.
    const mouse = (event as PointerEvent).pointerType === 'mouse';
    if (!mouse && id !== selectedSocket) {
      hoverSocket(id);
      return;
    }
    hoverSocket(id);
    void tryPlace(id);
  });

  /** Arrow keys while placing: left/right through the sockets, up/down between rows. */
  function moveSocket(dx: number, dy: number): void {
    const item = placingItem();
    if (!item) return;
    const ids = candidatesOf(item);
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

  // The Mint
  const airborneSlots = (): Set<number> => new Set(airborne.keys());
  const inFlight = (): number => {
    let brass = 0;
    for (const flight of airborne.values()) brass += flight.brass;
    return brass;
  };
  /** Brass that has landed and been collected (the bank less what is in the air). */
  const shownBrass = (): number => mint.state().brass - inFlight() - pendingAway;
  const shownLifetime = (): number => mint.state().lifetime - inFlight() - pendingAway;

  /** The next chip the hopper takes: round the rack from the last one, skipping the air. */
  function nextSlot(): number | null {
    return nextHopperSlot(
      mint.state(),
      lastSlot,
      { size: airborne.size, has: (slot) => airborne.has(slot) || hopper.isReturning(slot) },
      Date.now(),
    );
  }

  /** Landed brass per second over the last 20 seconds. */
  function mintRate(): number {
    while (landed.length > 0 && landed[0]!.at < mintClock - 20) landed.shift();
    const span = Math.max(5, Math.min(20, mintClock - mintSince));
    return landed.reduce((sum, entry) => sum + entry.brass, 0) / span;
  }

  let updateUpgradeFunds: ((funds: number) => void) | undefined;
  function renderMint(): void {
    const state = mint.state();
    updateUpgradeFunds?.(shownBrass());
    const placing = mintPendingPack !== null;
    app.dataset.phase = placing ? 'placing' : 'mint';
    document.body.dataset.phase = placing ? 'placing' : 'mint';
    aim.element.hidden = true;
    workshop.panel.hidden = true;
    workshop.placeBar.hidden = !placing;
    if (mintPendingPack) {
      workshop.updatePlacing(
        mintPlacingModel(
          cabinet,
          mintPendingPack.part,
          SEAL_SHOP.partRuns,
          placementMap(state.placements),
          selectedSocket,
        ),
      );
    }
    aim.update({
      chute: state.chute,
      chutes: cabinet.chutes,
      action: manualSlot !== null || nextSlot() === null ? 'wait' : 'drop',
      twin: activeMintBoost(state, Date.now()) === 'doubleDiscs',
      chutesEnabled: true,
    });
    mintView.update(
      mintModel(state, {
        brass: shownBrass(),
        lifetime: shownLifetime(),
        airborne: airborneSlots(),
        rate: mintRate(),
        contract: contractLabel,
        now: Date.now(),
      }),
    );
  }

  /** Run a Mint command and show the result. False if it was refused. */
  function mintCommand(cmd: MintCommand, cue: UiCue | null): boolean {
    if (mode !== 'mint') return false;
    sound.unlock();
    const result = mint.dispatch(cmd);
    if (result.rejected) {
      sound.cue('deny');
      announcer.toast(result.rejected);
      render();
      return false;
    }
    if (cmd.type === 'upgradeCard') mechanical('forge');
    else if (cue) sound.cue(cue);
    render();
    return true;
  }

  function mergeChips(from: number, to: number, expectedTier: number): void {
    if (airborne.has(from) || airborne.has(to)) return;
    // The screen's level is the landed one, which can trail the banked one.
    const tier = mint.state().rack[from];
    const next = tier === null || tier === undefined ? undefined : TIERS[tier + 1];
    if (next && levelFor(shownLifetime()) < next.level) {
      sound.cue('deny');
      announcer.toast(`Reach level ${next.level} to mint ${next.name}`);
      return;
    }
    const fee = MINT.mergeFees[expectedTier];
    if (fee !== undefined && shownBrass() < fee) {
      sound.cue('deny');
      announcer.toast(`Merge costs ${brassText(fee)} brass`);
      return;
    }
    mintView.merge(from, to, () => mintCommand({ type: 'merge', from, to, expectedTier }, 'place'));
  }

  function selectMintChute(chute: number): void {
    if (mode !== 'mint' || chute < 0 || chute >= cabinet.chutes) return;
    mint.dispatch({ type: 'selectChute', chute });
    render();
  }

  /** Release the next chip now (the hopper, a tap, Space or the Drop key). */
  function launchMint(manual = true): void {
    if (mode !== 'mint' || manualSlot !== null) return;
    if (manual && (mintPendingPack || modals.isOpen())) return;
    const slot = nextSlot();
    if (slot === null) return;
    const initial = mint.state();
    const tier = initial.rack[slot]!;
    const now = Date.now();
    const boost = activeMintBoost(initial, now);
    const result = mint.dispatch({ type: 'drop', slot, now });
    if (result.rejected || !result.drop || result.brass === undefined) return;
    if (manual) manualSlot = slot;
    album.collect(initial.placements.map((p) => p.part));
    let crossed = false;
    lastSlot = slot;
    hopperWait = hopperInterval(mint.state().hopperLevel) / 1000;
    const finish = mintFinish(tier, result.state.skin);
    const ring = TIER_FINISHES[finish]!.ring;
    let landingColour = ring[0]!;
    const first = result.drop.tracks[0]!;
    const feedSeconds = hopper.feed(
      slot,
      frame.toWorld(first.xs[0]!, first.ys[0]!, DISC_Z),
      prefs.reducedMotion,
    );
    const lane = flights.launch(
      result.drop,
      finish,
      {
        onEvent: (event, at) => {
          if (event.kind === 'cross') {
            const first = !crossed;
            crossed = true;
            sound.event(event);
            return director.mintCross(event, finish, first);
          }
          director.onEvent(event, TIER_FINISHES[finish]!.colour);
          if (event.kind === 'bin') {
            landingColour = ring[event.face] ?? ring[0]!;
            landingAt.set(at, view.binPosition(event.row, event.bin));
          }
          if (event.kind === 'contact' || event.kind === 'bin') sound.event(event);
          // Space the estimates across all lanes so several simultaneous hits stay legible.
          if (event.kind === 'contact' && event.ops.length && mintClock >= nextMintHitLabel) {
            nextMintHitLabel = mintClock + 0.28;
            const estimate = launchBrass(
              initial,
              settle(event.dropAfter ?? event.after).payout,
              crossed,
              tier,
              boost,
            );
            popups.word(
              view.pegPosition(event.pegId),
              `≈${brassText(estimate)}`,
              'popup-mint-hit',
              ring[event.face] ?? ring[0]!,
            );
          }
        },
        returnsToHopper: true,
        onLand: (_, at) => land(slot, at, landingColour),
      },
      feedSeconds,
    );
    airborne.set(slot, {
      deadline: result.state.readyAt[slot] ?? 0,
      lane,
      brass: result.brass,
    });
    render();
  }

  function land(slot: number, lane: number, colour: string): void {
    const flight = airborne.get(slot);
    if (!flight || flight.lane !== lane) return;
    airborne.delete(slot);
    mint.dispatch({
      type: 'landChip',
      slot,
      deadline: flight.deadline,
      now: Date.now(),
      brass: flight.brass,
    });
    landed.push({ at: mintClock, brass: flight.brass });
    const at = landingAt.get(lane);
    landingAt.delete(lane);
    if (slot === manualSlot) manualSlot = null;
    mintView.pulseBank();
    announceLevel();
    render();
    if (at) {
      popups.word(at, `+${brassText(flight.brass)}`, 'popup-brass', colour);
      if (!prefs.reducedMotion) hopper.receive(slot, at);
    }
  }

  /** A banner when the landed lifetime brass reaches a new level. */
  function announceLevel(): void {
    const level = levelFor(shownLifetime());
    if (level > shownLevel) {
      shownLevel = level;
      sound.cue('clear');
      void announcer.banner({
        number: String(level).padStart(2, '0'),
        kicker: 'The Mint',
        title: 'MINT LEVEL',
        detail: levelUnlocks(level).join(' · '),
        tone: 'clear',
        duration: 2100,
      });
    }
  }

  // Keep heartbeat and visibility events in chronological order, even during calibration.
  let pendingReturn: Promise<void> | null = null;
  function queueMintTime(action: () => void | Promise<void>): void {
    const job = pendingReturn ? pendingReturn.then(action) : action();
    if (!job) return;
    const done = job.finally(() => {
      if (pendingReturn === done) pendingReturn = null;
    });
    pendingReturn = done;
  }

  function markSeen(): void {
    heartbeat = 0;
    const now = Date.now();
    queueMintTime(() => {
      mint.dispatch({ type: 'seen', now });
    });
  }

  function collectAway(practiceScore?: number): void {
    const now = Date.now();
    const visit = generation;
    heartbeat = 0;
    queueMintTime(() => {
      if (mint.refresh()) return;
      const before = mint.state();
      const show = (report?: AwayReport) => {
        if (mode === 'mint' && generation === visit) showAway(before, report, practiceScore);
      };
      if (!before.seenAt || now - before.seenAt < MINT.away.minSeconds * 1000) {
        show(mint.dispatch({ type: 'collectAway', now }).away);
        return;
      }
      return measureAway(before, now).then((report) => {
        if (!report) return;
        const result = mint.dispatch({
          type: 'creditAway',
          from: before.seenAt,
          seed: before.seed,
          now,
          report,
        });
        show(result.away);
      });
    });
  }

  function showAway(before: MintState, report?: AwayReport, practiceScore?: number): void {
    if (practiceScore !== undefined) {
      const welcome = modals.open({
        title: 'Book II · The Mint',
        fullPage: true,
        body: mintIntroBody(
          practiceScore,
          report && report.brass > 0 ? brassText(report.brass) : null,
          () => welcome.close(),
          () => {
            welcome.close();
            openTutorial();
          },
        ),
      });
      if (report && report.brass > 0) {
        mintView.pulseBank();
        render();
      }
      return;
    }
    if (!report || report.brass <= 0) return;
    // A second absence while the first is still on screen: collect the first.
    awayModal?.close();
    pendingAway += report.brass;
    sound.cue('round');
    const modal = modals.open({
      title: 'Mint earnings',
      className: 'modal-small modal-away',
      body: awayBody(awayModel(report, before), () => modal.close()),
      onClose: () => {
        if (awayModal === modal) awayModal = null;
        releaseAway();
      },
    });
    awayModal = modal;
  }

  /** Put collected away brass on the bank on screen. */
  function releaseAway(): void {
    if (pendingAway === 0) return;
    pendingAway = 0;
    if (mode !== 'mint') return;
    sound.cue('buy');
    mintView.pulseBank();
    announceLevel();
    render();
  }

  /** Stop the Mint's flights when leaving it. Their brass is already in the bank. */
  function leaveMint(): void {
    if (mode !== 'mint') return;
    mintPendingPack = null;
    selectedSocket = null;
    view.setHover([], null);
    markSeen();
    pendingAway = 0;
    flights.clear();
    hopper.clear();
    airborne.clear();
    manualSlot = null;
    nextMintHitLabel = 0;
    landingAt.clear();
    director.reset();
    mintView.reset();
  }

  function switchBoard(entry: CabinetEntry, nextCabinet: string): boolean {
    if (cabinet.id === nextCabinet) return false;
    if (!controller.retrySave()) {
      announcer.toast('Save your Contract before switching boards.');
      return true;
    }
    if (!reloadCabinet(entry))
      announcer.toast('Could not switch boards. Enable session storage and try again.');
    return true;
  }

  function enterMint(): void {
    if (switchBoard('mint', mint.state().cabinetId)) return;
    controller.syncRewards();
    closeRunGuide();
    endShowcase();
    generation++;
    skip();
    clearLanded();
    modals.closeAll();
    announcer.clear();
    menu.hide();
    paused = false;
    pauseModal = null;
    mode = 'mint';
    lastDrop = undefined;
    shown = null;
    busy = false;
    status = '';
    director.reset();
    director.setCalm(true);
    hopperWait = 0.8;
    mintSince = mintClock;
    landed.length = 0;
    shownLevel = levelFor(shownLifetime());
    contractLabel = contractHint(controller.savedRun());
    render();
    const waiting = readText(MINT_INTRO_KEY);
    if (waiting) writeText(MINT_INTRO_KEY, '');
    collectAway(waiting && Number.isFinite(Number(waiting)) ? Number(waiting) : undefined);
  }

  function openSealShop(): void {
    let modal: Modal | null = null;
    const shop = sealShop(
      () => mint.state(),
      (cmd) => mintCommand(cmd, cmd.type === 'openPack' ? 'flip' : 'buy'),
      (index, part) => {
        modal?.close();
        mintPendingPack = { index, part };
        selectedSocket = null;
        orientation = undefined;
        view.setHover([], null);
        view.setFieldPreview(null);
        sound.cue('click');
        render();
      },
      () => modal?.close(),
    );
    const timer = window.setInterval(shop.update, 1000);
    modal = modals.open({
      title: 'Book V · Avante Garde Carde Shoppe',
      fullPage: true,
      body: shop.body,
      onClose: () => window.clearInterval(timer),
    });
  }

  function openContracts(): void {
    sound.unlock();
    const saved = controller.savedRun();
    const modal = modals.open({
      title: 'PLÖNK',
      className: 'modal-small modal-contract',
      body: contractBody(
        saved ? contractHint(saved) : null,
        lastChoice(),
        controller.records().ladder,
        ALL_STEPS,
        {
          onContinue: () => {
            modal.close();
            continueContract();
          },
          onNewContract: (choice) => {
            modal.close();
            rememberChoice(choice);
            void newContract(choice);
          },
        },
      ),
    });
  }

  // Screens
  /** The opaque quota page owns the screen until it yields to the playable board. */
  function announceRound(afterOpen?: () => void): void {
    if (!shown) return;
    const opening = shown;
    const owner = generation;
    const intro = roundIntroModel(opening);
    sound.cue('round');
    announcer.clear();
    status = '';
    quotaOpen = true;
    render();
    let timer = 0;
    const opened = roundIntroPage(intro, () => modal.close());
    const modal = modals.open({
      title: intro.label || intro.title,
      body: opened.page,
      fullPage: true,
      className: 'modal-round-clear',
      onClose: () => {
        window.clearTimeout(timer);
        if (generation !== owner) return;
        quotaOpen = false;
        clearSparkle();
        if (mode !== 'game' || shown !== opening) return;
        render();
        // The workshop may have previewed the next finish behind an opaque page.
        if (opening.stage === 1) view.revealFinish();
        const boss = roundInfo(opening.round, opening.seed).boss;
        if (boss && opening.stage === 1) {
          bossEntrance(opening, intro.title, intro.detail, () => {
            if (generation !== owner || shown !== opening) return;
            render();
            afterOpen?.();
          });
          return;
        }
        // Saved boards retain their exact layout, including runs from before the fixed plan.
        const added = planHazards(
          opening.round,
          cabinet,
          opening.placements,
          termsOf(opening.rung).hazardsEarly,
        ).addition;
        if (
          added &&
          opening.hazards.some((h) => h.pegId === added.pegId && h.hazard === added.hazard)
        ) {
          if (prefs.flashes && !prefs.reducedMotion)
            view.flashPeg(added.pegId, 2.2, HAZARD_COLORS[added.hazard]);
          sound.cue('punch');
          announcer.toast(penaltyLabel(added));
        }
        afterOpen?.();
      },
    });
    timer = window.setTimeout(
      () => modal.close(),
      ROUND_INTRO_MS + (intro.detail || intro.objective ? 2300 : intro.endless?.label ? 1100 : 0),
    );
  }

  function startGame(run: RunState, intro: boolean, afterOpen?: () => void): void {
    print = savedPrint(
      readJson('run-print/v1', {
        seed: 0,
        cabinetId: '',
        number: 0,
        round: 0,
        route: [],
        points: 0,
        relics: [],
        pegs: [],
      }),
      run,
    );
    moments.clear();
    lossNote = '';
    contributions = loadContributions(run);
    closeRunGuide();
    leaveMint();
    endShowcase();
    generation++;
    partReveal = null;
    quotaOpen = false;
    skip();
    clearLanded();
    modals.closeAll();
    announcer.clear();
    menu.hide();
    mode = 'game';
    // Resuming directly from the title or a cabinet reload bypasses the Mint.
    director.setCalm(false);
    lastDrop = undefined;
    shown = run;
    tally = run.phase === 'aiming' ? START_TALLY : null;
    hud.showSource(null);
    openLastReceipt = null;
    audited = null;
    busy = false;
    status = '';
    if (intro && run.phase === 'aiming') {
      announceRound(afterOpen);
    } else {
      render();
      if (!run.daily && (run.phase === 'won' || run.phase === 'lost')) openEnd();
    }
  }

  function continueContract(afterOpen?: () => void): void {
    sound.unlock();
    const saved = controller.savedRun();
    if (saved && switchBoard('contract', saved.cabinetId)) return;
    const run = controller.resume();
    if (!run) {
      announcer.toast('That save could not be read.');
      enterMint();
      return;
    }
    startGame(run, run.phase === 'aiming' && run.dropIndex === 0, afterOpen);
  }

  // The daily board
  function dailyNews() {
    const today = dayNumber(new Date());
    const result = daily.result(today);
    const streak = dailyStreak(daily.results(), today);
    return {
      name: dailyName(today),
      news: result
        ? `${score(result.score)} · ${result.score >= result.goal ? 'Goal beaten' : 'Played'}`
        : daily.resume(today)
          ? `${daily.run()!.dropsLeft} of ${DAILY.drops} drops left`
          : streak
            ? `One try · ${streak} ${streak === 1 ? 'day' : 'days'} in a row`
            : `${DAILY.drops} drops · One try`,
    };
  }

  function openDaily(): void {
    if (switchBoard('daily', STARTER_CABINET.id)) return;
    const today = dayNumber(new Date());
    // Resuming settles a drop left falling, which can finish the try.
    const going = daily.resume(today);
    if (going) return startDaily(going);
    if (daily.result(today)) return showDailyResult(today);
    const { relics, dropsLeft } = dailyBoard(today);
    let board: RunState | null = null;
    const intro = dailyIntroBody(
      { relics: relics.map((id) => ({ id, name: RELICS[id].name })), drops: dropsLeft },
      {
        onCard: (id) => openVitrineCard(id),
        onPlay: () => {
          if (!board) return;
          // Another tab may have played it while this page was open.
          if (daily.resume(today) || daily.result(today)) {
            modals.closeAll();
            return openDaily();
          }
          sound.unlock();
          startDaily(daily.start(board));
        },
      },
    );
    let cancel = () => {};
    modals.open({
      title: `${dailyName(today)} · ${dayLabel(today)}`,
      className: 'modal-small modal-daily',
      body: intro.body,
      onClose: () => cancel(),
    });
    cancel = prepareDaily(today, (ready) => {
      board = ready;
      intro.ready(ready.daily!.goal);
    });
  }

  const dayLabel = (day: number): string =>
    dayDate(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

  function startDaily(run: RunState): void {
    if (!prefs.reducedMotion) stage.glide();
    startGame(run, false);
    status = `Goal ${score(runQuota(run))} in ${run.dropsLeft} drops`;
    render();
  }

  function showDailyResult(day: number): void {
    const result = daily.result(day);
    if (!result) return showMenu();
    const all = daily.results();
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const minutes = Math.max(1, Math.ceil((midnight.getTime() - now.getTime()) / 60_000));
    const streak = dailyStreak(all, day);
    // The board's own replays are held until the player leaves it.
    const best = [...histories.values()]
      .filter(canClip)
      .reduce<Journey | null>((a, b) => (a && a.score.points >= b.score.points ? a : b), null);
    const inGame = mode === 'game';
    const link = `${location.origin}${location.pathname}`;
    modals.open({
      title: `${dailyName(day)} · ${dayLabel(day)}`,
      className: 'modal-small modal-daily',
      dismissable: !inGame,
      body: dailyResultBody(
        {
          score: result.score,
          goal: result.goal,
          drops: result.drops,
          streak,
          played: all.length,
          beaten: all.filter((r) => r.score >= r.goal).length,
          next: `${Math.floor(minutes / 60)} h ${minutes % 60} min`,
        },
        {
          onClip: inGame && best ? () => shareClip(best) : null,
          onShare: (note) => void shareText(dailyShareText(result, streak, link), note),
          onDone: () => (inGame ? showMenu() : modals.closeAll()),
        },
      ),
    });
  }

  async function newContract(choice: RunChoice): Promise<void> {
    sound.unlock();
    const saved = controller.savedRun();
    if (saved) {
      const ok = await confirm(
        modals,
        'New Game?',
        'This replaces your saved game.',
        'New Game',
        true,
      );
      if (!ok) return;
    }
    await startNewRun(choice);
  }

  async function startNewRun(
    { board, rung }: RunChoice = { board: 'starter', rung: 1 },
    seed = contractSeed(),
    /** Set to repeat a run's offers; otherwise whatever the records leave locked. */
    locked: readonly CollectibleId[] | undefined = ALL_STEPS ? [] : undefined,
  ): Promise<void> {
    let run: RunState;
    try {
      const error = mint.refresh();
      if (error) throw Error(error);
      const state = mint.state();
      // The first board is whichever layout of it the Mint still has.
      const cabinetId = board === 'starter' ? state.cabinetId : board;
      const starter = startContract(seed, cabinetById(cabinetId), undefined, rung);
      const pick = inventionsFor(state, cabinetId).length
        ? await chooseInvention(modals, state, starter, false)
        : null;
      if (pick === undefined) {
        if (mode === 'menu' && !guide) showMenu();
        else if (shown?.phase === 'lost' || shown?.phase === 'won') openEnd();
        return;
      }
      run = controller.start(seed, pick ?? undefined, cabinetId, rung, locked);
    } catch (error) {
      enterMint();
      announcer.toast(error instanceof Error ? error.message : 'Could not start the Contract.');
      return;
    }
    if (switchBoard('contract-new', run.cabinetId)) return;
    startGame(run, true, introduceBoard);
  }

  function introduceBoard(): void {
    if (!tutorialSeen()) void openTutorial(revealParts);
    else revealParts();
  }

  /**
   * The board opens plain; then each special peg locks into its socket, top row first. The meter
   * and the drop wait for the last one, because the drop is simulated against all of them.
   */
  function revealParts(): void {
    if (!shown || prefs.reducedMotion) return;
    const waiting = [...new Set(shown.placements.map((p) => p.pegId))].sort((a, b) => a - b);
    if (waiting.length === 0) return;
    const owner = generation;
    let timer = 0;
    const later = (step: () => void, ms: number): void => {
      timer = window.setTimeout(() => {
        if (partReveal !== reveal) return;
        if (generation !== owner) partReveal = null;
        else step();
      }, ms);
    };
    const seat = (ids: readonly number[]): void => {
      for (const id of ids) reveal.shown.add(id);
      render();
      for (const id of ids) {
        view.installPeg(id);
        if (prefs.flashes) view.flashPeg(id, 2);
      }
      sound.cue('place');
      if (waiting.length) later(next, PART_REVEAL_STEP_MS);
      else later(open, PART_REVEAL_SETTLE_MS);
    };
    const open = (): void => {
      partReveal = null;
      render();
    };
    const next = (): void => {
      // The Field Guide owns the board while it is open: wait, without redrawing the run.
      if (tutDemo || paused || document.hidden) later(next, PART_REVEAL_STEP_MS);
      else seat(waiting.splice(0, prefs.reducedMotion ? waiting.length : 1));
    };
    const reveal = {
      shown: new Set<number>(),
      hurry: () => {
        if (!waiting.length) return;
        window.clearTimeout(timer);
        seat(waiting.splice(0));
      },
    };
    partReveal = reveal;
    render();
    later(next, PART_REVEAL_DELAY_MS);
  }

  /** The board each place shows: the demo, the player's own Mint, or the Shöppe's wares. */
  function titlePegs(): ReadonlyMap<number, PartId> {
    if (titlePlace === 'mint' && mint.state().cabinetId === cabinet.id)
      return placementMap(mint.state().placements);
    return titlePlace === 'shoppe' ? shopWares : demoPlacements;
  }

  function showTitle(): void {
    const saved = controller.savedRun();
    const home = mint.state();
    const waiting = home.seenAt > 0 && Date.now() - home.seenAt >= MINT.away.minSeconds * 1000;
    const packs = Math.floor(home.seals / SEAL_SHOP.packPrice) + (home.pendingPack ? 1 : 0);
    // Also on arrival: the page a browser had kept can be older than the site.
    freshBuild.check();
    menu.show({
      place: titlePlace,
      saved: saved ? contractHint(saved) : null,
      news: {
        mint: home.brass
          ? `${compactScore(home.brass)} brass${waiting ? ' · More waiting' : ''}`
          : waiting
            ? 'Brass waiting'
            : 'Earns while you are away',
        shoppe:
          `${score(home.seals)} ${home.seals === 1 ? 'seal' : 'seals'}` +
          (packs ? ' · Peg Pack ready' : ''),
      },
      ready: { mint: waiting, shoppe: packs > 0 },
      open: placesOpen(),
      daily: placesOpen() ? dailyNews() : null,
    });
  }

  function endTurn(): void {
    titleTurn.reset();
    stage.setSpin(0);
    menu.setTurn(0);
  }

  const PLACE_INKS: Record<TitlePlace, readonly string[]> = {
    plonk: PLONK_INKS,
    mint: GOLD_INKS,
    shoppe: ['#b98af0', '#fff6e2', '#74d394'],
  };
  /** Show the next place round the loop. Called while the board is edge on. */
  function swapTitle(step: 1 | -1): void {
    const at = TITLE_PLACES.indexOf(titlePlace) + step;
    titlePlace = TITLE_PLACES[(at + TITLE_PLACES.length) % TITLE_PLACES.length]!;
    generation++;
    skip();
    clearLanded();
    demoWait = 0.5;
    dealTitle();
    stage.revealSky();
    // Edge on, the cabinet is a line of light, and the new place opens out of it.
    const { innerWidth: wide, innerHeight: high } = window;
    const seam = { x: wide / 2, y: high * 0.46, tall: high * 0.3, colours: PLACE_INKS[titlePlace] };
    rays(seam.x, seam.y, PLACE_INKS[titlePlace][0]!, wide * 0.75, 0.7, true);
    for (const side of [0, Math.PI])
      shower({
        ...seam,
        count: 26,
        angle: side,
        spread: 0.35,
        speed: 760,
        life: 0.55,
        gravity: 60,
      });
    shower({ ...seam, count: 22, shape: 'disc', speed: 420, life: 1 });
    showTitle();
    render();
    haptics.action('latch', false);
  }

  function turnTitleTo(place: TitlePlace): void {
    if (!titleReady() || place === titlePlace || titleTurn.busy()) return;
    const count = TITLE_PLACES.length;
    const ahead = (TITLE_PLACES.indexOf(place) - TITLE_PLACES.indexOf(titlePlace) + count) % count;
    const step = ahead === 1 ? 1 : -1;
    if (prefs.reducedMotion) swapTitle(step);
    else if (titleTurn.go(step)) sound.cue('flip');
  }

  function dealTitle(): void {
    const rng = createRng(randomU32());
    shopWares.clear();
    const wares = rng.shuffle(RARE_PEGS);
    // Clear of the name and the prompt across the middle.
    const middle = (peg: (typeof pegs)[number]) => Math.abs(peg.y / cabinet.height - 0.55) < 0.24;
    const spots = pegs.filter((peg, i) => i % 3 === 1 && !middle(peg));
    // A linked pair needs its own second socket, so only single pegs go on show.
    const single = wares.filter((part) => socketsFor(cabinet, part, spots[0]!.id)?.length === 1);
    spots.forEach((peg, i) => {
      if (single.length) shopWares.set(peg.id, single[i % single.length]!);
    });
    titleGallery = [rng.pick(SAVANT_IDS), ...rng.shuffle(RELIC_IDS).slice(0, GALLERY_SLOTS - 1)];
  }

  function showMenu(): void {
    // The title faces the place the player just left, unless there is no way to turn from it yet.
    titlePlace = mode === 'mint' && placesOpen() ? 'mint' : 'plonk';
    moments.clear();
    leaveMint();
    endShowcase();
    generation++;
    skip();
    clearLanded();
    modals.closeAll();
    announcer.clear();
    paused = false;
    pauseModal = null;
    mode = 'menu';
    lastDrop = undefined;
    shown = null;
    busy = false;
    director.setCalm(true);
    demoWait = 0.4;
    dealTitle();
    showTitle();
    render();
  }

  function openPeg(id: number, forged = false): void {
    clearInspect();
    const home = mode === 'mint';
    if (!home && (mode !== 'game' || !shown)) return;
    const run = home ? null : shown;
    const installed = home ? mint.state().placements : run!.placements;
    const entry = installed.find((p) => p.pegId === id);
    const part = entry?.part;
    const rank = entry?.rank ?? 0;
    const stamp = run?.stamps?.find((s) => s.pegId === id)?.stamp;
    const hazard = run ? boardHazards(run).find((h) => h.pegId === id)?.hazard : undefined;
    const peg = pegs[id]!;
    const name = part
      ? PARTS[part].name
      : hazard
        ? HAZARDS[hazard].name
        : stamp
          ? STAMPS[stamp].name + ' peg'
          : 'Glass ring';
    const art = part ? itemArt(part) : hazard ? pegMark(hazard) : stamp ? itemArt(stamp) : null;
    const runs = home ? mint.state().placements.find((p) => p.pegId === id)?.runsLeft : undefined;
    const position = [
      `Row ${peg.row + 1}, peg ${peg.col + 1}`,
      part ? (rank === PLONK_RANK ? 'PLONKed' : `Rank ${rank}`) : null,
      runs === undefined
        ? home && part
          ? 'Permanent'
          : null
        : `${runs} ${runs === 1 ? 'use' : 'uses'} left`,
    ]
      .filter(Boolean)
      .join(' · ');
    const summary = part
      ? (rank ? 'Base effect: ' : '') + PARTS[part].summary
      : hazard
        ? hazardSummary(hazard, run)
        : `Blue +${PLAIN_PEG.cobaltChips} base · Red +${formatMilli(PLAIN_PEG.vermilionMultMilli)} mult. Above 1,000 base or ×20, the matching gain scales up to 3 times per chip here.`;
    const facts = part ? pegStats(part, rank) : [];
    if (run && part === 'supernovaPeg' && playing === 'none')
      facts.unshift(pegGuide(part, run, lastDrop, id, rank));
    if (hazard && run) {
      const plan = encounter(run, cabinet);
      const counter = HAZARD_COUNTER[hazard];
      const guards = forecast?.guards ?? forecastGuards(cabinet, run, hazardMap(boardHazards(run)));
      const source = guards.get(id);
      const { active, ranks } = activeBoard(cabinet, run);
      const calm = (
        forecast?.calms ?? hazardCalms(cabinet, active, hazardMap(boardHazards(run)), ranks)
      ).get(id);
      if (source !== undefined)
        facts.push(
          PARTS[counter].name +
            ' protects this hazard from row ' +
            (pegs[source]!.row + 1) +
            ', peg ' +
            (pegs[source]!.col + 1) +
            '.',
        );
      else if (calm !== undefined)
        facts.push(
          `A Quotient Peg ${hazard === 'rift' ? 'calms' : 'reverses'} this hazard from row ${pegs[calm]!.row + 1}, peg ${pegs[calm]!.col + 1}.`,
        );
      else
        facts.push(
          counter === 'aegisPeg'
            ? 'Hit Aegis first to carry a shield. An adjacent Quotient Peg reverses the drain.'
            : 'Place ' + PARTS[counter].name + ' beside this hazard.',
        );
      if (run.relics.some((r, i) => r === 'turnabout' && !plan.covered.includes(i)))
        facts.push('Turnabout reverses this hazard on positive launches.');
    }
    if (stamp) facts.push(STAMPS[stamp].name + ' · ' + STAMPS[stamp].summary);
    if (run?.phase === 'workshop' && !home) {
      if (hazard)
        facts.push('Next level · Install a part here to move this hazard to a nearby open socket.');
      const points = contributions?.pegPoints?.[id];
      if (points !== undefined)
        facts.push(
          `This socket last round · ${points > 0 ? '+' : ''}${compactScore(points)} points`,
        );
    }
    const body = pegDetails(art ?? el('i', 'glass-ring-art'), position, summary, facts);
    stampRank(body.querySelector<HTMLElement>('.peg-details-art')!, rank, forged);
    const modal = modals.open({
      title: name,
      body,
      className: 'modal-small peg-popup',
      onClose: () => {
        view.setInspect(null);
        if (forged && part) revealUpgrades([id]);
        if (home) updateUpgradeFunds = undefined;
      },
    });
    if (part) modal.element.dataset.part = part;
    view.setInspect(
      id,
      pegTargets(id, part),
      part ? PART_COLORS[part] : hazard ? HAZARD_COLORS[hazard] : 0xbac5ce,
    );
    if (!part) return;
    if (
      !home &&
      (playing !== 'none' || busy || (run?.phase !== 'aiming' && run?.phase !== 'workshop'))
    ) {
      body.append(el('p', '', 'Edit between drops.'));
      return;
    }
    const map = boardNow().placements;
    if (run?.exhibits?.pawn !== undefined) map.delete(run.exhibits.pawn);
    if (run) for (const id of encounter(run, cabinet).taken) map.delete(id);
    const ends = socketsFor(cabinet, part, id) ?? [id];
    const combo = pegPairs(cabinet, map).find((p) => ends.includes(p.a) || ends.includes(p.b));
    if (combo)
      body.append(
        el(
          'p',
          'item-description intel-link',
          PAIR_RULES[combo.effect].name + ' · ' + PAIR_RULES[combo.effect].detail,
        ),
      );
    const [gain, finish] = upgradeText(part, rank);
    body.append(
      el(
        'p',
        'peg-next item-description',
        rank === PLONK_RANK ? 'PLONK · ' + finish : 'Next · ' + (gain || finish),
      ),
    );
    const actions = el('div', 'peg-detail-actions');
    const price = home
      ? BRASS_COSTS[rank]
      : shown?.workshop?.prizes?.upgrade && rank < PLONK_RANK
        ? 0
        : partUpgradeCost(rank);
    const funds = () => (home ? shownBrass() : (controller.run()?.cash ?? 0));
    const upgrade = button(
      rank === PLONK_RANK
        ? 'Fully upgraded'
        : `${rank === PLONK_RANK - 1 ? 'PLONK' : 'Upgrade'} · ${home ? price!.toLocaleString('en-US') + ' Brass' : money(price!)}`,
      'btn btn-primary',
      () => {
        if (price === undefined || funds() < price) return;
        const ok = home
          ? mintCommand({ type: 'upgradeCard', ability: part, pegId: id, rank }, 'buy')
          : command({ type: 'upgradePart', pegId: id }, 'buy');
        if (ok) {
          modal.close();
          openPeg(id, true);
        }
      },
    );
    const updatePrice = (balance: number) => {
      upgrade.disabled = rank === PLONK_RANK || price === undefined || balance < price;
    };
    updatePrice(funds());
    if (home) updateUpgradeFunds = updatePrice;
    const target: PegEdit = { type: 'editPeg', pegId: id, rank, part };
    const edit = (cmd: PegEdit) => {
      const cue = cmd.to === undefined ? 'place' : null;
      return home ? mintCommand(cmd, cue) : command(cmd, cue);
    };
    const targets = moveTargets(target);
    const move = button('Move', 'btn', () => {
      const source = socketsFor(cabinet, part, id) ?? [id];
      const picker = modals.open({
        title: 'Move ' + name,
        className: 'peg-popup',
        body: pegDestinations(pegs, source, targets, (to) => {
          if (edit({ ...target, to })) {
            picker.close();
            modal.close();
            seatPegs(socketsFor(cabinet, part, to) ?? [to]);
            openPeg(to);
          }
        }),
      });
    });
    move.disabled = !targets.size;
    const remove = button('Delete', 'btn peg-remove', async () => {
      const paired = (socketsFor(cabinet, part, id)?.length ?? 1) > 1;
      if (
        await confirm(
          modals,
          'Delete ' + name + '?',
          paired
            ? 'Remove both ends of this pair and its upgrades?'
            : 'Remove this part and its upgrades?',
          'Delete',
          true,
        )
      ) {
        if (edit(target)) modal.close();
      }
    });
    actions.append(upgrade, move, remove);
    if (part === 'vaneMagnet')
      actions.append(
        button('Rotate', 'btn', () => {
          turnMagnet(id);
          modal.close();
          openPeg(id);
        }),
      );
    if (!run?.daily) body.append(actions);
  }

  // Reveal each purchased rank once, after the modal uncovers the sockets.
  function revealUpgrades(upgraded: Iterable<number>) {
    if (prefs.reducedMotion) return;
    const parts = mode === 'mint' ? mint.state().placements : shown?.placements;
    if (!parts) return;
    const sockets = new Set<number>();
    for (const id of upgraded) {
      const part = parts.find((p) => p.pegId === id)?.part;
      if (part) for (const socket of socketsFor(cabinet, part, id) ?? [id]) sockets.add(socket);
    }
    for (const id of sockets) {
      view.installPeg(id, true);
      if (prefs.flashes) view.flashPeg(id, 1.12, GOLD);
    }
  }

  function openRunCardUpgrades(): void {
    const read = () => {
      const run = controller.run()!;
      return {
        choices: runUpgradeChoices(cabinet, run),
        funds: run.cash,
        free: !!run.workshop?.prizes?.upgrade,
      };
    };
    const upgraded = new Set<number>();
    const body = runUpgradeList(read, (target) => {
      const ok = command({ type: 'upgradeCard', ...target }, 'buy');
      if (ok && target.pegId !== undefined) upgraded.add(target.pegId);
      return ok;
    });
    modals.open({
      title: 'Upgrade cards',
      className: 'leaf-dialog',
      body,
      onClose: () => revealUpgrades(upgraded),
    });
  }

  function openMintPegUpgrades(): void {
    const read = () => {
      const choices = mint.state().placements.flatMap((p) => {
        const ids = socketsFor(cabinet, p.part, p.pegId) ?? [p.pegId];
        if (ids[0] !== p.pegId) return [];
        const location = ids
          .map((id) => {
            const peg = pegs[id]!;
            return `Row ${peg.row + 1}, peg ${peg.col + 1}`;
          })
          .join(' + ');
        const life =
          p.runsLeft === undefined
            ? 'Permanent'
            : `${p.runsLeft} ${p.runsLeft === 1 ? 'use' : 'uses'} left`;
        return [
          { ability: p.part, pegId: p.pegId, rank: p.rank ?? 0, location: location + ' · ' + life },
        ];
      });
      return { choices, funds: shownBrass() };
    };
    const upgraded = new Set<number>();
    const forge = mintPegUpgrades(read, ({ ability, pegId, rank }) => {
      const price = BRASS_COSTS[rank];
      if (pegId === undefined || price === undefined || shownBrass() < price) return false;
      const ok = mintCommand({ type: 'upgradeCard', ability, pegId, rank }, 'buy');
      if (ok) upgraded.add(pegId);
      return ok;
    });
    updateUpgradeFunds = forge.updateFunds;
    modals.open({
      title: 'Upgrade Mint pegs',
      body: forge.body,
      onClose: () => {
        revealUpgrades(upgraded);
        updateUpgradeFunds = undefined;
      },
    });
  }

  function openMintPause(): void {
    if (mode !== 'mint' || modals.isOpen()) return;
    paused = true;
    const modal = modals.open({
      title: 'Mint paused',
      className: 'modal-small modal-pause',
      body: mintMenuBody(mintPauseRows(mint.state()), album.fresh().size, {
        onResume: () => modal.close(),
        onTutorial: () => openTutorial(),
        onHelp: () => openHelp(),
        onSettings: () => openSettings(),
        onRecords: () => openRecords(),
        onIndex: () => openCardIndex(),
        onTitle: () => {
          modal.close();
          showMenu();
        },
      }),
      onClose: () => {
        paused = false;
      },
    });
  }

  function openPause(): void {
    if (mode !== 'game' || pauseModal || !shown) return;
    haptics.stop();
    steering.release();
    deposits.clear();
    controller.retrySave();
    paused = true;
    showUpdate();
    freshBuild.check();
    const activeRound = shown.workshop?.nextRound ?? shown.round;
    const cleared = shown.workshop ? shown.round : Math.max(0, shown.round - 1);
    let seals = (shown.stats.overkillSeals ?? 0) + (shown.stats.endlessSeals ?? 0);
    for (let r = 1; r <= cleared; r++) seals += sealsForRound(r);
    const relics = relicChips(shown.relics);
    pauseModal = modals.open({
      title: 'Paused',
      className: 'modal-small modal-pause',
      body: pauseBody(
        {
          round: shown.daily
            ? dailyName(shown.daily.day)
            : roundTitle(activeRound, shown.seed) +
              (shown.stage && !shown.workshop ? ' · ' + STAGES[shown.stage].name : ''),
          rule: [
            ruleBadge(activeRound, shown.seed, audited, shown.dropIndex, shown)?.detail,
            shown.rung &&
              `${runTag(shown)} · ${LADDER.slice(1, shown.rung)
                .map((step) => step.rule)
                .join(' ')}`,
          ]
            .filter(Boolean)
            .join(' '),
          cash: shown.cash,
          seals,
          seed: shown.seed,
          speed: settings.speed,
          sound: settings.sound,
          indexNews: album.fresh().size,
          daily: !!shown.daily,
        },
        {
          update: pauseUpdate,
          onResume: () => pauseModal?.close(),
          onReceipt: openLastReceipt,
          onRelics: relics.length ? () => openRelics(relics) : null,
          onToggleSpeed: cycleSpeed,
          onToggleSound: () => {
            const next = !settings.sound;
            changeSettings({ ...settings, sound: next });
            return next;
          },
          onTutorial: () => openTutorial(),
          onHelp: () => openHelp(),
          onSettings: () => openSettings(),
          onRecords: () => openRecords(),
          onIndex: () => openCardIndex(),
          onMenu: () => (shown?.daily ? showMenu() : enterMint()),
          onAbandon: () => void abandon(),
        },
      ),
      onClose: () => {
        pauseModal = null;
        paused = false;
      },
    });
  }

  async function abandon(): Promise<void> {
    const ok = await confirm(
      modals,
      'Abandon this run?',
      'Delete this saved game?',
      'Abandon',
      true,
    );
    if (!ok) return;
    controller.abandon();
    enterMint();
  }

  function openSettings(): void {
    modals.open({
      title: 'Settings',
      body: settingsBody(settings, changeSettings, steering),
      onClose: () => steering.observe(),
    });
  }

  function playTutDemo(scene: LiveDemoScene): void {
    if (!tutDemo) return;
    const active = tutDemo;
    const replay = active.scene === scene;
    active.scene = scene;
    active.paused = false;
    active.loopWait = 0;
    active.amount = 0;
    active.player.clearResting();
    hidePaths();
    director.reset();
    director.setCalm(false);
    if (!replay) {
      placementsKey = '';
      extrasKey = '';
      stampsKey = null;
      memoryKey = '';
      socketsKey = '';
      view.setPhased([]);
      view.setPlacements(scene.placements, new Map());
      view.setStamps(scene.stamps);
      view.setFacing(new Map());
      const guards = hazardGuards(cabinet, scene.placements, scene.hazards);
      const reversed = scene.relics.includes('turnabout');
      view.setHazards(scene.hazards, guards, reversed);
      houseMarks.set(scene.hazards, guards, reversed);
      view.setSockets(null);
      view.setHover([], null);
      view.setInspect(scene.inspectPeg);
      view.setSlabs(scene.key === 'relic:lookingGlass' ? scene.drop.memory.lastSlab : null, []);
      view.setJackpots({});
      view.setIdleDiscVisible(false);
      view.showMintChute(false);
      hopper.root.visible = false;
      vitrine.root.visible = scene.relics.length > 0;
      vitrine.setCovered([]);
      vitrine.setRelics(scene.relics, scene.cardStamps);
      makeDisc.setRelics(scene.relics);
      discs.setScale(discRadiusMilli(scene.relics, undefined) / 1000);
      vitrine.setArrangeable(false);
      stage.setHeadroom(vitrine.root.visible ? HOPPER_HEIGHT : 0);
      stage.setTopAligned(false);
      setCabinetScene('game', scene.backdrop);
    }
    houseMarks.reset(scene.hazardStacks);
    director.startDrop();
    const { fromTick, loopAt } = active.windowFor(scene);
    active.loopAt = loopAt;
    for (const [peg, part] of scene.placements)
      view.setPegMemory(
        peg,
        part === 'scalingCore' ? (scene.roundsCleared ?? 0) : (scene.pegMemory?.[peg] ?? 0),
      );
    function applyDemoState(event: LedgerEvent) {
      applyPegMemory(event);
      if (event.kind === 'house') houseMarks.event(event);
      if ('dropAfter' in event && event.dropAfter) active.amount = settle(event.dropAfter).payout;
      else if ('after' in event) active.amount = settle(event.after).payout;
    }
    // Only the printed interval plays. Preceding events contribute to the readout
    // without replaying their sound, flashes, particles or transfers.
    for (const event of scene.drop.ledger) {
      if (event.tick >= fromTick) break;
      view.motifEvent(event, false);
      applyDemoState(event);
    }
    active.player.setSpeed(1.25);
    active.player.start(scene.drop, {
      fromTick,
      waitForLanding: true,
      onEvent(event) {
        director.onEvent(event);
        if ('credits' in event)
          for (const credit of event.credits ?? []) vitrine.pulse(credit.relic);
        applyDemoState(event);
      },
      onFinish() {
        active.amount = scene.drop.settlement.payout;
        if (scene.key === 'page:02-workshop') {
          showPaths(clearRoutes(scene.drop, traceJourneys(scene.drop, 1), false));
        }
        active.loopWait = scene.key === 'page:02-workshop' ? 1.6 : 0.8;
      },
    });
    active.handle?.setLiveReadout(`${score(active.amount)} pts`);
  }

  /** Open the Field Guide; `onClosed` runs once its board has been handed back. */
  let guideLoad: number | null = null;
  async function openTutorial(onClosed?: () => void): Promise<void> {
    if (tutDemo || guideLoad === generation) return;
    const visit = generation;
    guideLoad = visit;
    let modules;
    try {
      modules = await Promise.all([import('../ui/tutorial.ts'), import('./cardDemos.ts')]);
    } catch {
      if (generation === visit) {
        announcer.toast('Could not load the Field Guide. Try opening it again.');
        onClosed?.();
      }
      return;
    } finally {
      if (guideLoad === visit) guideLoad = null;
    }
    if (generation !== visit) return;
    const [{ tutorialBody }, { buildItemDemo, buildPageDemo, demoWindow }] = modules;
    markTutorialSeen();
    const state = {
      scene: null,
      player: createPlayback(discs, cabinet, band.isRiding),
      windowFor: demoWindow,
      amount: 0,
      loopAt: Infinity,
      paused: false,
      loopWait: 0,
      handle: null as TutorialBookHandle | null,
    };
    endShowcase();
    tutDemo = state;
    boardZoom.show(false);
    clearInspect();
    houseVisitors.show(null, null, false);
    app.classList.add('is-tutorial-book');
    let tutModal: Modal | null = null;
    const handle = tutorialBody(
      { hazard: hazardSwatch },
      {
        board,
        onIndex() {
          if (!tutDemo?.scene) return;
          tutDemo.scene = null;
          tutDemo.player.clearResting();
          hidePaths();
          director.reset();
        },
        onShowPage(pageKey) {
          const next = buildPageDemo(pageKey);
          playTutDemo(next);
          return { title: next.title, subtitle: next.subtitle };
        },
        onShowItem(kind, id) {
          const next = buildItemDemo(kind, id);
          playTutDemo(next);
          return { title: next.title, subtitle: next.subtitle };
        },
        onReplay() {
          if (tutDemo?.scene) playTutDemo(tutDemo.scene);
        },
        onTogglePause() {
          if (!tutDemo) return false;
          tutDemo.paused = !tutDemo.paused;
          return tutDemo.paused;
        },
      },
      () => tutModal?.close(),
    );
    state.handle = handle;
    tutModal = modals.open({
      title: 'Book III · Field Guide',
      fullPage: true,
      body: handle.body,
      onClose() {
        tutDemo = null;
        hidePaths();
        director.reset();
        director.setCalm(mode !== 'game');
        view.setInspect(null);
        handle.restoreBoard();
        app.classList.remove('is-tutorial-book');
        placementsKey = '';
        extrasKey = '';
        stampsKey = null;
        memoryKey = '';
        socketsKey = '';
        // Before the redraw, so a reveal starting here never flashes the full board first.
        onClosed?.();
        render();
        if (mode === 'game') playback.redraw();
      },
    });
  }

  function openHelp(): void {
    modals.open({
      title: 'How to play',
      className: 'modal-tall',
      body: helpBody({ hazard: hazardSwatch }, new Set(lockedCards(controller.records()))),
    });
  }

  function openCardIndex(): void {
    modals.open({
      title: 'Card Index',
      className: 'modal-tall',
      body: cardAlbumBody(
        modals,
        {
          pages: ALBUM_PAGES,
          keyOf: albumKey,
          collected: album.collected(),
          fresh: album.fresh(),
          locked: new Set(lockedCards(controller.records())),
        },
        {
          onSeen: album.markSeen,
          onLift: () => sound.cue('flip'),
          onComplete: () => {
            sound.cue('clear');
            haptics.action('lock', prefs.reducedMotion);
          },
        },
      ),
    });
  }

  function openRecords(): void {
    modals.open({
      title: 'Records',
      className: 'modal-small',
      body: recordsBody(
        [...mintRecordRows(mint.state()), ...recordRows(controller.records())],
        album.fresh().size,
        () => openCardIndex(),
      ),
    });
  }

  function openEnd(): void {
    const run = shown;
    if (!run) return;
    const model = endModel(run, contributions, lossNote, controller.records());
    const sameChoice = { board: boardIdOf(run.cabinetId), rung: run.rung ?? 1 };
    const token = generation;
    modals.open({
      title: model.headline,
      className: `modal-end ${model.won ? 'is-won' : 'is-lost'}`,
      dismissable: false,
      body: endBody(model, {
        print: runPrint(modals, cabinet, run, print),
        onEndless: () => {
          modals.closeAll();
          if (token === generation) {
            command({ type: 'continueEndless' }, 'click');
            status = 'Endless · A boss every five levels. Quotas grow by 2.15×.';
            render();
          }
        },
        onNewContract: () => {
          modals.closeAll();
          void startNewRun(sameChoice);
        },
        onRetry: () => {
          modals.closeAll();
          void startNewRun(sameChoice, run.seed, run.locked ?? []);
        },
        onStep: (rung) => {
          modals.closeAll();
          rememberChoice({ ...sameChoice, rung });
          void startNewRun({ ...sameChoice, rung });
        },
        onMenu: () => enterMint(),
      }),
    });
  }

  function closeRunGuide(): void {
    if (!guide) return;
    practice = null;
    hidePaths();
    guide.close();
    guide = null;
    app.classList.remove('is-walkthrough');
    view.setInspect(null);
    director.reset();
  }

  function enterShoppe(): void {
    if (!switchBoard('mint-shoppe', mint.state().cabinetId)) arriveInMint('mint-shoppe');
  }

  /** Enter the Mint, then open the page the title or a reload asked for. */
  function arriveInMint(entry: CabinetEntry): void {
    enterMint();
    if (entry === 'mint-run') openContracts();
    if (entry === 'mint-shoppe') openSealShop();
  }

  function playFromTitle(letters: readonly HTMLElement[] = []): void {
    if (!titleReady() || titleTurn.busy()) return;
    const saved = controller.savedRun();
    const go = () => {
      if (titlePlace === 'mint') enterMint();
      else if (titlePlace === 'shoppe') enterShoppe();
      else if (saved) continueContract();
      else if (tutorialSeen()) openContracts();
      else openRunGuide(true);
    };
    if (prefs.reducedMotion || !letters.length) return go();
    const pegWorld = pegs.map((peg) => frame.toWorld(peg.x, peg.y));
    const direct =
      titlePlace === 'mint' ||
      (titlePlace === 'plonk' && saved?.phase === 'aiming' && saved.dropIndex > 0);
    const visit = generation;
    scatterTitle(
      letters,
      pegs.length,
      (i, out) => {
        const titlePoint = projected.copy(pegWorld[i]!).project(stage.camera);
        out.x = ((titlePoint.x + 1) * window.innerWidth) / 2;
        out.y = ((1 - titlePoint.y) * window.innerHeight) / 2;
      },
      (i) => {
        if (prefs.flashes) view.flashPeg(pegs[i]!.id, 1.3, GOLD);
      },
      () => {
        if (direct) return;
        leavingTitle = false;
        app.classList.remove('is-scattered');
        if (mode === 'menu' && visit === generation) go();
      },
    );
    sound.cue('release');
    if (direct) {
      // Straight to the aim: the same board slides into place under the falling dots.
      stage.glide();
      app.classList.add('is-arriving');
      window.setTimeout(() => app.classList.remove('is-arriving'), 900);
      go();
      return;
    }
    // A page covers the board next, so it waits for the last dot to land.
    leavingTitle = true;
    app.classList.add('is-scattered');
  }

  /** The Euclid book. `ask` opens on the cover question instead of the lesson. */
  function openRunGuide(ask = false): void {
    if (guide) return;
    endShowcase();
    generation++;
    skip();
    clearLanded();
    director.reset();
    director.setCalm(false);
    menu.hide();
    app.classList.add('is-walkthrough');
    const page = mountRunGuide(
      app,
      board,
      () => enterMint(),
      () => {
        closeRunGuide();
        enterMint();
        openTutorial();
      },
    );
    guide = page;
    render();
    const lesson = () => {
      page.show(
        'The drop',
        [bookInk('blue', 'Blue falls.'), ' Follow it to the first peg.'],
        'Drop PLONK',
        startExample,
      );
      page.next.focus();
    };
    // A "Yes" counts as having read the Field Guide, so the first Contract opens straight onto the
    // board. The title then shows every place to play.
    const known = () => {
      markTutorialSeen();
      closeRunGuide();
      showMenu();
    };
    function question(): void {
      page.ask(
        ['Do you know how to ', bookInk('blue', 'PLÖNK'), '?'],
        [
          {
            label: 'Yes',
            detail: 'Choose where to play',
            tone: 'blue',
            onChoose: known,
          },
          {
            label: 'No',
            detail: 'Show me how to play',
            tone: 'red',
            onChoose: lesson,
          },
        ],
        true,
      );
    }
    if (ask) question();
    else lesson();

    function startExample(): void {
      const drop = walkthroughDrop();
      const taughtFaces = new Set<number>();
      const advance = () => {
        view.setInspect(null);
        playback.setSpeed(1.5);
      };
      playing = 'guide';
      director.startDrop();
      view.setIdleDiscVisible(false);
      advance();
      playback.start(drop, {
        onEvent(event) {
          if (skipping || guide !== page) return;
          director.onEvent(event);
          sound.event(event);
          if (event.kind === 'cross') {
            playback.setSpeed(0);
            page.show(
              bookInk('red', 'Red rises'),
              [
                'Left rail → right rail. ',
                bookInk('red', 'You rise in red.'),
                '\nKeep your base and mult through every flip.',
              ],
              'Follow PLONK',
              advance,
            );
          } else if (event.kind === 'contact' && !event.part && !taughtFaces.has(event.face)) {
            taughtFaces.add(event.face);
            playback.setSpeed(0);
            view.setInspect(event.pegId);
            if (event.face === 0) {
              page.show(
                bookInk('blue', 'Blue scores PLONKS'),
                [
                  'Blue on steel adds ',
                  bookInk('blue', `${PLAIN_PEG.cobaltChips} PLONKS`),
                  '.\nNow watch the left edge.',
                ],
                'Follow PLONK',
                advance,
              );
            } else {
              page.show(
                bookInk('red', 'Red builds mult'),
                [
                  'Red on steel adds ',
                  bookInk('red', `${formatMilli(PLAIN_PEG.vermilionMultMilli)} mult`),
                  '.\nNow watch the special pegs.',
                ],
                'Next peg',
                advance,
              );
            }
          } else if (
            event.kind === 'contact' &&
            (event.part === 'mint' || event.part === 'furnace')
          ) {
            playback.setSpeed(0);
            view.setInspect(event.pegId, [], PART_COLORS[event.part]);
            if (event.part === 'mint') {
              page.show(
                bookInk('cash', PARTS.mint.name),
                [
                  'Each hit pays ',
                  bookInk('cash', money(PARTS.mint.params.cash)),
                  '.\nIt also adds ',
                  bookInk('blue', `${PARTS.mint.params.chips} PLONKS`),
                  '.',
                ],
                'Next peg',
                advance,
              );
            } else {
              page.show(
                bookInk('red', PARTS.furnace.name),
                [
                  'Adds ',
                  bookInk('red', `${formatMilli(PARTS.furnace.params.multMilli)} mult`),
                  '.\nRed also triggers nearby pegs at half strength.',
                ],
                'Catch PLONK',
                advance,
              );
            }
          }
        },
        onFinish() {
          playing = 'none';
          if (skipping || guide !== page) return;
          showPaths(clearRoutes(drop, traceJourneys(drop, 1), false));
          const result = drop.finalTally;
          page.show(
            bookInk('points', `${score(drop.settlement.payout)} PLONKS`),
            [
              bookInk('blue', `${score(result.chips)} PLONKS`),
              ' × ',
              bookInk('red', `${formatMilli(result.multMilli, 3)} mult`),
              '\nThe trail changes color at the rail. Tap Replay on the results to watch a journey again.',
            ],
            'Try a drop',
            beginPractice,
          );
        },
      });
    }
  }

  function beginPractice(): void {
    if (!guide || practice) return;
    clearLanded();
    director.reset();
    hidePaths();
    practice = walkthroughPractice();
    guide.prompt('Your turn', [
      'Press on gold to launch from both ends. The dark edges subtract points.',
      ...(settings.steering === 'touch'
        ? ['\nIn flight, hold a side of the board to lean your PLONK that way.']
        : []),
    ]);
    guide.rail.hidden = false;
    render();
    aim.element.hidden = false;
    aim.update({
      chute: 0,
      chutes: cabinet.chutes,
      action: 'drop',
      twin: false,
      meter: meter!.zones,
    });
    aim.element.querySelector<HTMLButtonElement>('.meter')?.focus();
  }

  function launchPractice(): void {
    const page = guide;
    if (!page || !practice || !meter) return;
    if (playing === 'guide') return skip();
    if (playing !== 'none') return;
    // Use the same launch command and timing as a live run, entirely outside the save controller.
    const live = beginTiltLaunch(practice, meterAt);
    let result: ReturnType<typeof live.advance>;
    playing = 'guide';
    aim.update({
      chute: 0,
      chutes: cabinet.chutes,
      action: 'skip',
      twin: false,
      meter: meter.zones,
    });
    view.setIdleDiscVisible(false);
    const zone = live.aim.zone ?? null;
    page.prompt(
      zone === 'crit' ? 'Two PLONKS!' : 'PLONK away',
      settings.steering === 'touch'
        ? 'Hold a side of the board to lean. Tap Skip to see the result.'
        : 'Each PLONK scores separately. Tap Skip to see the result.',
    );
    steeringLive = settings.steering !== 'off';
    steering.release();
    force = 0;
    showPads(steeringLive);
    director.startDrop(zone === 'red' || zone === 'void');
    aim.recoil(live.aim);
    sound.cue('release');
    haptics.launch(zone);
    playback.setSpeed(settings.speed);
    playback.start(
      {
        frame: live.frame,
        automatic: !steeringLive,
        advance(tick) {
          result = live.advance(tick, Number.isFinite(tick) && canSteer() ? force : 0);
          if (result) {
            steeringLive = false;
            steering.release();
            showPads(false);
          }
          return result?.drop;
        },
      },
      {
        waitForLanding: true,
        onEvent(event) {
          if (skipping || guide !== page) return;
          director.onEvent(event);
          sound.event(event);
        },
        onFinish(drop) {
          playing = 'none';
          if (guide !== page) return;
          practice = null;
          page.rail.hidden = true;
          const payout =
            zone === 'red' || zone === 'void' ? -drop.settlement.payout : drop.settlement.payout;
          const saved = controller.savedRun();
          page.prompt(
            bookInk('points', `${score(payout)} PLONKS`),
            saved ? 'Back to your game.' : 'Now for level 1.',
          );
          // The Mint's own chapter waits for the first visit there, after the player has a run.
          if (!mint.state().seenAt) writeText(MINT_INTRO_KEY, String(payout));
          markTutorialSeen();
          window.setTimeout(() => {
            if (guide !== page) return;
            closeRunGuide();
            if (saved) continueContract();
            else void startNewRun();
          }, 900);
        },
      },
      zone === 'red' || zone === 'void' ? NEGA_FINISH : undefined,
    );
  }

  // The demo launches a wave from slots 2, 3 and 4. Chute indices start at zero.
  function demoDrop(): void {
    const center = 2;
    const simulateWave = () =>
      simulateDrop({
        cabinet,
        placements: titlePegs(),
        relics: ['twistedRibbon'],
        discs: 3,
        x: chuteX(cabinet, center),
        launchSpacing: chuteX(cabinet, center + 1) - chuteX(cabinet, center),
        seed: randomU32(),
      });
    let drop = simulateWave();
    for (let tries = 0; tries < 7 && drop.stats.physicalCrossings === 0; tries++) {
      drop = simulateWave();
    }
    view.setSelectedChute(center);
    playing = 'demo';
    director.startDrop();
    playback.setSpeed(1);
    view.setIdleDiscVisible(false);
    // Let attract-mode chips stack up in the slots until 100 have landed, then sweep and restart.
    if (playback.restingCount() >= 100) clearLanded();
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
  stage.onFrame((dt, drawing) => {
    if (titleTurn.busy() && mode === 'menu' && !guide) {
      const swap = titleTurn.update(dt);
      const angle = titleTurn.angle();
      stage.setSpin(angle);
      menu.setTurn(angle);
      if (swap) swapTitle(swap);
    }
    if (!drawing && mode !== 'mint') {
      if (!paused) deposits.update(dt);
      return;
    }
    if (tutDemo) {
      motes.update(dt);
      const { player, scene, amount } = tutDemo;
      if (!scene || tutDemo.paused || document.hidden) return;
      if (tutDemo.loopWait > 0) {
        tutDemo.loopWait -= dt;
        if (tutDemo.loopWait <= 0) playTutDemo(scene);
      } else {
        player.update(dt);
        if (player.tick() >= tutDemo.loopAt) tutDemo.loopWait = 0.55;
        if (amount !== tutDemo.amount)
          tutDemo.handle?.setLiveReadout(`${score(tutDemo.amount)} pts`);
      }
      band.update(dt * 2);
      director.update(dt);
      discs.update(dt, 0, player.played);
      view.update(dt);
      vitrine.update(dt);
      particles.update(dt);
      return;
    }
    if (paused) return;
    // Score flights measure the HUD and the canvas. Run them before anything this frame
    // writes to the DOM, while the browser's layout is still clean.
    deposits.update(dt);
    seal.update(dt);
    // The meter waits at the left rail while a banner covers the board.
    if (boardPress && board.classList.contains('is-panning')) boardPress = null;
    if (
      meter &&
      !boardPress?.held &&
      !(practice && playing === 'guide') &&
      !modals.isOpen() &&
      !announcer.showing() &&
      !show.playing() &&
      !boardCount
    )
      tickMeter(dt * 1000);
    show.update(dt);
    sound.music.tick();
    const scale = guide ? 1 : director.timeScale() * updateFinale(dt);
    if (steeringLive) {
      force = canSteer() ? steering.update(dt) : 0;
      aim.steer(settings.steering === 'off' ? null : force);
      leanPads(force);
    }
    playback.update(dt * scale);
    showcase?.update(dt);
    if (shoppeWaiting && !stage.focusing()) {
      shoppeWaiting = showingPart = false;
      if (!showcase) board.classList.remove('is-showcasing');
      render();
      if (shopPage && !prefs.reducedMotion)
        shopPage.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
    }
    if (playing === 'run') {
      liveGallery.tick(playback.tick());
      exhibitGlass.tick(playback.tick());
    }
    paintDrop();
    band.update(guide ? dt * 2 : dt);
    director.update(dt);
    // The level and all cabinet effects use the same smoothed control as physics.
    const pull = steeringLive ? force / MAX_TILT : 0;
    motes.update(dt, pull);
    discs.update(
      dt,
      pull,
      showcase ? showcasePlayer.played : mode === 'mint' ? flights.played : playback.played,
    );
    view.update(dt, pull);
    vitrine.update(dt);
    // Sparks slow down with the board, but never freeze.
    particles.update(dt * Math.max(0.25, scale));
    spotlight.update(dt);
    finaleDim.update(dt);
    winGlow.update(dt);
    comboPaths.update(dt);
    // A moved peg's light was cut short by the next action: its hazards are answered all the same.
    if (arming.size && !showcase && !comboPaths.joining()) settleHazards();
    if (mode === 'mint') {
      mintClock += dt;
      const now = Date.now();
      mintView.updateCooldowns(now);
      hopper.update(mint.state(), lastSlot, airborne, dt, now, prefs.reducedMotion);
      flights.update(dt, MINT.flightSpeed);
      hopperWait -= dt;
      if (hopperWait <= 0 && !document.hidden && nextSlot() !== null) launchMint(false);
      heartbeat += dt;
      if (heartbeat >= MINT_HEARTBEAT_S) markSeen();
    }
    if (mode === 'menu' && !guide && playing === 'none' && !document.hidden) {
      demoWait -= dt;
      if (demoWait <= 0) demoDrop();
    }
  });

  function mintKey(event: KeyboardEvent): void {
    if (event.target instanceof HTMLButtonElement && (event.key === ' ' || event.key === 'Enter'))
      return;
    if (event.target instanceof HTMLSelectElement && event.key !== 'Escape') return;
    if (mintPendingPack) {
      switch (event.key) {
        case 'Escape':
          event.preventDefault();
          cancelMintPlacement();
          break;
        case 'ArrowLeft':
        case 'ArrowRight':
          event.preventDefault();
          moveSocket(event.key === 'ArrowLeft' ? -1 : 1, 0);
          break;
        case 'ArrowUp':
        case 'ArrowDown':
          event.preventDefault();
          moveSocket(0, event.key === 'ArrowUp' ? -1 : 1);
          break;
        case 'Enter':
          if (selectedSocket !== null) {
            event.preventDefault();
            void tryPlace(selectedSocket);
          }
          break;
      }
      return;
    }
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        event.preventDefault();
        selectMintChute(mint.state().chute + (event.key === 'ArrowLeft' ? -1 : 1));
        break;
      case ' ':
        event.preventDefault();
        launchMint();
        break;
      case 'Escape':
        mintView.reset();
        openMintPause();
        break;
    }
  }

  // Input
  window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
  window.addEventListener('keydown', (event) => {
    sound.unlock();
    // Leave editing, disclosure toggles and shortcuts already handled by a control alone.
    if (
      event.defaultPrevented ||
      (event.target instanceof Element && event.target.closest('textarea, summary'))
    )
      return;
    if (showcase && !modals.isOpen()) {
      // Space and Enter belong to the focused control, including Replonk.
      if (event.key === 'Escape') {
        event.preventDefault();
        showcase.next();
      }
      return;
    }
    if (mode === 'menu' && !modals.isOpen()) {
      if (guide) {
        if (practice && event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
          event.preventDefault();
          launchPractice();
        }
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        if (!placesOpen()) return;
        event.preventDefault();
        const step = event.key === 'ArrowRight' ? 1 : -1;
        const at = TITLE_PLACES.indexOf(titlePlace) + step + TITLE_PLACES.length;
        turnTitleTo(TITLE_PLACES[at % TITLE_PLACES.length]!);
        return;
      }
      if (event.target instanceof HTMLButtonElement) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        menu.enter();
      }
      return;
    }
    if (mode === 'mint' && !modals.isOpen()) {
      mintKey(event);
      return;
    }
    if (mode !== 'game' || modals.isOpen() || !shown) return;
    if (event.target instanceof HTMLButtonElement && (event.key === ' ' || event.key === 'Enter'))
      return;
    if (event.target instanceof HTMLSelectElement && event.key !== 'Escape') return;
    const placing = placingItem() !== null;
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
      case 'ArrowRight':
        if (canSteer()) {
          event.preventDefault();
          steering.key(event.key, true);
        } else if (placing) {
          event.preventDefault();
          moveSocket(event.key === 'ArrowLeft' ? -1 : 1, 0);
        }
        break;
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
  // iOS Safari shows :active (the pressed card stock, cards and packs) only once the page listens
  // for touches. A passive no-op listener does that without delaying scrolling.
  document.addEventListener('touchstart', () => {}, { passive: true });
  document.addEventListener('visibilitychange', () => {
    steering.reset();
    controller.retrySave();
    daily.retrySave();
    if (document.hidden) {
      pegDrag.cancel();
      haptics.stop();
    } else freshBuild.check();
    if (document.hidden && mode === 'game' && !modals.isOpen()) openPause();
    if (mode === 'mint') {
      if (document.hidden) markSeen();
      else collectAway();
    }
  });
  window.addEventListener('pagehide', () => {
    controller.retrySave();
    daily.retrySave();
    haptics.stop();
    if (mode === 'mint') markSeen();
  });
  motionQuery.addEventListener('change', applySettings);

  applySettings();
  showMenu();
  if (boot === 'mint' || boot === 'mint-run' || boot === 'mint-shoppe') arriveInMint(boot);
  if (boot === 'contract') continueContract();
  if (boot === 'daily') openDaily();
  if (boot === 'contract-new') continueContract(introduceBoard);
  // Everything is in the scene now: compile its shaders behind the title screen, not at the
  // first drop.
  void stage.warmShaders();
}

afterBootPaint(() => {
  try {
    main();
  } catch (error) {
    failBootScreen();
    throw error;
  }
});
