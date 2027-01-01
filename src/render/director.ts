import { LANDING_MILESTONE } from './fx/landingSeal.ts';
import { createAccents } from './fx/accents.ts';
import { liveRelay } from './fx/relicRelay.ts';
import { createCabinetImpact } from './fx/cabinetImpact.ts';
import { createScoreMeter, type ScoreStrike } from './impacts.ts';
import { createReactions, multiplierInk } from './fx/reactions.ts';
import { catchImpulse } from './fx/catcher.ts';
import type { Stage } from './stage.ts';
import { createScoreTrace, sampleTrace, scoreInk, SCORE_INKS } from './scoreTrace.ts';
import type { DiscTrack } from '../core/index.ts';
import { crossingFinish, type ChipFinish } from './finishes.ts';
import * as THREE from 'three';
import {
  settle,
  buildPegs,
  faceBefore,
  PLONK_RANK,
  PAIR_RULES,
  DISCS,
  launchHeight,
  PARTS,
  RELICS,
  type BinRow,
  type Cabinet,
  type Face,
  type LedgerEvent,
  type QuotientLink,
  type PartId,
  type Side,
} from '../core/index.ts';
import type { CabinetView } from './cabinetView.ts';
import type { GalleryVitrine } from './galleryVitrine.ts';
import type { CabinetFrame } from './coords.ts';
import { DISC_Z, type DiscsView } from './discsView.ts';
import { contactLight, lightMirror, lightProof } from './pegLights.ts';
import { pegSignal } from './fx/pegFlares.ts';
import type { Particles } from './fx/particles.ts';
import type { Popups } from './fx/popups.ts';
import type { MobiusBand } from './mobiusBand.ts';
import {
  FACE_GLOW,
  FUSION_LIGHT,
  GUARD_COLOR,
  HAZARD_COLORS,
  METER_COLORS,
  mintTrailColour,
  PART_COLORS,
  STAMP_COLORS,
} from './palette.ts';
import type { Prefs } from './prefs.ts';
import type { CameraRig } from './stage.ts';

/**
 * Turns ledger events into light, sparks, popups and camera moves, and stages the seam
 * crossing: the disc leaves through a rail, the board goes translucent, a ghost rides the band
 * round the back through the half-twist while its shadow sweeps across the board, and the disc
 * comes back through the other rail showing its other face.
 *
 * Presentation only: it reads events and never feeds anything back. Slow motion is a playback
 * speed, so it cannot change an outcome.
 */
export interface Director {
  onEvent(event: LedgerEvent, coinColour?: number): number;
  /** Real seconds the flight should wait while its disc rides the ribbon. */
  mintCross(event: LedgerEvent & { kind: 'cross' }, finish: number, first: boolean): number;
  /** Playback speed factor right now (below 1 during a band ride). */
  timeScale(): number;
  scoreHold(): number;
  /** A new drop is starting. */
  /** `takes`: a dark-edge launch, whose points are subtracted when it lands. */
  startDrop(takes?: boolean): void;
  /** Cut every effect short (skip, new run). */
  reset(): void;
  /**
   * Calm staging for the Mint, where several chips fly at once: no slow motion or
   * score popups or large screen washes. Featured crossings can light the band.
   */
  setCalm(calm: boolean): void;
  /** Telegraph incoming hazard positions during a boss entrance. */
  warn(pegId: number, ink: number, life: number): void;
  stopWarnings(): void;
  update(dt: number): void;
}

export interface DirectorOptions {
  readonly trackOf: (id: number) => DiscTrack | undefined;
  readonly cabinet: Cabinet;
  readonly frame: CabinetFrame;
  readonly view: CabinetView;
  readonly vitrine: GalleryVitrine;
  readonly discs: DiscsView;
  readonly band: MobiusBand;
  readonly particles: Particles;
  readonly popups: Popups;
  readonly rig: CameraRig;
  readonly seam: Stage['seam'];
  /** The player's playback speed for this drop. */
  readonly speed: () => number;
  /** Full-screen colour wash from one edge (or the centre). */
  readonly flash: (
    colour: number,
    from: Side | 'centre' | 'top' | 'bottom',
    strength: number,
  ) => void;
  readonly prefs: Prefs;
}

/** Contract rides in real seconds. The first two crossings get a ride, later crossings flash the rails. */
const FIRST_RIDE = 0.95;
const LATER_RIDE = 0.5;
/** The drop waits for a ride, so a player at 4× waits half as long. */
const ridePace = (speed: number): number => Math.max(1, speed / 2);
/** Playback speed while a ghost rides: the board all but stops. */
const RIDE_SPEED = 0.03;

const SPECIAL = { chainCap: 5 } as const;
const hex = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;
interface SlowWindow {
  remaining: number;
  readonly length: number;
  readonly factor: number;
}

const other = (side: Side): Side => (side === 'left' ? 'right' : 'left');
const flip = (face: Face): Face => (face === 0 ? 1 : 0);

/** Share decorative sparks across chips, even at 4× playback. A rapid chain
 * can still report every score and peg interaction while the spray recovers. */
export function createStrikeBudget() {
  let available = 3;
  return {
    reset() {
      available = 3;
    },
    update(dt: number) {
      available = Math.min(3, available + dt / 0.08);
    },
    take(crowded: boolean) {
      if (crowded) available = Math.min(1, available);
      if (available < 1) return false;
      available--;
      return true;
    },
  };
}

export function createDirector(options: DirectorOptions): Director {
  const { cabinet, frame, view, discs, band, particles, popups, rig, flash, prefs } = options;
  const pegs = buildPegs(cabinet);
  const lastContactPeg = new Map<number, number>();
  const lastBinLanding = new Map<number, { readonly row: BinRow; readonly bin: number }>();
  const windows: SlowWindow[] = [];
  let bandRides = 0;
  const trace = createScoreTrace();
  const strikes = createStrikeBudget();
  let debit = false;
  const reactions = createReactions(prefs, discs.positionOf);
  const impact = createCabinetImpact(view, frame.len(cabinet.pegRadius), prefs, options.seam);
  const meter = createScoreMeter();
  let award: ScoreStrike | undefined;
  const pointsFormat = new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumSignificantDigits: 3,
  });
  const relay = liveRelay(
    prefs,
    options.vitrine,
    view.pegPosition,
    discs.flyingPosition,
    (at, gain) => {
      popups.word(
        at.clone(),
        'Chain ' + (gain > 0 === debit ? '−' : '+') + pointsFormat.format(Math.abs(gain)) + ' pts',
        'popup-part',
        gain > 0 !== debit ? '#94ffe9' : '#ff9670',
      );
    },
  );
  const accents = createAccents(
    prefs,
    view.pegPosition,
    discs.flyingPosition,
    frame.len(cabinet.discRadius),
  );
  particles.root.add(reactions.mesh, impact.root, relay.mesh, accents.mesh);
  const repairInk = GUARD_COLOR;
  function drawPath(id: number, from: number, tick: number, colour: number, strength: number) {
    const track = options.trackOf(id);
    if (!track || prefs.reducedMotion) return;
    const path: THREE.Vector3[] = [];
    sampleTrace(track, from, tick, (x, y) => path.push(frame.toWorld(x, y, DISC_Z + 0.025)));
    particles.trace(path, colour, strength);
  }
  let calm = false;
  /** This drop launched as a negadisc: its total comes off the round score. */
  let diving = false;
  const railX: Record<Side, number> = { left: cabinet.railLeft, right: cabinet.railRight };
  const outward: Record<Side, THREE.Vector3> = {
    left: new THREE.Vector3(-1, 0, 0),
    right: new THREE.Vector3(1, 0, 0),
  };
  const xAxis = new THREE.Vector3(1, 0, 0);
  const zAxis = new THREE.Vector3(0, 0, 1);
  const up = new THREE.Vector3(0, 1, 0);
  const down = new THREE.Vector3(0, -1, 0);
  const scratch = new THREE.Vector3();

  const sparks = (at: THREE.Vector3, colour: number, count: number, speed: number): void => {
    if (prefs.reducedMotion) return;
    particles.burst({ at, colour, count, speed, life: 0.45, size: 0.045 });
  };

  const contactPoint = (pegId: number, discId: number): THREE.Vector3 => {
    const peg = view.pegPosition(pegId);
    const disc = discs.positionOf(discId);
    const at = new THREE.Vector3(peg.x, peg.y, DISC_Z + 0.06);
    if (!disc) return at;
    scratch.set(disc.x - peg.x, disc.y - peg.y, 0);
    const length = scratch.length();
    if (length > 1e-4) at.addScaledVector(scratch, frame.len(cabinet.pegRadius) / length);
    return at;
  };

  const railPoint = (side: Side, y: number): THREE.Vector3 =>
    frame.toWorld(railX[side], y, DISC_Z + 0.05);

  // Split Disc's second track starts at the returning rail. Wait until the band
  // lets both chips go so no energy line can jump between opposite rails.
  function railFork(event: LedgerEvent & { kind: 'cross' }, at: THREE.Vector3) {
    if (event.twinId === undefined) return;
    if (!calm) accents.fork(event.discId, event.twinId, at);
    for (const id of [event.discId, event.twinId])
      reactions.send('fork', at, FACE_GLOW[event.face], at, id);
  }

  const arrive = (
    side: Side,
    y: number,
    face: Face,
    event: LedgerEvent & { kind: 'cross' },
  ): void => {
    const at = railPoint(side, y);
    view.foldRail(side, y, false);
    options.seam.pulse(at, face, false);
    railFork(event, at);
    if (event.twinId !== undefined) popups.word(at.clone(), 'Split', 'popup-cross');
    view.flashRail(side, FACE_GLOW[face], 1.4);
    flash(FACE_GLOW[face], side, 0.4);
    if (!prefs.reducedMotion) {
      particles.ring(at, xAxis, FACE_GLOW[face], 0.4);
      particles.burst({
        at,
        colour: FACE_GLOW[face],
        count: 30,
        speed: 2.4,
        life: 0.6,
        size: 0.055,
        direction: outward[other(side)],
        bias: 0.6,
        brightness: 1,
      });
    }
    rig.shake(0.35);
    popups.score(
      at.clone().addScaledVector(outward[other(side)], 0.5),
      event.ops,
      event.cash,
      true,
    );
  };

  /** A crossing in the Mint: both rails flash in the coin's colour (or face fallback) and carry on. */
  const calmCross = (event: LedgerEvent & { kind: 'cross' }, coinColour?: number): void => {
    const before = faceBefore(event);
    if (!band.isRiding()) band.illuminateFlip(event.face, prefs.reducedMotion);
    view.flashRail(event.from, coinColour ?? FACE_GLOW[before], 1.2);
    view.flashRail(other(event.from), coinColour ?? FACE_GLOW[event.face], 1.2);
    sparks(railPoint(other(event.from), event.y), coinColour ?? FACE_GLOW[event.face], 14, 1.6);
  };

  const quietRide = (
    event: LedgerEvent & { kind: 'cross' },
    finish?: ChipFinish,
    onDone?: () => void,
  ): number => {
    const before = faceBefore(event);
    const entry = other(event.from);
    const coinColour = mintTrailColour(finish);
    const duration = 0.7;
    if (
      !prefs.reducedMotion &&
      band.ride({
        from: event.from,
        y: event.y,
        faceBefore: before,
        straight: event.straight,
        negadisc: event.negadisc === true,
        ...(finish !== undefined ? { finish } : {}),
        duration,
        onDone: () => {
          view.flashRail(entry, coinColour ?? FACE_GLOW[event.face], 1.2);
          sparks(railPoint(entry, event.y), coinColour ?? FACE_GLOW[event.face], 8, 1.2);
          onDone?.();
        },
      })
    ) {
      view.flashRail(event.from, coinColour ?? FACE_GLOW[before], 1.2);
      return duration;
    }
    calmCross(event, coinColour);
    return 0;
  };

  const cross = (event: LedgerEvent & { kind: 'cross' }): void => {
    // The event carries the arrival height. The last sample before it belongs to
    // the departing rail, including when Aperture Shift moves the arrival.
    const track = options.trackOf(event.discId);
    const exitY =
      track?.ys[event.tick - track.startTick - 1] ??
      event.y - (cabinet.seam.kind === 'offset' ? cabinet.seam.dy : 0);
    const before = faceBefore(event);
    const exit = railPoint(event.from, exitY);
    if (!calm) {
      view.foldRail(event.from, exitY, true);
      options.seam.pulse(exit, before, true);
    }
    if (bandRides >= 2 || prefs.reducedMotion) {
      const entry = other(event.from);
      view.markRail(event.from, exitY, before);
      if (!calm) {
        view.foldRail(entry, event.y, false);
        const at = railPoint(entry, event.y);
        options.seam.pulse(at, event.face, false);
        railFork(event, at);
      }
      view.markRail(entry, event.y, event.face);
      if (!calm) popups.score(railPoint(entry, event.y), event.ops, event.cash);
      return;
    }
    const direction = event.from === 'left' ? -1 : 1;
    rig.rock(direction * (calm ? 0.032 : 0.068));
    const finish = crossingFinish(event, options.trackOf(event.discId));
    if (calm) {
      const duration = quietRide(event, finish, () => {
        discs.setHidden(event.discId, false);
        if (event.twinId !== undefined) discs.setHidden(event.twinId, false);
      });
      if (duration) {
        bandRides++;
        discs.setHidden(event.discId, true);
        if (event.twinId !== undefined) discs.setHidden(event.twinId, true);
        windows.push({ remaining: duration, length: duration, factor: RIDE_SPEED });
      }
      return;
    }
    if (event.bankShot) popups.word(exit.clone(), 'Bank Shot', 'popup-cross');
    const first = bandRides === 0;

    view.flashRail(event.from, FACE_GLOW[before], 1.6);
    flash(FACE_GLOW[before], event.from, 0.35);
    if (!prefs.reducedMotion) {
      particles.ring(exit, xAxis, FACE_GLOW[before], 0.45);
      particles.burst({
        at: exit,
        colour: FACE_GLOW[before],
        count: 26,
        speed: 2,
        life: 0.5,
        size: 0.05,
        direction: outward[event.from],
        bias: 0.7,
        brightness: 1,
      });
    }
    if (first)
      popups.word(
        exit.clone().addScaledVector(outward[other(event.from)], 0.9),
        event.straight ? 'Same face' : 'Face flipped',
        'popup-cross',
      );

    const entry = other(event.from);
    const duration = (first ? FIRST_RIDE : LATER_RIDE) / ridePace(options.speed());
    const riding =
      !prefs.reducedMotion &&
      band.ride({
        from: event.from,
        y: event.y,
        faceBefore: before,
        straight: event.straight,
        exitY,
        negadisc: event.negadisc === true,
        ...(finish !== undefined ? { finish } : {}),
        duration,
        onDone: () => {
          discs.setHidden(event.discId, false);
          if (event.twinId !== undefined) discs.setHidden(event.twinId, false);
          arrive(entry, event.y, event.face, event);
        },
      });
    if (riding) {
      bandRides++;
      discs.setHidden(event.discId, true);
      if (event.twinId !== undefined) discs.setHidden(event.twinId, true);
      windows.push({ remaining: duration, length: duration, factor: RIDE_SPEED });
    } else {
      if (!band.isRiding()) band.illuminateFlip(event.face, prefs.reducedMotion);
      arrive(entry, event.y, event.face, event);
    }
  };

  // One compact spray from the contact point. A repeat still lights the peg
  // but cannot start another slow window or hide the board behind a full-screen wash.
  const specialStrike = (
    pegId: number,
    discId: number,
    part: PartId,
    colour: number,
    depth: number,
    crowded: boolean,
  ): void => {
    const chain = Math.min(Math.max(1, depth), SPECIAL.chainCap) - 1;
    if (!prefs.reducedMotion && prefs.flashes && strikes.take(crowded)) {
      const at = contactPoint(pegId, discId);
      particles.burst({
        at,
        colour,
        count: crowded ? 4 : 8 + chain * 2,
        speed: 1.35,
        life: 0.35,
        size: 0.085,
        gravity: 2,
        brightness: 1,
      });
      if (!crowded)
        particles.burst({ at, colour: 0xfff3ca, count: 4, speed: 0.92, life: 0.24, size: 0.07 });
    }
    const label = depth >= 2 ? `${PARTS[part].name} · ${depth}-peg combo` : PARTS[part].name;
    popups.word(view.pegPosition(pegId).clone(), label, 'popup-part', hex(colour));
  };

  function showQuotient(links: readonly QuotientLink[], proof = false) {
    const colour = repairInk;
    for (const { source, target } of links) {
      view.flashPeg(source, 1.25, colour, undefined, 'refund');
      view.glowFilament(source, colour, 1, true);
      if (proof) view.flashPeg(target, 1.45, colour, undefined, 'refund');
      if (!calm) {
        accents.repair(source, target);
        const at = view.pegPosition(target);
        reactions.send('link', view.pegPosition(source), colour, at);
        reactions.send('repair', at, colour);
      }
    }
  }
  const onEvent = (event: LedgerEvent, depth: number, coinColour?: number): void => {
    switch (event.kind) {
      case 'launch': {
        diving ||= event.dive === true;
        const at = frame.toWorld(event.x, launchHeight(cabinet, event.face), DISC_Z);
        view.flashSlit(
          event.face === 1 && cabinet.topBins ? 'bottom' : 'top',
          event.x,
          event.critPair ? METER_COLORS.crit : FACE_GLOW[event.face],
        );
        if (event.critPair) popups.critLaunch(at, event.face);
        const overTunnel =
          event.dive === true && (event.x <= cabinet.railLeft || event.x >= cabinet.railRight);
        if (overTunnel) {
          const side: Side = event.x <= cabinet.railLeft ? 'left' : 'right';
          view.flashRail(side, METER_COLORS.red, 1.35);
          if (!prefs.reducedMotion) particles.ring(at, zAxis, METER_COLORS.red, 0.36);
        }
        sparks(
          at,
          calm && coinColour !== undefined
            ? coinColour
            : event.dive
              ? METER_COLORS.red
              : FACE_GLOW[event.face],
          overTunnel ? 22 : 16,
          1.1,
        );
        // The kick: a jet of light out behind the PLONK as it leaves the slot.
        if (!calm && prefs.flashes && !prefs.reducedMotion)
          particles.burst({
            at,
            colour: event.dive ? METER_COLORS.red : FACE_GLOW[event.face],
            count: 14,
            speed: 2.6,
            life: 0.5,
            size: 0.09,
            direction: event.face === 1 && cabinet.topBins ? down : up,
            bias: 0.72,
            brightness: 1,
          });
        break;
      }
      case 'fling': {
        if (event.spring) view.holdSpring(event.pegId, false);
        // Let go: a small burst where the disc leaves, kept quiet so the throw itself shows.
        view.flashPeg(event.pegId, 0.9);
        const at = discs.positionOf(event.discId) ?? view.pegPosition(event.pegId);
        sparks(at.clone(), event.spring ? PART_COLORS.springCup : PART_COLORS.blackHole, 8, 1.4);
        break;
      }
      case 'eject': {
        if (event.protectedByTurnabout) break;
        if (event.protectedByQuotient) {
          if (!calm)
            popups.word(view.pegPosition(event.pegId).clone(), 'Rift shielded', 'popup-cross');
          break;
        }
        // A crimson burst marks the change to the black finish at the Rift.
        view.flashPeg(event.pegId, 1.8);
        const at = view.pegPosition(event.pegId).clone().setZ(DISC_Z);
        if (!prefs.reducedMotion) particles.ring(at, zAxis, HAZARD_COLORS.rift, 0.4);
        sparks(at, HAZARD_COLORS.rift, 24, 1.4);
        if (!calm) {
          flash(HAZARD_COLORS.rift, 'centre', 0.2);
          rig.shake(0.22);
          popups.word(at, 'Nega-PLONK', 'popup-nega');
        }
        break;
      }
      case 'contact': {
        if (event.novaBursts && !calm) {
          for (const { pegId, bonusMilli } of event.novaBursts) {
            reactions.send('nova', view.pegPosition(pegId), PART_COLORS.supernovaPeg);
            if (pegId !== event.pegId) view.flashPeg(pegId, 1.5, PART_COLORS.supernovaPeg);
            popups.word(
              view.pegPosition(pegId).clone().setZ(DISC_Z),
              (event.synergy === 'quasar' ? 'Quasar' : 'Nova') +
                ' +' +
                bonusMilli / 10 +
                '% at landing',
              'popup-part',
              hex(PART_COLORS.supernovaPeg),
            );
          }
        }
        if (event.synergy && event.synergy !== 'quasar' && !calm)
          popups.word(
            view.pegPosition(event.pegId).clone().setZ(DISC_Z),
            PAIR_RULES[event.synergy].name,
            'popup-part',
            hex(PAIR_RULES[event.synergy].color),
          );
        if (!calm && event.part && !event.passed && view.pegRank(event.pegId) === PLONK_RANK)
          accents.crown(event.pegId);
        lastContactPeg.set(event.discId, event.pegId);
        if (!calm && !event.passed) view.recordContact(event.pegId);
        if (event.miroLink)
          options.vitrine.linkMiroPeg(
            event.pegId,
            view.pegPosition(event.pegId),
            prefs.reducedMotion,
          );
        if (event.jackpot) view.pulseJackpot(event.pegId, event.jackpot.bin);
        if (event.held) view.holdSpring(event.pegId, true);
        // A Black Hole's catch is told by the orbit, so it gets a plain strike's effects.
        const part =
          (event.part !== null && event.part !== 'blackHole') || event.hazard !== undefined;
        // A strike knocks the peg away from the disc; a pass through an open peg does not.
        const track = options.trackOf(event.discId);
        const i = event.tick - (track?.startTick ?? 0);
        const peg = pegs[event.pegId]!;
        const at = view.pegPosition(event.pegId);
        // Sample the incoming side and outgoing path at the contact tick. One display
        // frame can contain several bounces, especially in a sped-up Mint flight.
        const hitX = track?.xs[i] ?? peg.x;
        const afterX = (track?.xs[i + 1] ?? hitX) - hitX;
        const inboard = peg.x < cabinet.width / 2 ? 1 : -1;
        const nearRail = Math.min(peg.x - cabinet.railLeft, cabinet.railRight - peg.x) < 36;
        const labelSide =
          nearRail || Math.abs(afterX) > 100 || Math.abs(afterX) < 0.05
            ? inboard
            : afterX > 0
              ? -1
              : 1;
        const { rim, split, stamp, signal, special, colour } = contactLight(event, peg, track);
        if (stamp === 'euclidean' && !calm)
          reactions.send('construction', at, STAMP_COLORS.euclidean);
        let hitColour = colour;
        if (calm && coinColour !== undefined) hitColour = coinColour;
        const crowded = !calm && discs.isCrowded();
        // Keep full cues for hazards, recovery, special payouts and linked pegs.
        const soften =
          crowded &&
          !stamp &&
          !event.hazard &&
          !event.quotientLinks &&
          !event.reversed &&
          !event.guarded &&
          !event.compounded &&
          !event.novaBursts &&
          !event.echoed;
        const bright = !!stamp || (!!special && !calm && !soften && signal !== 'tap');
        view.glowFilament(event.pegId, hitColour, bright ? 1 : 0.55, bright);
        let strength = part ? 1.35 : 0.8;
        if (special && signal !== 'tap') strength = 1.65 + 0.12 * Math.min(depth, SPECIAL.chainCap);
        if (stamp) strength = 1.6;
        if (soften) strength = Math.min(strength, 1.05);
        if (calm) strength = part ? 0.85 : 0.55;
        if (event.quotientLinks) showQuotient(event.quotientLinks);
        view.flashPeg(event.pegId, strength, hitColour, rim, signal);
        if (calm) break;
        const gain = multiplierInk(event);
        if (event.reversed) reactions.send('reverse', at, repairInk);
        else if (
          !soften &&
          gain !== undefined &&
          !event.guarded &&
          !event.quotientLinks &&
          (gain === SCORE_INKS.factor || special || stamp)
        )
          reactions.send('multiply', at, gain);
        if (stamp && split && !award)
          popups.stampHit(at, stamp, split.reward.ops, split.reward.cash, labelSide);
        popups.score(
          at,
          award ? event.ops : (split?.base.ops ?? event.ops),
          award ? event.cash : (split?.base.cash ?? event.cash),
          false,
          'up',
          labelSide,
          !split && !event.compounded && !event.hazard && !event.passed ? event.after : undefined,
          award,
        );
        if (event.echoed) {
          popups.word(at.clone(), 'Echo ×2', 'popup-cross');
          if (!prefs.reducedMotion) {
            particles.harmonicRipple(at.clone().setZ(DISC_Z + 0.05), PART_COLORS.echoChamber, 0.48);
          }
        }
        if (special && signal !== 'tap')
          specialStrike(event.pegId, event.discId, special, hitColour, depth, crowded);
        else if (stamp && !event.passed)
          sparks(contactPoint(event.pegId, event.discId), hitColour, 6, 1.0);
        break;
      }
      case 'warp': {
        // Out of one socket and in at the other: a ring at each, and a streak across the board.
        view.flashPeg(event.pegId, 1.6);
        view.flashPeg(event.toPegId, 1.6);
        const from = view
          .pegPosition(event.pegId)
          .clone()
          .setZ(DISC_Z + 0.05);
        const to = view
          .pegPosition(event.toPegId)
          .clone()
          .setZ(DISC_Z + 0.05);
        if (!prefs.reducedMotion) {
          particles.ring(from, zAxis, PART_COLORS.wormholePair, 0.35);
          particles.ring(to, zAxis, PART_COLORS.wormholePair, 0.35);
          particles.streak(from, to, PART_COLORS.wormholePair, 24);
        }
        if (!calm) popups.word(to, 'Warp', 'popup-cross');
        break;
      }
      case 'wrap': {
        // Out of the open column and in at its other end, joined by a line up the column.
        const enter: BinRow = event.from === 'bottom' ? 'top' : 'bottom';
        const from = view.binPosition(event.from, event.column).clone();
        const to = view.binPosition(enter, event.column).clone();
        view.flashBin(event.from, event.column, false);
        view.flashBin(enter, event.column, false);
        if (!prefs.reducedMotion) {
          particles.ring(from, zAxis, FACE_GLOW[event.face], 0.35);
          particles.ring(to, zAxis, FACE_GLOW[event.face], 0.35);
          particles.streak(from, to, FACE_GLOW[event.face], 28);
        }
        if (!calm) popups.word(to, 'Round again', 'popup-cross');
        break;
      }
      case 'stamp': {
        // An untouched Minimalist peg pays at the end: the untouched pin rings and glows for 1s.
        if (event.stamp === 'euclidean' && !calm)
          reactions.send('construction', view.pegPosition(event.pegId), STAMP_COLORS.euclidean);
        view.glowFilament(event.pegId, STAMP_COLORS[event.stamp], 1, true);
        view.flashPeg(event.pegId, 1.2, STAMP_COLORS[event.stamp], undefined, pegSignal(event));
        const at = view
          .pegPosition(event.pegId)
          .clone()
          .setZ(DISC_Z + 0.05);
        if (!prefs.reducedMotion) particles.ring(at, zAxis, STAMP_COLORS[event.stamp], 0.3);
        if (!calm)
          popups.stampHit(view.pegPosition(event.pegId), event.stamp, event.ops, event.cash);
        break;
      }
      case 'shatter': {
        // The glass goes: a spray of pale shards and a jolt.
        view.flashPeg(event.pegId, 2);
        const at = view.pegPosition(event.pegId).clone().setZ(DISC_Z);
        sparks(at, PART_COLORS.glassPeg, 36, 2.4);
        if (!calm) {
          rig.shake(0.25);
          popups.word(at, 'Shattered', 'popup-nega');
        }
        break;
      }
      case 'bandBounce':
        if (event.synergy && !calm)
          popups.word(
            view.pegPosition(event.pegId).clone().setZ(DISC_Z),
            PAIR_RULES[event.synergy].name,
            'popup-part',
            hex(PAIR_RULES[event.synergy].color),
          );
        view.flashPeg(event.pegId, 1.5, PART_COLORS.rubberBandPeg);
        view.flashPeg(event.partnerPegId, 1.5, PART_COLORS.rubberBandPeg);
        if (!event.left) view.exhaustBand(event.pegId);
        break;
      case 'transfer': {
        if (!calm && event.novaBursts?.some((b) => b.points > 0)) {
          const landing = lastBinLanding.get(event.discId);
          if (landing) accents.redeem(view.binPosition(landing.row, landing.bin));
        }
        if (calm) break;
        if (event.synergy)
          popups.word(
            view.pegPosition(event.pegId).clone().setZ(DISC_Z),
            PAIR_RULES[event.synergy].name,
            'popup-part',
            hex(PAIR_RULES[event.synergy].color),
          );
        const target = discs.positionOf(event.discId);
        if (!target) break;
        const at = target.clone().setZ(DISC_Z + 0.1);
        const ink = scoreInk(event) ?? PART_COLORS[event.part];
        if (event.novaBursts) {
          for (const { pegId } of event.novaBursts)
            reactions.send('link', view.pegPosition(pegId), ink, at);
        } else reactions.send('link', view.pegPosition(event.pegId), ink, at);
        popups.score(at, event.ops, 0);
        break;
      }
      case 'pulse': {
        view.flashPeg(
          event.pegId,
          0.6 + event.strengthMilli / 1000,
          scoreInk(event),
          undefined,
          pegSignal(event),
        );
        if (calm && !prefs.reducedMotion) {
          particles.streak(
            view.pegPosition(event.sourcePegId).clone().setZ(0.24),
            view.pegPosition(event.pegId).clone().setZ(0.24),
            view.pegGlow(event.sourcePegId),
          );
        }
        if (!calm) {
          const at = view.pegPosition(event.pegId);
          const gain = multiplierInk(event);
          reactions.send(
            'link',
            view.pegPosition(event.sourcePegId),
            scoreInk(event) ?? view.pegGlow(event.sourcePegId),
            at,
          );
          if (gain !== undefined) reactions.send('multiply', at, gain);
          popups.score(at, event.ops, event.cash);
        }
        break;
      }
      case 'cross':
        cross(event);
        break;
      case 'gateFlip': {
        band.illuminateFlip(event.face, prefs.reducedMotion);
        view.flashPeg(event.pegId, 1.6);
        const at = view
          .pegPosition(event.pegId)
          .clone()
          .setZ(DISC_Z + 0.05);
        if (!prefs.reducedMotion) particles.ring(at, zAxis, FACE_GLOW[event.face], 0.3);
        if (!calm) flash(FACE_GLOW[event.face], 'centre', 0.15);
        break;
      }
      case 'split': {
        // Re-entry effects and distant twins don't split at the recorded peg.
        if (event.sourceRelic === 'savantEscher' || event.sourceRelic === 'binEcho') break;
        if (!calm && event.sourceRelic !== 'savantMagritte') {
          const track = options.trackOf(event.discId);
          const index = event.tick - (track?.startTick ?? 0);
          const face = track?.faces[index];
          // Scissors cuts through the chip itself, between sockets.
          const at =
            event.sourceRelic === 'mobiusScissors' && track?.xs[index] !== undefined
              ? frame.toWorld(track.xs[index], track.ys[index]!, DISC_Z)
              : view.pegPosition(event.pegId);
          reactions.send(
            'fork',
            at,
            FACE_GLOW[face === 0 || face === 1 ? face : flip(event.twinFace)],
            at,
            event.discId,
          );
          accents.fork(event.discId, event.twinId, at);
          reactions.send('fork', at, FACE_GLOW[event.twinFace], at, event.twinId);
          if (event.sourceRelic === 'mobiusScissors') break;
        }
        if (event.sourceRelic === 'savantGalton') {
          view.flashPeg(event.pegId, 1.4, 0xffd26a);
          if (!calm) accents.print('bell', view.pegPosition(event.pegId));
          options.vitrine.showGaltonFork(view.pegPosition(event.pegId), prefs.reducedMotion);
          break;
        }
        if (event.sourceRelic === 'savantMagritte') {
          const twin = options.trackOf(event.twinId);
          if (twin?.xs.length) {
            const at = frame.toWorld(twin.xs[0]!, twin.ys[0]!, DISC_Z);
            if (!calm) accents.print('twin', at);
            options.vitrine.showMagritteTwin(at, prefs.reducedMotion);
            if (!calm) popups.word(at, RELICS.savantMagritte.callout, 'popup-cross');
          }
          if (!calm) options.seam.followTwin(() => discs.positionOf(event.twinId), event.twinFace);
          break;
        }
        if (event.sourceRelic === 'wishbone') {
          view.flashPeg(event.pegId, 1.6, 0xffd882);
          if (!calm && !prefs.reducedMotion && prefs.flashes) {
            const origin = view.pegPosition(event.pegId).clone().setZ(0.2);
            const twin = options.trackOf(event.twinId);
            if (twin?.xs.length) {
              const tip = frame.toWorld(twin.xs[0]!, twin.ys[0]!, 0.2);
              const opposite = origin.clone().multiplyScalar(2).sub(tip);
              particles.streak(origin, tip, FACE_GLOW[event.twinFace], 10);
              particles.streak(origin, opposite, FACE_GLOW[flip(event.twinFace)], 10);
            }
          }
          break;
        }
        view.flashPeg(event.pegId, 1.6);
        sparks(view.pegPosition(event.pegId).clone().setZ(0.2), PART_COLORS.splitterPrism, 28, 2.2);
        if (!calm) rig.shake(0.15);
        break;
      }
      case 'stitchCharge':
        view.flashPeg(event.pegId, 1.2);
        break;
      case 'stitchRelease': {
        view.flashPeg(event.pegId, 1.4);
        view.flashPeg(event.partnerPegId, 1.4);
        if (!calm) {
          reactions.send(
            'link',
            view.pegPosition(event.pegId),
            PART_COLORS.stitchPair,
            view.pegPosition(event.partnerPegId),
          );
        } else if (!prefs.reducedMotion) {
          particles.streak(
            view.pegPosition(event.pegId).clone().setZ(0.24),
            view.pegPosition(event.partnerPegId).clone().setZ(0.24),
            PART_COLORS.stitchPair,
            24,
          );
        }
        break;
      }
      case 'relic':
        if (!calm && !event.global && event.relic !== 'turnabout') {
          const gain = multiplierInk(event);
          if (gain !== undefined) {
            const peg = event.targetPeg ?? event.webPeg;
            const at = peg === undefined ? discs.positionOf(event.discId) : view.pegPosition(peg);
            if (at) reactions.send('multiply', at, gain);
          }
        }
        if (event.cardStamp) break; // The gallery frame pulses and the live tally names the edition.
        if (
          event.relic === 'railJet' ||
          event.relic === 'skippingStone' ||
          event.relic === 'redshift' ||
          event.relic === 'velvetRim'
        ) {
          const pos = discs.positionOf(event.discId);
          if (pos && !calm && event.ops.length)
            popups.score(pos.clone(), event.ops, event.cash, true);
          if (
            pos &&
            !calm &&
            !prefs.reducedMotion &&
            (event.relic === 'railJet' || event.relic === 'skippingStone')
          )
            particles.ring(pos, zAxis, event.relic === 'railJet' ? 0xbd83ff : 0x5df9ff, 0.25);
          break;
        }
        if (event.relic === 'turnabout' && event.targetPeg !== undefined) {
          if (!calm) reactions.send('reverse', view.pegPosition(event.targetPeg), repairInk);
          view.flashPeg(event.targetPeg, 1.5, repairInk, undefined, 'refund');
          if (!calm)
            popups.word(
              view.pegPosition(event.targetPeg).clone().setZ(DISC_Z),
              'Turnabout',
              'popup-part',
              '#55dec3',
            );
          break;
        }
        if (event.webPeg !== undefined) {
          if (!calm) accents.print('web', view.pegPosition(event.webPeg));
          options.vitrine.fireMiroPeg(event.webPeg, prefs.reducedMotion);
          popups.score(view.pegPosition(event.webPeg).clone().setZ(0.2), event.ops, event.cash);
          break;
        }
        if (event.relic === 'savantEuclid' && event.proofPegs?.length) {
          const { points, colour: proofColour } = lightProof(
            view,
            event.proofPegs,
            event.proofFace,
          );
          if (!calm) accents.print('proof', points[0]!, points[points.length - 1]!);
          options.vitrine.showEuclidProof(points, proofColour, prefs.reducedMotion);
          points.forEach((_, idx) => {
            if (!prefs.reducedMotion && idx > 0) {
              const fromPos = points[idx - 1]!.clone().setZ(0.24);
              const toPos = points[idx]!.clone().setZ(0.24);
              particles.streak(fromPos, toPos, proofColour, 14);
            }
          });
          if (event.quotientLinks) showQuotient(event.quotientLinks, true);
          if (!calm) {
            popups.word(points[0]!.clone(), RELICS.savantEuclid.callout, 'popup-cross');
            popups.score(points[0]!.clone().setZ(0.2), event.ops, event.cash, true);
          }
          break;
        }
        if (event.relic === 'savantChirico') {
          const hitId = lastContactPeg.get(event.discId);
          const hitPeg = hitId !== undefined ? pegs[hitId] : undefined;
          if (hitPeg) {
            const { from, to } = lightMirror(view, cabinet, hitPeg);
            if (!calm) accents.print('mirror', from, to);
            options.vitrine.showChiricoMirror(from, to, prefs.reducedMotion);
            if (!calm) popups.score(to.clone().setZ(0.2), event.ops, event.cash);
            break;
          }
        }
        if (event.relic === 'savantDali') {
          const landing = lastBinLanding.get(event.discId);
          if (landing) {
            // Follow the paid slabs, including wrapped edges and blocked shutters.
            const adj = (event.splashes ?? []).map((slab) => slab % cabinet.bins.length);
            const centre = view.binPosition(landing.row, landing.bin).clone();
            const targets = adj.map((b) => {
              view.flashBin(landing.row, b, false);
              return view.binPosition(landing.row, b).clone();
            });
            if (!calm) for (const at of [centre, ...targets]) accents.print('melt', at);
            options.vitrine.showDaliSplash(centre, targets, prefs.reducedMotion);
            if (!calm) {
              popups.word(centre.clone(), RELICS.savantDali.callout, 'popup-cross');
              popups.score(
                centre.clone(),
                event.ops,
                event.cash,
                true,
                landing.row === 'top' ? 'down' : 'up',
              );
            }
            break;
          }
        }
        if (event.relic === 'savantEscher') {
          const landing = lastBinLanding.get(event.partnerId ?? event.discId);
          const fromPos = landing
            ? view.binPosition(landing.row, landing.bin).clone()
            : frame.toWorld(cabinet.width / 2, cabinet.height - 40);
          const toPos = fromPos.clone();
          toPos.y = frame.toWorld(cabinet.width / 2, cabinet.launchY).y;
          if (!calm) accents.print('stair', fromPos);
          options.vitrine.showEscherWarp(fromPos, toPos, prefs.reducedMotion);
          if (!calm) popups.word(toPos.clone(), RELICS.savantEscher.callout, 'popup-cross');
          break;
        }
        if (
          event.landingBonus &&
          (event.relic === 'savantMagritte' || event.relic === 'savantGalton')
        ) {
          const landing = lastBinLanding.get(event.discId);
          if (!calm && landing)
            popups.word(
              view.binPosition(landing.row, landing.bin).clone(),
              '×' + (1 + event.landingBonus / 1000),
              'popup-cross',
            );
          break;
        }
        if (event.relic === 'savantMagritte') break;
        if (event.relic === 'savantMobius') {
          const centre = frame.toWorld(cabinet.width / 2, cabinet.height / 2, 0.04);
          if (!calm)
            accents.print('loop', centre, new THREE.Vector3(frame.worldWidth * 0.42, 0, 0));
          options.vitrine.showMobiusLoop(centre, frame.worldWidth, prefs.reducedMotion);
          if (!calm) {
            popups.word(centre.clone(), RELICS.savantMobius.callout, 'popup-cross');
            popups.score(centre.clone().setZ(0.2), event.ops, event.cash, true);
          }
          break;
        }
        if (event.relic === 'savantGalton') {
          if (event.audit?.galtonClosing) {
            const centerSlots = [
              view.binPosition('bottom', 2).clone(),
              view.binPosition('bottom', 3).clone(),
              view.binPosition('top', 2).clone(),
              view.binPosition('top', 3).clone(),
            ];
            view.flashBin('bottom', 2, false);
            view.flashBin('bottom', 3, false);
            view.flashBin('top', 2, false);
            view.flashBin('top', 3, false);
            if (!calm) accents.print('bell', centerSlots[0]!.clone().lerp(centerSlots[1]!, 0.5));
            options.vitrine.showGaltonBell(centerSlots, prefs.reducedMotion);
            const mid = frame.toWorld(cabinet.width / 2, cabinet.launchY + 40, 0.1);
            if (!calm) {
              popups.word(mid.clone(), RELICS.savantGalton.callout, 'popup-cross');
              popups.score(mid, event.ops, event.cash, true);
            }
          }
          break;
        }
        if (event.fusion) {
          const birth = event.fusion;
          const pos = frame.toWorld(birth.x, birth.y, DISC_Z);
          if (!prefs.reducedMotion && prefs.flashes) {
            drawPath(event.discId, event.tick - 32, event.tick, FACE_GLOW[birth.face], 0.09);
            drawPath(birth.otherId, event.tick - 32, event.tick, FACE_GLOW[flip(birth.face)], 0.09);
            if (calm) particles.ring(pos, zAxis, FUSION_LIGHT, 0.36);
          }
          popups.word(pos, 'Purple PLÖNK', 'popup-part', '#b87cff');
        } else if (
          [
            'lookingGlass',
            'fullHouse',
            'bookends',
            'groundingStrap',
            'euclidsChord',
            'kleinLoop',
            'apertureShift',
            'goldNotchMitosis',
            'prismCascade',
            'wishbone',
            'binEcho',
            'ghostReel',
            'billiardResonance',
            'sympatheticBins',
            'solarInversion',
            'returnTrip',
            'tallyStick',
          ].includes(event.relic)
        )
          popups.word(
            discs.positionOf(event.discId)?.clone() ??
              frame.toWorld(cabinet.width / 2, cabinet.launchY),
            RELICS[event.relic].name,
            'popup-cross',
          );
        popups.score(
          frame.toWorld(cabinet.width / 2, cabinet.launchY + 40, 0.1),
          event.ops,
          event.cash,
          true,
          'up',
          undefined,
          event.scaled ? event.after : undefined,
        );
        break;
      case 'bin': {
        lastBinLanding.set(event.discId, { row: event.row, bin: event.bin });
        view.flashBin(
          event.row,
          event.bin,
          !calm,
          calm
            ? 1
            : settle(event.after).raw >= LANDING_MILESTONE
              ? 1.45
              : catchImpulse(options.trackOf(event.discId), event.tick),
        );
        const at = view.binPosition(event.row, event.bin);
        const gain = calm ? undefined : multiplierInk(event);
        if (gain !== undefined) reactions.send('multiply', at, gain);
        const binColour = calm && coinColour !== undefined ? coinColour : FACE_GLOW[event.face];
        if (event.copyStamp) popups.word(at.clone(), 'Copied', 'popup-cross');
        if (event.discBonus) popups.word(at.clone(), DISCS[event.discBonus].name, 'popup-cross');
        if (prefs.flashes && !prefs.reducedMotion) {
          particles.burst({
            at,
            colour: binColour,
            count: calm ? 4 : 12,
            speed: 2.6,
            life: 0.7,
            size: 0.05,
            direction: new THREE.Vector3(0, event.row === 'bottom' ? 1 : -1, 0.3).normalize(),
            bias: 0.75,
            gravity: event.row === 'bottom' ? 5 : -5,
          });
        }
        if (calm) break;
        popups.score(
          at,
          event.ops,
          event.cash,
          true,
          event.row === 'top' ? 'down' : 'up',
          undefined,
          undefined,
          award,
        );
        break;
      }
      case 'settle': {
        options.vitrine.clearMiroWeb();
        // The drop's verdict, struck over the middle of the board once the last chip is in.
        if (calm || event.payout === 0) break;
        const takes = diving || event.payout < 0;
        view.showPayout(takes ? -Math.abs(event.payout) : event.payout);
        popups.total(
          frame.toWorld(cabinet.width / 2, cabinet.height / 2, 0.4),
          event.payout,
          takes,
        );
        rig.shake(0.25);
        break;
      }
      case 'guard': {
        const color = PART_COLORS[event.part];
        const at = view.pegPosition(event.hazardId).clone().setZ(DISC_Z);
        view.flashPeg(event.pegId, 1.35, color, undefined, 'refund');
        view.flashPeg(event.hazardId, 1.45, color, undefined, 'refund');
        if (!calm) {
          reactions.send('link', view.pegPosition(event.pegId), repairInk, at);
          reactions.send('repair', at, repairInk);
        }
        if (!calm && event.bonusMilli) {
          popups.word(
            at,
            PARTS[event.part].name + ' +' + event.bonusMilli / 10 + '%',
            'popup-part',
            hex(color),
          );
        }
        break;
      }
      case 'house': {
        if (event.action === 'block' || event.action === 'tip')
          view.flashPeg(event.pegId, 1.6, HAZARD_COLORS[event.hazard], undefined, 'drain');
        const label =
          event.action === 'tip'
            ? 'Tipped'
            : event.action === 'block'
              ? event.hazard === 'toll'
                ? 'Toll taken'
                : 'Shut'
              : event.action === 'hold'
                ? 'Held'
                : null;
        if (label && !calm)
          popups.word(view.pegPosition(event.pegId).clone().setZ(0.22), label, 'popup-cross');
        break;
      }
      case 'loopRelease':
        if (!calm) popups.word(frame.toWorld(event.x, event.y, DISC_Z), 'Rebound', 'popup-cross');
        break;
      case 'cap':
        break;
    }
  };

  return {
    warn: accents.warn,
    stopWarnings: accents.stopWarnings,
    onEvent(event, coinColour) {
      award = calm ? undefined : meter.read(event);
      if (!calm) {
        impact.hit(event, award?.tier ?? 0);
        relay.hit(event);
        accents.hit(event);
      }
      view.motifEvent(event);
      const link = calm ? undefined : trace.read(event);
      if (link && link.depth > 1 && event.kind === 'contact') {
        const ink = scoreInk(event);
        if (ink !== undefined)
          drawPath(event.discId, link.from, event.tick, ink, link.depth >= 3 ? 0.1 : 0.07);
      }
      onEvent(event, link?.depth ?? 0, coinColour);
      return link?.depth ?? 0;
    },
    mintCross(event, finish, first) {
      if (first) return quietRide(event, finish);
      calmCross(event, mintTrailColour(finish));
      return 0;
    },
    scoreHold() {
      return award && award.tier >= 4 && prefs.flashes && !prefs.reducedMotion ? 0.055 : 0;
    },
    timeScale() {
      let factor = 1;
      for (const window of windows) {
        // Hold the slow speed, then ease back up over the last fifth of the window.
        const ramp = Math.min(1, window.remaining / (window.length * 0.2));
        factor = Math.min(factor, window.factor + (1 - window.factor) * (1 - ramp));
      }
      return factor;
    },
    startDrop(takes = false) {
      debit = takes;
      popups.setDebit(debit);
      discs.setDebit(debit);
      diving = false;
      meter.clear();
      impact.clear();
      relay.clear();
      accents.clear();
      award = undefined;
      strikes.reset();
      reactions.clear();
      discs.clearScores();
      options.seam.clear();
      view.clearRailMarks();
      view.clearPegEffects();
      popups.clear();
      options.vitrine.clearMiroWeb();
      options.vitrine.clearPulses();
      lastContactPeg.clear();
      lastBinLanding.clear();
      bandRides = 0;
      trace.clear();
    },
    setCalm(next) {
      if (next) {
        reactions.clear();
        meter.clear();
        impact.clear();
        relay.clear();
        accents.clear();
      }
      calm = next;
    },
    reset() {
      diving = false;
      meter.clear();
      impact.clear();
      relay.clear();
      accents.clear();
      award = undefined;
      strikes.reset();
      reactions.clear();
      options.vitrine.clearMiroWeb();
      options.vitrine.clearPulses();
      lastContactPeg.clear();
      lastBinLanding.clear();
      windows.length = 0;
      bandRides = 0;
      trace.clear();
      band.cancel();
      view.clearJackpotPulses();
      options.seam.clear();
      view.clearRailMarks();
      view.clearPegEffects();
      discs.reset();
      particles.clear();
      popups.clear();
      view.setBacklight(0);
      rig.rock(0);
      rig.lean(0, 0, 1);
    },
    update(dt) {
      meter.advance(dt);
      impact.update(dt);
      relay.update(dt);
      accents.update(dt, discs.isCrowded());
      strikes.update(dt);
      reactions.update(dt);
      for (let i = windows.length - 1; i >= 0; i--) {
        windows[i]!.remaining -= dt;
        if (windows[i]!.remaining <= 0) windows.splice(i, 1);
      }
      const ride = band.current();
      view.setBacklight(band.backlight());
      if (ride) {
        const lean = (ride.from === 'left' ? -1 : 1) * 0.16 * Math.cos(Math.PI * ride.t);
        rig.lean(lean, 0.025, 1.07);
      } else {
        rig.lean(0, 0, 1);
      }
    },
  };
}
