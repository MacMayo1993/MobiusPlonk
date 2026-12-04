import * as THREE from 'three';
import type { Cabinet, Face } from '../core/index.ts';
import type { CabinetFrame } from './coords.ts';
import { PALETTE } from './palette.ts';

/**
 * A two-faced coin: cobalt with one punched dot on the front (+z), vermilion with two stamped
 * bars on the back. Showing the other face is a real half-turn about the vertical axis.
 */
export function createDiscFactory(cabinet: Cabinet, frame: CabinetFrame): () => THREE.Object3D {
  const r = frame.len(cabinet.discRadius);
  const thickness = frame.len(5);
  const body = new THREE.CylinderGeometry(r, r, thickness, 48);
  body.rotateX(Math.PI / 2);
  const rim = new THREE.MeshStandardMaterial({
    color: PALETTE.brass,
    metalness: 0.85,
    roughness: 0.32,
  });
  const cobalt = new THREE.MeshStandardMaterial({
    color: PALETTE.cobalt,
    metalness: 0.3,
    roughness: 0.4,
  });
  const vermilion = new THREE.MeshStandardMaterial({
    color: PALETTE.vermilion,
    metalness: 0.3,
    roughness: 0.4,
  });
  const mark = new THREE.MeshBasicMaterial({ color: PALETTE.enamel });
  const dot = new THREE.CircleGeometry(r * 0.22, 24);
  const bar = new THREE.PlaneGeometry(r * 0.22, r * 1.1);
  const face = thickness / 2 + 0.002;

  return () => {
    const coin = new THREE.Group();
    coin.add(new THREE.Mesh(body, [rim, cobalt, vermilion]));
    const front = new THREE.Mesh(dot, mark);
    front.position.z = face;
    coin.add(front);
    for (const dx of [-r * 0.3, r * 0.3]) {
      const back = new THREE.Mesh(bar, mark);
      back.position.set(dx, 0, -face);
      back.rotation.y = Math.PI;
      coin.add(back);
    }
    return coin;
  };
}

export interface DiscState {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly face: Face;
}

export interface DiscsView {
  readonly root: THREE.Group;
  /** Show exactly these discs; others are hidden. */
  sync(discs: readonly DiscState[]): void;
  update(dt: number): void;
}

/** Pooled discs for drop playback. Face changes animate as a half-turn. */
export function createDiscsView(
  frame: CabinetFrame,
  makeDisc: () => THREE.Object3D,
  reducedMotion: boolean,
): DiscsView {
  const root = new THREE.Group();
  const pool = new Map<number, { object: THREE.Object3D; turns: number; face: Face }>();
  const FLIP_SPEED = Math.PI / 0.22; // radians per second

  return {
    root,
    sync(discs) {
      const seen = new Set<number>();
      for (const disc of discs) {
        seen.add(disc.id);
        let entry = pool.get(disc.id);
        if (!entry) {
          const object = makeDisc();
          object.rotation.y = disc.face * Math.PI;
          entry = { object, turns: disc.face, face: disc.face };
          pool.set(disc.id, entry);
          root.add(object);
        }
        if (disc.face !== entry.face) {
          entry.face = disc.face;
          entry.turns += 1;
          if (reducedMotion) entry.object.rotation.y = entry.turns * Math.PI;
        }
        entry.object.visible = true;
        entry.object.position.copy(frame.toWorld(disc.x, disc.y, 0.05));
      }
      for (const [id, entry] of pool) if (!seen.has(id)) entry.object.visible = false;
    },
    update(dt) {
      for (const entry of pool.values()) {
        const target = entry.turns * Math.PI;
        const current = entry.object.rotation.y;
        entry.object.rotation.y = Math.min(target, current + FLIP_SPEED * dt);
      }
    },
  };
}
