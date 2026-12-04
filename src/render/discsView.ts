import * as THREE from 'three';
import type { Cabinet, Face } from '../core/index.ts';
import type { CabinetFrame } from './coords.ts';
import { brassMaterial } from './materials.ts';
import type { Prefs } from './prefs.ts';
import { FACE_COLORS, FACE_GLOW, PALETTE } from './palette.ts';

/** Height of a disc's centre above the board face, in world units. */
export const DISC_Z = 0.034;

/**
 * A two-faced coin: a brass rim around inset enamel faces, cobalt with one raised dot on the
 * front (+z), vermilion with two raised bars on the back. Showing the other face is a real
 * half-turn about the vertical axis.
 */
export function createDiscFactory(cabinet: Cabinet, frame: CabinetFrame): () => THREE.Group {
  const r = frame.len(cabinet.discRadius);
  const half = 0.03;
  const inset = half * 0.6;
  // Rim profile (radius, height), swept around the coin's axis.
  const rimGeometry = new THREE.LatheGeometry(
    [
      new THREE.Vector2(r * 0.8, -inset),
      new THREE.Vector2(r * 0.83, -half),
      new THREE.Vector2(r * 0.95, -half),
      new THREE.Vector2(r, -half * 0.55),
      new THREE.Vector2(r, half * 0.55),
      new THREE.Vector2(r * 0.95, half),
      new THREE.Vector2(r * 0.83, half),
      new THREE.Vector2(r * 0.8, inset),
    ],
    48,
  );
  rimGeometry.rotateX(Math.PI / 2);
  const faceGeometry = new THREE.CircleGeometry(r * 0.81, 40);
  const dotGeometry = new THREE.CylinderGeometry(r * 0.2, r * 0.22, half * 0.5, 24);
  dotGeometry.rotateX(Math.PI / 2);
  const barGeometry = new THREE.BoxGeometry(r * 0.17, r * 0.95, half * 0.5);

  const rim = brassMaterial();
  rim.side = THREE.DoubleSide;
  const enamel = (face: Face): THREE.MeshPhysicalMaterial =>
    new THREE.MeshPhysicalMaterial({
      color: FACE_COLORS[face],
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      emissive: FACE_COLORS[face],
      emissiveIntensity: 0.22,
    });
  const cobalt = enamel(0);
  const vermilion = enamel(1);
  const mark = new THREE.MeshStandardMaterial({ color: PALETTE.enamel, roughness: 0.35 });
  // GDD art direction: a bright nick on one rim, so the roll and the turn are visible.
  const nickGeometry = new THREE.BoxGeometry(r * 0.16, r * 0.12, half * 2.1);
  const nick = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff4d6,
    emissiveIntensity: 0.9,
  });

  const shadowed = (mesh: THREE.Mesh): THREE.Mesh => {
    mesh.castShadow = true;
    return mesh;
  };

  return () => {
    const coin = new THREE.Group();
    coin.add(shadowed(new THREE.Mesh(rimGeometry, rim)));
    const front = shadowed(new THREE.Mesh(faceGeometry, cobalt));
    front.position.z = inset;
    const back = shadowed(new THREE.Mesh(faceGeometry, vermilion));
    back.position.z = -inset;
    back.rotation.y = Math.PI;
    const dot = shadowed(new THREE.Mesh(dotGeometry, mark));
    dot.position.z = inset + half * 0.25;
    coin.add(front, back, dot);
    const notch = new THREE.Mesh(nickGeometry, nick);
    notch.position.y = r * 0.95;
    coin.add(notch);
    for (const dx of [-r * 0.28, r * 0.28]) {
      const bar = shadowed(new THREE.Mesh(barGeometry, mark));
      bar.position.set(dx, 0, -inset - half * 0.25);
      coin.add(bar);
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
  /** Hide a live disc while something else stands in for it (the band ride). */
  setHidden(id: number, hidden: boolean): void;
  /** World position of a live disc, if it is on the board. */
  positionOf(id: number): THREE.Vector3 | null;
  /** Unhide everything and clear trails. */
  reset(): void;
  update(dt: number): void;
}

const TRAIL_POINTS = 24;
/** A frame-to-frame jump longer than this is a cut (seam crossing), not motion. */
const CUT = 1;

interface Trail {
  readonly mesh: THREE.Mesh;
  readonly points: THREE.Vector3[];
  colour: THREE.Color;
}

function createTrail(material: THREE.Material): Trail {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(TRAIL_POINTS * 2 * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    ),
  );
  geometry.setAttribute(
    'color',
    new THREE.BufferAttribute(new Float32Array(TRAIL_POINTS * 2 * 4), 4).setUsage(
      THREE.DynamicDrawUsage,
    ),
  );
  const index: number[] = [];
  for (let i = 0; i < TRAIL_POINTS - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  return { mesh, points: [], colour: new THREE.Color() };
}

function drawTrail(trail: Trail, width: number): void {
  const position = trail.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  const colour = trail.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
  const { points } = trail;
  const count = points.length;
  for (let i = 0; i < TRAIL_POINTS; i++) {
    const p = points[Math.min(i, count - 1)];
    if (!p) {
      position.setXYZ(i * 2, 0, 0, 0);
      position.setXYZ(i * 2 + 1, 0, 0, 0);
      colour.setXYZW(i * 2, 0, 0, 0, 0);
      colour.setXYZW(i * 2 + 1, 0, 0, 0, 0);
      continue;
    }
    const ahead = points[Math.min(count - 1, Math.max(0, i - 1))]!;
    const behind = points[Math.min(count - 1, i + 1)]!;
    let nx = -(ahead.y - behind.y);
    let ny = ahead.x - behind.x;
    const length = Math.sqrt(nx * nx + ny * ny) || 1;
    const fade = i < count ? 1 - i / TRAIL_POINTS : 0;
    nx = (nx / length) * width * fade;
    ny = (ny / length) * width * fade;
    position.setXYZ(i * 2, p.x + nx, p.y + ny, p.z);
    position.setXYZ(i * 2 + 1, p.x - nx, p.y - ny, p.z);
    const alpha = 0.5 * fade * fade;
    const { r, g, b } = trail.colour;
    colour.setXYZW(i * 2, r, g, b, alpha);
    colour.setXYZW(i * 2 + 1, r, g, b, alpha);
  }
  position.needsUpdate = true;
  colour.needsUpdate = true;
}

interface Entry {
  readonly object: THREE.Object3D;
  readonly trail: Trail;
  turns: number;
  face: Face;
  spin: number;
  hidden: boolean;
  live: boolean;
  readonly last: THREE.Vector3;
}

/** Pooled discs for drop playback: roll, face half-turns and a fading trail in the face colour. */
export function createDiscsView(
  frame: CabinetFrame,
  makeDisc: () => THREE.Object3D,
  radius: number,
  prefs: Prefs,
): DiscsView {
  const root = new THREE.Group();
  root.name = 'discs';
  const pool = new Map<number, Entry>();
  const FLIP_SPEED = Math.PI / 0.2; // radians per second
  const trailMaterial = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const clearTrail = (entry: Entry): void => {
    entry.trail.points.length = 0;
    drawTrail(entry.trail, 0);
  };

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
          entry = {
            object,
            trail: createTrail(trailMaterial),
            turns: disc.face,
            face: disc.face,
            spin: 0,
            hidden: false,
            live: false,
            last: new THREE.Vector3(),
          };
          pool.set(disc.id, entry);
          root.add(object, entry.trail.mesh);
        }
        if (disc.face !== entry.face) {
          entry.face = disc.face;
          entry.turns += 1;
          // While hidden (riding the band) the flip happens out of sight.
          if (prefs.reducedMotion || entry.hidden) entry.object.rotation.y = entry.turns * Math.PI;
        }
        const next = frame.toWorld(disc.x, disc.y, DISC_Z);
        if (!entry.live || next.distanceTo(entry.last) > CUT) clearTrail(entry);
        else {
          const dx = next.x - entry.last.x;
          entry.spin -= (dx / radius) * Math.sign(Math.cos(entry.object.rotation.y) || 1);
        }
        entry.live = true;
        entry.last.copy(next);
        entry.object.position.copy(next);
        entry.object.rotation.z = entry.spin;
        entry.object.visible = !entry.hidden;
      }
      for (const [id, entry] of pool) {
        if (seen.has(id)) continue;
        entry.live = false;
        entry.object.visible = false;
        clearTrail(entry);
      }
    },
    setHidden(id, hidden) {
      const entry = pool.get(id);
      if (!entry) return;
      entry.hidden = hidden;
      entry.object.visible = entry.live && !hidden;
      if (hidden) {
        clearTrail(entry);
        entry.object.rotation.y = entry.turns * Math.PI;
      }
    },
    positionOf(id) {
      const entry = pool.get(id);
      return entry?.live ? entry.object.position : null;
    },
    reset() {
      for (const entry of pool.values()) {
        entry.hidden = false;
        entry.object.rotation.y = entry.turns * Math.PI;
        clearTrail(entry);
      }
    },
    update(dt) {
      for (const entry of pool.values()) {
        const target = entry.turns * Math.PI;
        entry.object.rotation.y = Math.min(target, entry.object.rotation.y + FLIP_SPEED * dt);
        if (!entry.live || entry.hidden || prefs.reducedMotion) continue;
        const { points } = entry.trail;
        const head = points[0];
        if (!head || head.distanceToSquared(entry.last) > 1e-6) {
          const point = points.length >= TRAIL_POINTS ? points.pop()! : new THREE.Vector3();
          points.unshift(point.copy(entry.last).setZ(0.006));
        } else if (points.length > 1) {
          // Standing still: let the tail catch up.
          points.pop();
        }
        entry.trail.colour.setHex(FACE_GLOW[entry.face]);
        drawTrail(entry.trail, radius * 0.75);
      }
    },
  };
}
