import * as THREE from 'three';
import {
  activeChoices,
  discRadiusMilli,
  encounter,
  facingMap,
  hazardGuards,
  hazardMap,
  placementMap,
  stampMap,
  type Cabinet,
  type RunState,
} from '../core/index.ts';
import { createCabinetView } from './cabinetView.ts';
import { SLAB_Z, type CabinetFrame } from './coords.ts';
import { createDiscFactory, DISC_Z, type DiscState } from './discsView.ts';
import { sampleTracks, type DisplayTrack } from './dropTracks.ts';
import { createLandedChips } from './landedChips.ts';
import { createSpotlight } from './fx/spotlight.ts';
import { lightTier } from './fx/plonkLight.ts';
import { setScoreRim } from './fx/scoreRim.ts';
import { NEGA_FINISH } from './palette.ts';
import { replayMotion } from './replayMotion.ts';
import type { Prefs } from './prefs.ts';
import type { Stage } from './stage.ts';

export interface Recording {
  readonly before: RunState;
  readonly tracks: readonly DisplayTrack[];
}

export interface ReplayHit {
  peg: number;
  linked: number[];
  loss: boolean;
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
  const view = createCabinetView(cab, frame, { prefs, makeDisc, compact: true });
  view.setQuality('light');
  view.setIdleDiscVisible(false);
  view.showMintChute(false);
  const focus = createSpotlight(prefs);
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
    const centre = new THREE.Vector3();
    const screen = stage.present(host, scene, camera, (aspect) => {
      const height = follow
        ? frame.len(265) / Math.min(1, aspect)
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
      select(record: Recording, id: number, cuts: ReadonlySet<number>) {
        const selected = record.tracks.find((t) => t.track.discId === id)!;
        if (current !== record) {
          scale = board(record.before, selected.finish === NEGA_FINISH);
          current = record;
        }
        view.setInspect(null);
        const motion = replayMotion(selected, cuts, cab.discRadius * scale);
        const states: DiscState[] = [];
        let hit: ReplayHit | undefined;
        return {
          endTick: motion.end,
          draw(tick: number, points: number, mark: ReplayHit | undefined, zoom: boolean) {
            const pose = motion.at(tick);
            follow = zoom;
            centre.copy(frame.toWorld(pose.x, pose.y));
            states.length = 0;
            // Personal events can arrive after an early landing. Keep other
            // chips moving while the selected one stays in its pocket.
            sampleTracks(
              record.tracks,
              selected.landing && tick > motion.end ? tick : pose.tick,
              states,
            );
            let n = 0;
            for (const state of states) {
              const active = state.id === selected.id;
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
              setScoreRim(coin, lightTier(points));
              focus.show(coin.position, frame.len(cab.discRadius) * scale * 1.85);
              focus.update(1);
            }
            for (; n < others.length; n++) others[n]!.visible = false;
            batch(others);
            if (hit !== mark) {
              hit = mark;
              view.setInspect(
                mark?.peg ?? null,
                mark?.linked,
                mark?.loss ? 0xff654d : mark?.linked.length ? 0x72ffd8 : 0xffcc59,
              );
            }
            screen.draw();
          },
        };
      },
    };
  };
}
