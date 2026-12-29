import { BOARDS, boardOf, MINT, ROUNDS, STAGES, TIERS, type RunState } from '../core/index.ts';
import {
  anchorsAvailable,
  chipPrice,
  activeMintBoost,
  findMerge,
  hopperInterval,
  hopperPrice,
  levelProgress,
  polishPrice,
  SEAL_SHOP,
  shiftPrice,
  awayCap,
  slotPrice,
  tierCap,
  type AwayReport,
  type MintState,
} from '../meta/mint.ts';
import { TIER_FINISHES, mintFinish } from '../render/palette.ts';
import type { AwayModel, MintModel, MintSlotModel, MintUpgradeModel, Offer } from '../ui/mint.ts';
import type { StatRow } from '../ui/screens.ts';

/**
 * Pure builders from Mint state to the Mint's UI model. The screen shows brass that has landed:
 * `shown` is the committed bank less what is still in the air.
 */

/** Big numbers stay readable: 12,345 then 1.23M, 4.5B. */
export function brassText(value: number): string {
  if (value < 1_000_000) return Math.floor(value).toLocaleString('en-US');
  const units: [number, string][] = [
    [1e15, 'Q'],
    [1e12, 'T'],
    [1e9, 'B'],
    [1e6, 'M'],
  ];
  for (const [size, unit] of units) {
    if (value >= size) {
      const scaled = value / size;
      const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
      return `${Number(scaled.toFixed(digits))}${unit}`;
    }
  }
  return String(value);
}

export function rateText(perSecond: number): string {
  if (perSecond <= 0) return '';
  if (perSecond < 10) return `+${perSecond.toFixed(1)}/s`;
  return `+${brassText(Math.round(perSecond))}/s`;
}

/** What reaching `level` brings, for the level bar and the level-up banner. */
export function levelUnlocks(level: number): string[] {
  const unlocks = TIERS.filter((tier) => tier.level === level && level > 1).map(
    (tier) => `${tier.name} PLONKS`,
  );
  if (MINT.hopper.unlockLevel === level) unlocks.push('Hopper upgrades');
  if (MINT.shift.unlockLevel === level) unlocks.push('Night shift');
  if (MINT.polish.unlockLevel === level) unlocks.push('Polish');
  if (level > 1 && level % SEAL_SHOP.anchorEveryLevels === 0)
    unlocks.push('+1 permanent peg anchor');
  if (level > 1) unlocks.push(`+${MINT.levelBonusMilli / 10}% brass`);
  return unlocks;
}

export interface MintView {
  /** Brass that has landed. */
  readonly brass: number;
  readonly lifetime: number;
  readonly airborne: ReadonlySet<number>;
  /** Landed brass per second, lately. */
  readonly rate: number;
  /** Resume label when there is a saved Contract. */
  readonly contract: string;
  /** Current clock ms for live Double Discs countdown. */
  readonly now?: number;
}

const offer = (price: number, brass: number): Offer => (brass >= price ? 'buy' : 'poor');

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;

export function slotModels(
  state: MintState,
  airborne: ReadonlySet<number>,
  brass = state.brass,
): MintSlotModel[] {
  return state.rack.map((tier, slot) => {
    if (tier === null)
      return {
        tier,
        name: '',
        finish: null,
        label: 'Empty slot',
        value: '',
        metal: '',
        airborne: false,
      };
    const def = TIERS[tier]!;
    const finish = mintFinish(tier, state.skin);
    const fee = MINT.mergeFees[tier];
    const target = TIERS[tier + 1];
    return {
      ...(target && fee !== undefined
        ? { mergeOffer: { target: target.name, price: brassText(fee), affordable: brass >= fee } }
        : {}),
      tier,
      label: `${def.name} PLONK, ×${def.value.toLocaleString('en-US')}`,
      value: `×${brassText(def.value)}`,
      finish,
      name: def.name,
      metal: TIER_FINISHES[finish]!.ring[0]!,
      airborne: airborne.has(slot),
      readyAt: state.readyAt[slot] ?? 0,
      cooldownMs: MINT.cooldownMs[tier]!,
      queued: state.queuedSlot === slot,
    };
  });
}

export function upgradeModels(state: MintState, brass: number, level: number): MintUpgradeModel[] {
  const slots = state.rack.length;
  const slotFull = slots >= MINT.maxSlots;
  const hopper = MINT.hopper;
  const hopperMax = state.hopperLevel >= hopper.maxLevel;
  const polish = MINT.polish;
  const polishMax = state.polishLevel >= polish.maxLevel;
  const shift = MINT.shift;
  const shiftMax = state.shiftLevel >= shift.maxLevel;
  const bonus = (polishLevel: number): string => `+${(polishLevel * polish.bonusMilli) / 10}%`;
  const hours = (shiftLevel: number): string => durationText(awayCap(shiftLevel));
  const gated = (
    unlockLevel: number,
    max: boolean,
    price: number,
  ): { offer: Offer; price: string } =>
    level < unlockLevel
      ? { offer: 'locked', price: `Lv ${unlockLevel}` }
      : max
        ? { offer: 'max', price: 'Max' }
        : { offer: offer(price, brass), price: brassText(price) };
  return [
    {
      id: 'slot',
      name: 'Rack slot',
      level: `${slots} / ${MINT.maxSlots}`,
      effect: slotFull ? 'The rack is at its largest' : 'Room for one more PLONK',
      ...gated(1, slotFull, slotFull ? 0 : slotPrice(state)),
    },
    {
      id: 'hopper',
      name: 'Hopper',
      level: `Lv ${state.hopperLevel} / ${hopper.maxLevel}`,
      effect: hopperMax
        ? `A PLONK every ${seconds(hopperInterval(state.hopperLevel))}`
        : `A PLONK every ${seconds(hopperInterval(state.hopperLevel))} → ${seconds(
            hopperInterval(state.hopperLevel + 1),
          )}`,
      ...gated(hopper.unlockLevel, hopperMax, hopperMax ? 0 : hopperPrice(state)),
    },
    {
      id: 'polish',
      name: 'Polish',
      level: `Lv ${state.polishLevel} / ${polish.maxLevel}`,
      effect: polishMax
        ? `Brass ${bonus(state.polishLevel)}`
        : `Brass ${bonus(state.polishLevel)} → ${bonus(state.polishLevel + 1)} per drop`,
      ...gated(polish.unlockLevel, polishMax, polishMax ? 0 : polishPrice(state)),
    },
    {
      id: 'shift',
      name: 'Night shift',
      level: `Lv ${state.shiftLevel} / ${shift.maxLevel}`,
      effect: shiftMax
        ? `Earns for ${hours(state.shiftLevel)} while away`
        : `Earns for ${hours(state.shiftLevel)} → ${hours(state.shiftLevel + 1)} while away`,
      ...gated(shift.unlockLevel, shiftMax, shiftMax ? 0 : shiftPrice(state)),
    },
  ];
}

export function mintModel(state: MintState, view: MintView): MintModel {
  const progress = levelProgress(view.lifetime);
  const { level } = progress;
  const full = !state.rack.includes(null);
  const pair = findMerge({ ...state, lifetime: view.lifetime }, view.airborne);
  const next = progress.to === null ? [] : levelUnlocks(level + 1);
  const now = view.now ?? 0;
  const boost = activeMintBoost(state, now);
  const boostSec = now > 0 && boost ? Math.max(1, Math.ceil((state.doubleUntil - now) / 1000)) : 0;
  const packsReady = Math.floor(state.seals / SEAL_SHOP.packPrice) + (state.pendingPack ? 1 : 0);
  const anchorsReady = anchorsAvailable({ ...state, lifetime: view.lifetime });
  const expiringPegs = state.placements.filter((p) => p.runsLeft === 1).length;
  return {
    brass: Math.floor(view.brass).toLocaleString('en-US'),
    seals: state.seals,
    packsReady,
    anchorsReady,
    boostLabel:
      boostSec > 0
        ? `${boost === 'quadBrass' ? '4× brass' : '2× PLONKS'} · ${durationText(boostSec)}`
        : null,
    expiringPegs,
    rate: rateText(view.rate),
    level,
    levelFill:
      progress.to === null
        ? 1
        : Math.min(1, (view.lifetime - progress.from) / (progress.to - progress.from)),
    levelText:
      progress.to === null
        ? `${brassText(view.lifetime)} lifetime`
        : `${brassText(view.lifetime)} / ${brassText(progress.to)}`,
    nextUnlock: progress.to === null ? 'Top level' : `Lv ${level + 1}: ${next.join(', ')}`,
    slots: slotModels(state, view.airborne, view.brass),
    mergeCap: tierCap(level),
    chip: full
      ? { price: '', offer: 'full' }
      : { price: brassText(chipPrice(state)), offer: offer(chipPrice(state), view.brass) },
    merge: pair,
    upgrades: upgradeModels(state, view.brass, level),
    contract: view.contract,
  };
}

/** "45 min", "5 h 12 min", "3 days 4 h". */
export function durationText(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) {
    const rest = hours % 24;
    return `${days} ${days === 1 ? 'day' : 'days'}${rest > 0 ? ` ${rest} h` : ''}`;
  }
  if (hours > 0) return `${hours} h${minutes % 60 > 0 ? ` ${minutes % 60} min` : ''}`;
  return `${Math.max(1, minutes)} min`;
}

/** The return screen. `state` is the Mint as it was before the absence was paid. */
export function awayModel(report: AwayReport, state: MintState): AwayModel {
  const share = `${MINT.away.efficiencyMilli / 10}%`;
  const capped = report.counted < report.seconds;
  const level = levelProgress(state.lifetime).level;
  let longer = '';
  if (capped && state.shiftLevel < MINT.shift.maxLevel)
    longer =
      level < MINT.shift.unlockLevel
        ? ` Night shift, at level ${MINT.shift.unlockLevel}, keeps it going longer.`
        : ' Night shift keeps it going longer.';
  return {
    brass: brassText(report.brass),
    away: `Away ${durationText(report.seconds)}`,
    note: capped
      ? `The hopper ran for the first ${durationText(report.counted)} at ${share} of its usual pace.${longer}`
      : `The hopper kept going at ${share} of its usual pace.`,
  };
}

/** The title screen's line for the Mint. */
export function mintSummary(state: MintState): string {
  if (state.stats.drops === 0) return '';
  return `Lv ${levelProgress(state.lifetime).level} · ${brassText(state.brass)} brass`;
}

/** The run key's line: what a run is, or where the saved one stands. */
export function contractHint(saved: RunState | null): string {
  if (!saved) return 'New Game';
  if (saved.phase === 'won') return 'Endless unlocked';
  const round = saved.workshop ? saved.workshop.nextRound : saved.round;
  return round > ROUNDS.length
    ? `Endless ${round - ROUNDS.length}`
    : `${boardOf(saved.cabinetId) === BOARDS.starter ? '' : boardOf(saved.cabinetId).name + ' · '}${saved.hardClosing ? 'Hard Closing · ' : ''}Level ${round}${saved.workshop || !saved.stage ? '' : ' · ' + STAGES[saved.stage].name}`;
}

function mintDropRows(state: MintState): StatRow[] {
  return [
    {
      label: 'Last Mint drop',
      value: state.stats.lastDrop === undefined ? '—' : brassText(state.stats.lastDrop),
    },
    { label: 'Best Mint drop', value: brassText(state.stats.bestDrop) },
  ];
}

export function mintPauseRows(state: MintState): StatRow[] {
  return [
    { label: 'Anchors available', value: String(anchorsAvailable(state)) },
    ...mintDropRows(state),
  ];
}

/** The Mint's lines on the records screen. */
export function mintRecordRows(state: MintState): StatRow[] {
  return [
    { label: 'Mint level', value: String(levelProgress(state.lifetime).level) },
    { label: 'Brass minted', value: brassText(state.lifetime) },
    ...mintDropRows(state),
    { label: 'Anchors used', value: String(state.anchorsUsed) },
    { label: 'PLONKS merged', value: brassText(state.stats.merges) },
    { label: 'Best PLONK', value: TIERS[state.stats.topTier]?.name ?? '—' },
  ];
}
