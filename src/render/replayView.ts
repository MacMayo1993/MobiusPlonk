import * as THREE from 'three';
import {
  PHYSICS,
  activeChoices,
  discRadiusMilli,
  encounter,
  facingMap,
  hazardGuards,
  hazardMap,
  placementMap,
  stampMap,
  type BinRow,
  type Cabinet,
  type RunState,
} from '../core/index.ts';
import { createCabinetView } from './cabinetView.ts';
import { SLAB_Z, type CabinetFrame } from './coords.ts';
import { createDiscFactory, DISC_Z, type DiscState } from './discsView.ts';
import { sampleTracks, type DisplayTrack } from './dropTracks.ts';
import { createLandedChips } from './landedChips.ts';
import { createSpotlight } from './fx/spotlight.ts';
import { createReactions } from './fx/reactions.ts';
import { createReplayBurst } from './fx/replayBurst.ts';
import { SCORE_INKS } from './scoreTrace.ts';
import { createPlonkLight, lightTier, rimHeat } from './fx/plonkLight.ts';
import { setScoreRim } from './fx/scoreRim.ts';
import { NEGA_FINISH, chipTrailColour } from './palette.ts';
import { replayLightClock, replayMotion, replayOrigin } from './replayMotion.ts';
import type { Prefs } from './prefs.ts';
import type { Stage } from './stage.ts';

export interface Recording {
  readonly before: RunState;
  readonly tracks: readonly DisplayTrack[];
}

interface ReplayStrike {
  readonly stop: {
    tick: number;
    peg?: number;
    bin?: { row: BinRow; index: number };
    rim?: { x: number; y: number };
    reversed?: boolean;
    pulseSource?: number;
  };
  readonly special: boolean;
  readonly tone: keyof typeof palette;
  readonly sources: readonly number[];
}

const palette = {
  chips: SCORE_INKS.chips,
  mult: SCORE_INKS.mult,
  factor: SCORE_INKS.factor,
  cash: SCORE_INKS.cash,
  loss: SCORE_INKS.loss,
  save: SCORE_INKS.growth,
  tap: 0xffe3a8,
};

/** One lazy cabinet for all replays. Share the GPU and studio, but never touch
 * the live chip pool, camera, effects, board or payout handlers. */
export function createReplayView(stage: Stage, cab: Cabinet, frame: CabinetFrame, prefs: Prefs) {
  const scene = new THREE.Scene();
  scene.environment = stage.scene.environment;
  scene.environmentIntensity = stage.scene.environmentIntensity;
  const lights = stage.scene.children.filter(
    (child): child is THREE.Light => child instanceof THREE.Light,
  );
  const copies = lights.map((light) => light.clone());
  for (const light of copies) {
    if (light instanceof THREE.DirectionalLight) light.shadow.mapSize.setScalar(1024);
    scene.add(light);
  }
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  const makeDisc = createDiscFactory(cab, frame, true);
  const view = createCabinetView(cab, frame, { prefs, makeDisc, compact: true });
  view.setQuality('light');
  view.setIdleDiscVisible(false);
  view.showMintChute(false);
  const focus = createSpotlight(prefs);
  const burst = createReplayBurst();
  const reactions = createReactions(prefs, () => null);
  const light = createPlonkLight(prefs, frame.worldWidth / 2, frame.worldHeight / 2);
  let lightTime = 0;
  scene.add(burst.mesh, reactions.mesh, light.root, light.reflections);
  const siblings = new THREE.Group();
  const batch = createLandedChips(siblings);
  const others: THREE.Group[] = [];
  const lead = new THREE.Group();
  scene.add(view.root, siblings, lead, focus.mesh);

  function board(run: RunState, negative: boolean) {
    const visitor = encounter(run, cab);
    const relics = run.relics.filter((_, i) => !visitor.covered.includes(i));
    const placements = placementMap(run.placements.filter((p) => p.pegId !== run.exhibits?.pawn));
    const ranks = new Map(run.placements.filter((p) => p.rank).map((p) => [p.pegId, p.rank!]));
    const hazards = hazardMap(run.hazards);
    view.setFinish(run.round, run.stage);
    view.setPlacements(placements, ranks, visitor.taken);
    view.setFacing(facingMap(run.placements));
    view.setStamps(stampMap(run.stamps));
    view.setPhased(
      relics.includes('vanishingPoint') ? (activeChoices(run, cab).vanishingPoint ?? []) : [],
    );
    for (const id of visitor.taken) placements.delete(id);
    view.setHazards(
      hazards,
      hazardGuards(cab, placements, hazards, ranks),
      !negative && relics.includes('turnabout'),
    );
    for (const [id, part] of placements)
      view.setPegMemory(
        id,
        part === 'scalingCore' ? run.roundsCleared : (run.boardMemory?.pegs?.[id] ?? 0),
      );
    view.update(0);
    makeDisc.setRelics(relics);
    return discRadiusMilli(relics, run.relicRanks) / 1000;
  }

  return (host: HTMLElement) => {
    for (const [i, light] of lights.entries()) {
      copies[i]!.color.copy(light.color);
      copies[i]!.intensity = light.intensity;
    }
    scene.background = stage.scene.background;
    let follow = true;
    let distance = 265;
    const centre = new THREE.Vector3();
    const screen = stage.present(host, scene, camera, (aspect) => {
      const height = follow
        ? frame.len(distance) / Math.min(1, aspect)
        : Math.max(frame.worldHeight + 0.3, (frame.worldWidth + 0.15) / aspect);
      camera.aspect = aspect;
      camera.position.set(follow ? centre.x : 0, follow ? centre.y : 0, 14);
      camera.zoom =
        (2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / height;
      camera.updateProjectionMatrix();
    });
    let current: Recording | undefined;
    let scale = 1;
    return {
      close: screen.close,
      select(
        record: Recording,
        id: number,
        cuts: ReadonlySet<number>,
        impacts: { strikes: readonly (ReplayStrike | undefined)[]; best: ReplayStrike | undefined },
        birth?: { parent: number; peg?: number; bin?: { row: BinRow; index: number } },
      ) {
        const selected = record.tracks.find((t) => t.track.discId === id)!;
        if (current !== record) {
          scale = board(record.before, selected.finish === NEGA_FINISH);
          current = record;
        }
        view.setInspect(null);
        const motion = replayMotion(selected, cuts, cab.discRadius * scale);
        const states: DiscState[] = [];
        const parent = birth && record.tracks.find((t) => t.track.discId === birth.parent);
        const intro = parent && !prefs.reducedMotion ? replayOrigin(parent, selected) : undefined;
        const strikes = [...impacts.strikes];
        const first = frame.toWorld(selected.track.xs[0]!, selected.track.ys[0]!, DISC_Z);
        const fork: ReplayStrike | undefined =
          birth && intro
            ? {
                stop: {
                  tick: intro.reveal,
                  ...(birth.peg !== undefined && { peg: birth.peg }),
                  ...(birth.bin && { bin: birth.bin }),
                },
                tone: 'tap',
                special: true,
                sources: [],
              }
            : undefined;
        if (fork) strikes[0] = fork;
        const point = (hit: ReplayStrike) => {
          const { peg, bin } = hit.stop;
          if (peg !== undefined) return view.pegPosition(peg);
          if (bin) return view.binPosition(bin.row, bin.index);
          return hit === fork ? first : null;
        };
        let hit: ReplayStrike | undefined;
        const colour = (impact: ReplayStrike) =>
          impact === impacts.best || impact === fork ? 0xffcf55 : palette[impact.tone];
        const advance = (dt: number) => {
          view.update(dt);
          reactions.update(dt);
        };
        const clock = replayLightClock(strikes, {
          clear() {
            view.clearPegEffects();
            reactions.clear();
          },
          advance,
          strike(impact) {
            const { stop, tone, sources } = impact;
            if (stop.bin) view.flashBin(stop.bin.row, stop.bin.index, true);
            if (impact === fork) reactions.send('link', point(impact)!, 0xffcf55, first);
            const peg = stop.peg;
            if (peg === undefined) return;
            const at = view.pegPosition(peg);
            const ink = colour(impact);
            if (stop.pulseSource !== undefined)
              reactions.send('link', view.pegPosition(stop.pulseSource), ink, at);
            const plain =
              !impact.special && impact !== impacts.best && stop.pulseSource === undefined;
            const signal = plain
              ? 'tap'
              : tone === 'save'
                ? 'refund'
                : tone === 'loss'
                  ? 'drain'
                  : tone === 'factor'
                    ? 'mult'
                    : tone;
            const strength = impact === impacts.best ? 1.75 : impact.special ? 1.5 : 0.58;
            view.flashPeg(peg, strength, ink, stop.rim, signal);
            view.glowFilament(peg, ink, impact.special || impact === impacts.best ? 0.65 : 0.22);
            if (signal === 'mult') reactions.send('multiply', at, ink);
            if (tone === 'save') reactions.send(stop.reversed ? 'reverse' : 'repair', at, ink);
            for (const source of sources) {
              view.flashPeg(source, 1.4, ink, undefined, 'refund');
              view.glowFilament(source, ink);
              reactions.send('link', view.pegPosition(source), ink, at);
            }
          },
        });
        const spot = new THREE.Vector3();
        return {
          endTick: motion.end,
          introMs: intro?.duration ?? 0,
          revealMs: intro ? ((intro.reveal - selected.track.startTick) * 1000) / PHYSICS.tickHz : 0,
          draw(
            tick: number,
            tally: { points: number; multMilli: number },
            index: number,
            zoom: boolean,
            pulseOrigin?: number,
          ) {
            const opening = intro && tick < selected.track.startTick ? intro.at(tick) : undefined;
            const latest = clock(tick, opening?.before ? -1 : index);
            const mark = pulseOrigin !== undefined && latest ? strikes[pulseOrigin] : latest;
            const age = mark ? (tick - mark.stop.tick) / PHYSICS.tickHz : Infinity;
            const peg = mark?.stop.peg;
            const bin = mark?.stop.bin;
            const origin = mark && point(mark);
            const feature = mark && (mark.special || mark === impacts.best || !!bin);
            if (feature && origin && prefs.flashes && !prefs.reducedMotion) {
              burst.show(
                origin,
                age,
                colour(mark),
                mark === impacts.best || mark === fork || !!bin,
                mark.tone === 'loss',
              );
            } else burst.mesh.visible = false;
            if (hit !== mark) {
              hit = mark;
              view.setInspect(feature ? (peg ?? null) : null, mark?.sources, mark && colour(mark));
            }
            // The impact itself is visible even on an exact event seek with zero elapsed time.
            if (age === 0) advance(0);
            const now = tick / PHYSICS.tickHz;
            light.begin(now - lightTime);
            lightTime = now;
            const pose = motion.at(tick);
            follow = zoom;
            centre.copy(frame.toWorld(pose.x, pose.y));
            distance = 265;
            const activeId = opening?.before ? parent!.id : selected.id;
            states.length = 0;
            // Personal events can arrive after an early landing. Keep other
            // chips moving while the selected one stays in its pocket.
            sampleTracks(
              record.tracks,
              opening?.sample ?? (selected.landing && tick > motion.end ? tick : pose.tick),
              states,
            );
            if (opening && parent) {
              const from = states.find((state) => state.id === parent.id);
              if (from) {
                const source = frame.toWorld(from.x, from.y);
                // Widen at distant copies (Escher, Magritte), then settle on the child.
                const wide = opening.before
                  ? 400
                  : Math.max(400, 120 + source.distanceTo(centre) * 180);
                distance = 265 + (wide - 265) * (1 - opening.pan);
                centre.lerp(source, 1 - opening.pan);
              }
            }
            let n = 0;
            for (const state of states) {
              const active = state.id === activeId;
              let coin = active ? lead.children[0] : others[n];
              if (!coin || coin.userData.finish !== state.finish) {
                coin?.removeFromParent();
                const next = makeDisc(state.finish, active);
                next.userData.finish = state.finish;
                if (active) lead.add(next);
                else {
                  others[n] = next;
                  siblings.add(next);
                }
                coin = next;
              }
              coin.visible = true;
              coin.position.copy(
                frame.toWorld(state.x, state.y, DISC_Z + (state.resting ? SLAB_Z : 0)),
              );
              coin.rotation.set(0, state.face * Math.PI, active ? pose.spin : 0);
              coin.scale.setScalar(scale);
              if (!active) {
                n++;
                continue;
              }
              const tier = opening ? 0 : lightTier(tally.points);
              const radius = frame.len(cab.discRadius) * scale;
              setScoreRim(coin, tier);
              light.add(
                coin,
                radius,
                chipTrailColour(state.face, state.finish),
                tier,
                0,
                opening ? 0 : rimHeat(tally.multMilli),
              );
              // Let the pool open over the peg without pulling the camera off the selected chip.
              spot.copy(coin.position);
              const reach =
                feature && origin && origin.distanceTo(coin.position) < radius * 3.5
                  ? Math.max(0, 1 - age / 0.48)
                  : 0;
              if (origin) spot.lerp(origin, reach * 0.33);
              focus.show(spot, radius * (1.85 + 0.9 * reach));
              focus.update(1);
            }
            for (; n < others.length; n++) others[n]!.visible = false;
            batch(others);
            light.flush();
            screen.draw();
          },
        };
      },
    };
  };
}
