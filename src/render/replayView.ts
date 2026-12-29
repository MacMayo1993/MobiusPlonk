import { createLandingSeal, LANDING_MILESTONE } from './fx/landingSeal.ts';
import { createRelayBeam } from './fx/relicRelay.ts';
import { createEvolution, promotions } from './fx/evolution.ts';
import * as THREE from 'three';
import {
  PHYSICS,
  activeChoices,
  discRadiusMilli,
  encounter,
  faceBefore,
  facingMap,
  hazardGuards,
  hazardMap,
  placementMap,
  stampMap,
  type BinRow,
  type Cabinet,
  type RunState,
  type RelicId,
  type PartId,
  buildPegs,
} from '../core/index.ts';
import { createCabinetView } from './cabinetView.ts';
import { SLAB_Z, type CabinetFrame } from './coords.ts';
import {
  createDiscFactory,
  DISC_Z,
  createTrail,
  drawTrail,
  TRAIL_POINTS,
  type DiscState,
} from './discsView.ts';
import { sampleTracks, type DisplayTrack } from './dropTracks.ts';
import { createLandedChips } from './landedChips.ts';
import { stairPosition } from './fx/savantFx.ts';
import { createCabinetImpact, IMPACT_LIFE } from './fx/cabinetImpact.ts';
import { scoreTier } from './impacts.ts';
import { createSpotlight } from './fx/spotlight.ts';
import { createReplayLights, palette, type ReplayStrike } from './replayLights.ts';
import { createPassage, createPulseFan } from './fx/replayPassage.ts';
import { createReplayBurst } from './fx/replayBurst.ts';
import { createPlonkLight, lightTier, rimHeat } from './fx/plonkLight.ts';
import { setScoreRim } from './fx/scoreRim.ts';
import { NEGA_FINISH, chipTrailColour } from './palette.ts';
import { replayMotion, replayOrigin } from './replayMotion.ts';
import type { Prefs } from './prefs.ts';
import type { Stage } from './stage.ts';
import { createFinishes } from './looks/finishes.ts';
import { createTrailMaterial } from './trailMaterial.ts';

export interface Recording {
  readonly recordDisc?: number;
  /** The drop beat the player's best. */
  readonly record?: boolean;
  /** What each PLONK's catcher paid, by disc id. */
  readonly landed?: ReadonlyMap<number, string>;
  readonly before: RunState;
  readonly tracks: readonly DisplayTrack[];
}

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
  const view = createCabinetView(cab, frame, {
    prefs,
    makeDisc,
    compact: true,
    flareOverlay: true,
  });
  view.setQuality('light');
  createFinishes(view.surfaces, makeDisc, scene.environment).setQuality('light');
  view.setIdleDiscVisible(false);
  view.showMintChute(false);
  const impact = createCabinetImpact(view, frame.len(cab.pegRadius), prefs, stage.seam);
  const chipLight = new THREE.PointLight(0xffffff, 0, 3.3, 1.6);
  scene.add(impact.root, chipLight);
  const focus = createSpotlight(prefs);
  const burst = createReplayBurst();
  const lightsForReplay = createReplayLights(cab, view, prefs, frame.len(cab.pegRadius));
  const seal = createLandingSeal(cab, frame, view, prefs);
  scene.add(seal.root);
  const beam = createRelayBeam();
  const ends = Array.from({ length: 5 }, () => new THREE.Vector3());
  const evolution = createEvolution(prefs);
  const light = createPlonkLight(prefs, frame.worldWidth / 2, frame.worldHeight / 2);
  const passage = createPassage();
  const fan = createPulseFan(buildPegs(cab).length);
  const trail = createTrail(createTrailMaterial());
  const tail = Array.from({ length: TRAIL_POINTS }, () => new THREE.Vector3());
  const viewport = new THREE.Vector2();
  let lightTime = 0;
  scene.add(
    beam.mesh,
    evolution.root,
    burst.mesh,
    passage.mesh,
    fan.mesh,
    trail.mesh,
    lightsForReplay.savants.root,
    lightsForReplay.reactions.mesh,
    light.root,
    light.reflections,
  );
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
      stage.seam.update(camera, viewport.set(aspect, 1), 0);
    });
    let current: Recording | undefined;
    let scale = 1;
    return {
      close() {
        stage.seam.clear();
        screen.close();
      },
      select(
        record: Recording,
        id: number,
        cuts: ReadonlySet<number>,
        impacts: { strikes: readonly (ReplayStrike | undefined)[]; best: ReplayStrike | undefined },
        birth?: {
          parent: number;
          item: RelicId | PartId | 'seamTwin';
          peg?: number;
          bin?: { row: BinRow; index: number };
        },
        rows: readonly { points: number; bin?: { row: BinRow; index: number } }[] = [],
      ) {
        const promoted = promotions(rows);
        const pocket = rows.findIndex((row) => !!row.bin);
        const binAt = rows[pocket]?.bin;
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
        const stairStart = fork && birth?.item === 'savantEscher' && point(fork);
        let hit: ReplayStrike | undefined;
        const colour = (impact: ReplayStrike) =>
          impact === impacts.best || impact === fork ? 0xffcf55 : palette[impact.tone];
        const clock = lightsForReplay.start(
          selected.track,
          strikes,
          impacts.best,
          !!record.before.stamps?.length,
          fork && { hit: fork, from: point(fork)!, to: first },
          (impact) => {
            if (!prefs.flashes || prefs.reducedMotion) return;
            const spawn = impact.stop.spawn;
            const item = impact === fork ? birth?.item : spawn?.item;
            const child = spawn && record.tracks.find((t) => t.track.discId === spawn.twin)?.track;
            const to = child ? frame.toWorld(child.xs[0]!, child.ys[0]!, DISC_Z) : first;
            const from = point(impact) ?? to;
            const { savants } = lightsForReplay;
            if (item === 'savantGalton') savants.galtonFork(from, undefined, false);
            if (item === 'savantEscher') savants.escherWarp(from, to, undefined, false);
            if (item === 'savantMagritte') savants.magritteTwin(to, undefined, false);
          },
        );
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
            originIndex?: number,
            cue?: {
              index: number;
              progress: number;
              targets: readonly { peg: number; arrival: number }[];
            },
            timing?: {
              ms: number;
              times: readonly number[];
              relay?: { peg: number; count: number; progress: number };
            },
          ) {
            const opening = intro && tick < selected.track.startTick ? intro.at(tick) : undefined;
            const latest = clock(tick, opening?.before ? -1 : index);
            const event = cue && strikes[cue.index]?.stop.effect;
            const cross = event?.kind === 'cross' ? event : undefined;
            const mark = cue
              ? strikes[cue.index]
              : originIndex !== undefined && latest
                ? strikes[originIndex]
                : latest;
            fan.mesh.visible = passage.mesh.visible = trail.mesh.visible = false;
            stage.seam.beginPower();
            seal.clear();
            if (
              binAt &&
              timing &&
              index >= pocket &&
              selected.finish !== NEGA_FINISH &&
              (record.recordDisc === id || tally.points >= LANDING_MILESTONE)
            ) {
              seal.show(
                binAt.row,
                binAt.index,
                record.recordDisc === id,
                (timing.ms - timing.times[pocket]!) / 1000,
              );
            }
            beam.mesh.visible = false;
            chipLight.intensity = 0;
            // Presentation time continues during fan-outs even though the recorded
            // flight is stationary. Rebuild only the visible interval on any seek.
            impact.clear();
            let tierShown = 0;
            if (timing && !opening && !cross) {
              for (let k = index; k > 0; k--) {
                const age = Math.max(0, (timing.ms - timing.times[k]!) / 1000);
                if (age >= IMPACT_LIFE) break;
                const s = strikes[k];
                if (!s) continue;
                const delta = s.points ?? 0;
                const tier = scoreTier(delta, s.stop.points ?? 0);
                if (s === mark) tierShown = tier;
                if (s.stop.effect) impact.hit(s.stop.effect, tier, age);
                else if (s.stop.bin && tier) impact.landing(s.stop.bin, tier, age);
                if (s.stop.flip) impact.hit(s.stop.flip, tier, age);
              }
              impact.update(0);
            }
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
            if (age === 0) lightsForReplay.advance(0);
            const now = tick / PHYSICS.tickHz;
            evolution.begin();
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
                // Widen at distant copies, then settle on the child.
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
              const tint = chipTrailColour(state.face, state.finish);
              const track = selected.track;
              let spread = 0;
              if (stairStart && opening && !opening.before) {
                const t = opening.pan;
                stairPosition(stairStart, first, t, frame.len(cab.pegRadius), coin.position);
                coin.position.z = DISC_Z + 0.24 * Math.sin(Math.PI * t);
                centre.copy(coin.position);
                distance = 265 + 135 * (1 - t) + 100 * Math.sin(Math.PI * t);
              } else if (cue && cross) {
                const i = cross.tick - track.startTick;
                const a = frame.toWorld(
                  track.xs[i - 1] ?? state.x,
                  track.ys[i - 1] ?? state.y,
                  DISC_Z,
                );
                const b = frame.toWorld(track.xs[i] ?? state.x, track.ys[i] ?? cross.y, DISC_Z);
                passage.ride(a, b, cue.progress, faceBefore(cross), cross.face, coin);
                centre.lerp(coin.position, THREE.MathUtils.smoothstep(cue.progress, 0, 0.12));
                distance += 145 * Math.sin(Math.PI * cue.progress);
              } else if (cue && origin && cue.targets.length) {
                spread = Math.sin(Math.PI * cue.progress);
                centre.lerp(origin, 0.64 * spread);
                distance += 85 * spread;
                if (prefs.flashes)
                  fan.show(origin, coin.position, cue.targets, view.pegPosition, cue.progress);
              }
              if (tier >= 3 && !cross && !state.resting && !prefs.reducedMotion && prefs.flashes) {
                // Rebuild from recorded samples so a seek cannot draw through the seam.
                trail.points.length = 0;
                trail.points.push(tail[0]!.copy(coin.position).setZ(0.006));
                for (
                  let i = Math.ceil(pose.tick) - track.startTick - 1;
                  i >= 0 && trail.points.length < TRAIL_POINTS;
                  i--
                ) {
                  if (cuts.has(track.startTick + i + 1) || track.xs[i] === undefined) break;
                  const p = tail[trail.points.length]!.copy(
                    frame.toWorld(track.xs[i]!, track.ys[i]!, 0.006),
                  );
                  if (p.distanceTo(trail.points.at(-1)!) > 0.55) break;
                  trail.points.push(p);
                }
                trail.colour.setHex(tint).multiplyScalar(2.2);
                drawTrail(trail, radius * 0.84, radius * 5, undefined, 0, tier >= 5, now * 8);
                trail.mesh.visible = trail.points.length > 1;
              }
              if (tier >= 7 && prefs.flashes && !prefs.reducedMotion) {
                chipLight.position.copy(coin.position).setZ(0.028);
                chipLight.color.setHex(tint);
                chipLight.intensity = 1.1;
              }
              stage.seam.addPower(coin.position, radius, tier);
              const at = promoted[index] ?? -1;
              if (timing && at >= 0 && !opening && !cross)
                evolution.add(coin.position, radius, tier, (timing.ms - timing.times[at]!) / 1000);
              const relay = timing?.relay;
              if (relay && prefs.flashes && !prefs.reducedMotion && zoom) {
                const aspect = viewport.x || 1;
                const height = frame.len(distance) / Math.min(1, aspect);
                ends[0]!.copy(view.pegPosition(relay.peg));
                for (let q = 0; q < relay.count; q++) {
                  const x = (q + 0.5) / relay.count - 0.5;
                  ends[q + 1]!.set(
                    centre.x + height * aspect * x * 0.88,
                    centre.y - height * 0.295,
                    0,
                  );
                }
                ends[relay.count + 1]!.copy(coin.position);
                beam.draw(ends.slice(0, relay.count + 2), relay.progress, height * 0.008);
              }
              setScoreRim(coin, tier);
              light.add(
                coin,
                radius,
                cross && cue && cue.progress >= 0.5
                  ? chipTrailColour(cross.face, state.finish)
                  : tint,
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
              if (origin) spot.lerp(origin, reach * 0.33 + 0.49 * spread);
              focus.show(spot, radius * (1.85 + 0.9 * reach) + 0.71 * spread);
              focus.update(1);
            }
            for (; n < others.length; n++) others[n]!.visible = false;
            batch(others);
            evolution.flush();
            light.flush();
            screen.draw();
            return tierShown;
          },
        };
      },
    };
  };
}
