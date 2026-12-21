import type { Vector3 } from 'three';
import {
  buildPegs,
  type BinRow,
  type Cabinet,
  type DiscTrack,
  type LedgerEvent,
  type RelicId,
} from '../core/index.ts';
import type { CabinetView } from './cabinetView.ts';
import type { Prefs } from './prefs.ts';
import { PART_COLORS, STAMP_COLORS } from './palette.ts';
import { SCORE_INKS } from './scoreTrace.ts';
import { replayLightClock } from './replayMotion.ts';
import { createReactions } from './fx/reactions.ts';
import { createSavantFx } from './fx/savantFx.ts';
import { pegSignal } from './fx/pegFlares.ts';
import { contactLight, lightMirror, lightProof } from './pegLights.ts';

export interface ReplayStrike {
  readonly points?: number;
  readonly stop: {
    points?: number;
    tick: number;
    peg?: number;
    bin?: { row: BinRow; index: number };
    effect?: LedgerEvent;
    flip?: Extract<LedgerEvent, { kind: 'gateFlip' }>;
    mirrorSource?: number;
    reversed?: boolean;
    pulseSource?: number;
    spawn?: { item: RelicId; twin: number };
  };
  readonly special: boolean;
  readonly tone: keyof typeof palette;
  readonly sources: readonly number[];
}

export const palette = {
  chips: SCORE_INKS.chips,
  mult: SCORE_INKS.mult,
  factor: SCORE_INKS.factor,
  cash: SCORE_INKS.cash,
  loss: SCORE_INKS.loss,
  save: SCORE_INKS.growth,
  tap: 0xffe3a8,
};

const signals = {
  chips: 'chips',
  mult: 'mult',
  factor: 'mult',
  cash: 'cash',
  loss: 'drain',
  save: 'refund',
  tap: 'tap',
} as const;

type ReplayCabinet = Pick<
  CabinetView,
  | 'update'
  | 'clearPegEffects'
  | 'motifEvent'
  | 'pegPosition'
  | 'flashBin'
  | 'flashPeg'
  | 'glowFilament'
>;

/** Own the replay's transient lights, including the effects of a single hit on other sockets.
 * Only the recorded playhead advances them, never the live drop or the wall clock. */
export function createReplayLights(
  cab: Cabinet,
  view: ReplayCabinet,
  prefs: Prefs,
  pegRadius: number,
) {
  const pegs = buildPegs(cab);
  const savants = createSavantFx(pegRadius);
  const reactions = createReactions(prefs, () => null);
  const advance = (dt: number) => {
    view.update(dt);
    reactions.update(dt);
    savants.update(dt);
  };
  return {
    savants,
    reactions,
    advance,
    start(
      track: DiscTrack,
      strikes: readonly (ReplayStrike | undefined)[],
      best: ReplayStrike | undefined,
      hasStamps: boolean,
      fork?: { hit: ReplayStrike; from: Vector3; to: Vector3 },
      signature?: (impact: ReplayStrike) => void,
    ) {
      return replayLightClock(strikes, {
        clear(through) {
          view.clearPegEffects();
          reactions.clear();
          savants.clear();
          if (hasStamps) {
            for (let i = 0; i <= through; i++) {
              const event = strikes[i]?.stop.effect;
              if (event) view.motifEvent(event, false);
            }
          }
        },
        advance,
        strike(impact) {
          const { stop, tone, sources } = impact;
          const event = stop.effect;
          if (impact === fork?.hit || stop.spawn) signature?.(impact);
          if (event) view.motifEvent(event);
          if (stop.mirrorSource !== undefined) {
            const { from, to } = lightMirror(view, cab, pegs[stop.mirrorSource]!);
            savants.chiricoMirror(from, to, undefined, prefs.reducedMotion);
            return;
          }
          if (event?.kind === 'relic' && event.proofPegs?.length) {
            const { points, colour } = lightProof(view, event.proofPegs, event.proofFace);
            savants.euclidProof(points, colour, undefined, prefs.reducedMotion);
            for (const { source, target } of event.quotientLinks ?? []) {
              view.flashPeg(source, 1.25, palette.save, undefined, 'refund');
              view.glowFilament(source, palette.save, 1);
              view.flashPeg(target, 1.45, palette.save, undefined, 'refund');
              reactions.send('repair', view.pegPosition(target), palette.save);
              reactions.send(
                'link',
                view.pegPosition(source),
                palette.save,
                view.pegPosition(target),
              );
            }
            return;
          }
          if (event?.kind === 'contact') {
            for (const { pegId } of event.novaBursts ?? []) {
              reactions.send('nova', view.pegPosition(pegId), PART_COLORS.supernovaPeg);
              if (pegId !== stop.peg) view.flashPeg(pegId, 1.5, PART_COLORS.supernovaPeg);
            }
          }
          if (event?.kind === 'bandBounce')
            view.flashPeg(event.partnerPegId, 1.5, PART_COLORS.rubberBandPeg);
          if (stop.bin) view.flashBin(stop.bin.row, stop.bin.index, true);
          if (fork && impact === fork.hit) reactions.send('link', fork.from, 0xffcf55, fork.to);
          const peg = stop.peg;
          if (peg === undefined) return;
          const at = view.pegPosition(peg);
          const contact =
            event?.kind === 'contact' ? contactLight(event, pegs[peg]!, track) : undefined;
          if (
            contact?.stamp === 'euclidean' ||
            (event?.kind === 'stamp' && event.stamp === 'euclidean')
          )
            reactions.send('construction', at, STAMP_COLORS.euclidean);
          let ink = contact?.colour ?? palette[tone];
          if (event?.kind === 'stamp') ink = STAMP_COLORS[event.stamp];
          if (impact === best || impact === fork?.hit) ink = 0xffcf55;
          if (stop.pulseSource !== undefined)
            reactions.send('link', view.pegPosition(stop.pulseSource), ink, at);
          const bright = impact.special || impact === best;
          const signal =
            contact?.signal ??
            (event?.kind === 'pulse' || event?.kind === 'stamp' ? pegSignal(event) : signals[tone]);
          let strength = bright ? 1.65 : 0.8;
          if (event?.kind === 'pulse') strength = 0.6 + event.strengthMilli / 1000;
          if (impact === best) strength = 1.75;
          view.flashPeg(peg, strength, ink, contact?.rim, signal);
          view.glowFilament(peg, ink, bright ? 1 : 0.55);
          if (signal === 'mult' && (bright || stop.pulseSource !== undefined))
            reactions.send('multiply', at, ink);
          if (tone === 'save') reactions.send(stop.reversed ? 'reverse' : 'repair', at, ink);
          for (const source of sources) {
            view.flashPeg(source, 1.4, ink, undefined, 'refund');
            view.glowFilament(source, ink);
            reactions.send('link', view.pegPosition(source), ink, at);
          }
        },
      });
    },
  };
}
