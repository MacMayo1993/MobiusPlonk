import * as THREE from 'three';
import type { Cabinet, Face, Side } from '../core/index.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAIL_HOUSING } from './cabinetView.ts';
import type { CabinetFrame } from './coords.ts';
import { FACE_GLOW } from './palette.ts';
import { glowTexture, shadowTexture, tunnelTexture } from './textures.ts';

/**
 * The rest of the Möbius strip. The board is the front straight of a loop; the band leaves
 * each rail, curls behind the board and carries a half-twist across the back, so board and
 * band together are one surface with one edge. A disc that goes through a rail rides the band
 * round to the other rail (a ghost stands in for it) and comes back showing its other face:
 * the twist is what flips it.
 *
 * The band is two-toned, cobalt on one side and vermilion on the other, and runs through a
 * tunnel of rectangular frames that twist with it. Through the glass board the back straight
 * shows one colour on the left and the other on the right: the twist is visible at rest.
 *
 * Band coordinates: s ∈ [0, 1] runs from the left rail, round the back, to the right rail;
 * v ∈ [-1, 1] runs across the band, +1 at the top of the board at s = 0.
 */
export interface MobiusBand {
  readonly root: THREE.Group;
  /**
   * Send a ghost round the band from `from` at cabinet height `y`. False if every ghost is busy.
   * `onDone` runs when the ghost reaches the other rail.
   */
  ride(options: RideOptions): boolean;
  /** How strongly the board should be lit from behind right now (0..1). */
  backlight(): number;
  isRiding(): boolean;
  /** Ghost progress of the newest ride (0..1), and the side it left from; null when idle. */
  current(): { from: Side; t: number } | null;
  cancel(): void;
  update(dt: number): void;
}

export interface RideOptions {
  readonly from: Side;
  readonly y: number;
  readonly faceBefore: Face;
  readonly duration: number;
  readonly onDone: () => void;
}

interface Ride {
  readonly options: RideOptions;
  readonly ghost: Ghost;
  readonly v0: number;
  elapsed: number;
}

interface Ghost {
  readonly group: THREE.Group;
  readonly coin: THREE.Object3D;
  readonly aura: THREE.Mesh;
  readonly auraMaterial: THREE.MeshBasicMaterial;
  readonly light: THREE.PointLight;
  readonly shadow: THREE.Mesh;
  readonly shadowMaterial: THREE.MeshBasicMaterial;
  readonly trail: THREE.Mesh;
  readonly trailMaterial: THREE.MeshBasicMaterial;
  busy: boolean;
}

const SAMPLES = 360;
const ACROSS = 16;
const TRAIL_SAMPLES = 48;
/** Tunnel frames along the band, and how far each stands off the band's surface. */
const FRAMES = 36;
const FRAME_DEPTH = 0.34;
/** Resting colours: the frames are dim steel, the edges warm. Both are light, not surfaces. */
const FRAME_REST = new THREE.Color(0.06, 0.075, 0.11);
const EDGE_REST = new THREE.Color(0.55, 0.36, 0.17);
/** The virtual lamp behind the band that casts a ghost's silhouette onto the board. */
const LAMP = new THREE.Vector3(0, 0.5, -9);
/** Ghosts are drawn larger than discs so they read from behind the board. */
const GHOST_SCALE = 1.7;

export function createMobiusBand(
  cabinet: Cabinet,
  frame: CabinetFrame,
  makeDisc: () => THREE.Object3D,
): MobiusBand {
  const root = new THREE.Group();
  root.name = 'mobius-band';

  const halfBoard = frame.len(cabinet.railRight - cabinet.railLeft) / 2;
  const xL = -(halfBoard + RAIL_HOUSING);
  const xR = halfBoard + RAIL_HOUSING;
  const z0 = -0.02;
  const depth = 3.4;
  const reach = 1.0; // how far each loop bulges out past its rail
  const halfWidth = frame.worldHeight / 2;
  const centreY = 0;

  // Centreline, sampled densely then resampled by arc length so s is uniform along the band.
  const raw: THREE.Vector3[] = [];
  const zc = z0 - depth / 2;
  const bz = depth / 2;
  for (let i = 0; i <= 200; i++) {
    const phi = Math.PI / 2 + (i / 200) * Math.PI;
    raw.push(new THREE.Vector3(xL + reach * Math.cos(phi), centreY, zc + bz * Math.sin(phi)));
  }
  for (let i = 1; i < 100; i++) {
    raw.push(new THREE.Vector3(xL + (xR - xL) * (i / 100), centreY, z0 - depth));
  }
  for (let i = 0; i <= 200; i++) {
    const phi = -Math.PI / 2 + (i / 200) * Math.PI;
    raw.push(new THREE.Vector3(xR + reach * Math.cos(phi), centreY, zc + bz * Math.sin(phi)));
  }
  const lengths = [0];
  for (let i = 1; i < raw.length; i++)
    lengths.push(lengths[i - 1]! + raw[i]!.distanceTo(raw[i - 1]!));
  const total = lengths[lengths.length - 1]!;
  const loopLength = lengths[200]!;
  const twistStart = loopLength / total;
  const twistEnd = 1 - twistStart;

  const centre: THREE.Vector3[] = [];
  const tangent: THREE.Vector3[] = [];
  const across: THREE.Vector3[] = [];
  let cursor = 0;
  for (let k = 0; k <= SAMPLES; k++) {
    const target = (k / SAMPLES) * total;
    while (cursor < raw.length - 2 && lengths[cursor + 1]! < target) cursor++;
    const a = raw[cursor]!;
    const b = raw[cursor + 1]!;
    const f = (target - lengths[cursor]!) / (lengths[cursor + 1]! - lengths[cursor]! || 1);
    centre.push(a.clone().lerp(b, Math.min(1, Math.max(0, f))));
  }
  for (let k = 0; k <= SAMPLES; k++) {
    const prev = centre[Math.max(0, k - 1)]!;
    const next = centre[Math.min(SAMPLES, k + 1)]!;
    const t = next.clone().sub(prev).normalize();
    tangent.push(t);
    // Width direction: up, turned through a half-twist about the tangent across the back.
    const s = k / SAMPLES;
    const u = Math.min(1, Math.max(0, (s - twistStart) / (twistEnd - twistStart)));
    const theta = Math.PI * u * u * (3 - 2 * u);
    const normal = new THREE.Vector3(-t.z, 0, t.x);
    across.push(
      new THREE.Vector3(0, 1, 0)
        .multiplyScalar(Math.cos(theta))
        .addScaledVector(normal, Math.sin(theta)),
    );
  }

  const sampleAt = (s: number, field: THREE.Vector3[], out: THREE.Vector3): THREE.Vector3 => {
    const x = Math.min(1, Math.max(0, s)) * SAMPLES;
    const i = Math.min(SAMPLES - 1, Math.floor(x));
    return out.copy(field[i]!).lerp(field[i + 1]!, x - i);
  };
  const pointAt = (s: number, v: number, out: THREE.Vector3): THREE.Vector3 => {
    const w = sampleAt(s, across, new THREE.Vector3());
    return sampleAt(s, centre, out).addScaledVector(w, v * halfWidth);
  };

  // Surface. Front faces are the loop's inner side (they face the camera on the left half of
  // the back straight); back faces the outer side.
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const tiles = Math.round(total / (halfWidth * 0.5));
  for (let k = 0; k <= SAMPLES; k++) {
    for (let j = 0; j <= ACROSS; j++) {
      const v = -1 + (2 * j) / ACROSS;
      const p = centre[k]!.clone().addScaledVector(across[k]!, v * halfWidth);
      positions.push(p.x, p.y, p.z);
      uvs.push((k / SAMPLES) * tiles, (v + 1) / 2);
    }
  }
  for (let k = 0; k < SAMPLES; k++) {
    for (let j = 0; j < ACROSS; j++) {
      const a = k * (ACROSS + 1) + j;
      const b = a + ACROSS + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const lines = tunnelTexture();
  const sideMaterial = (face: Face, base: number, side: THREE.Side): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({
      color: base,
      roughness: 0.7,
      metalness: 0.1,
      emissive: FACE_GLOW[face],
      emissiveMap: lines,
      emissiveIntensity: 0.5,
      side,
    });
  const sides = [
    sideMaterial(0, 0x0c1838, THREE.FrontSide),
    sideMaterial(1, 0x34100a, THREE.BackSide),
  ];
  for (const material of sides) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // Edges: lines of light along both edges of the band. With the board's caps they close into
  // a single loop: a Möbius strip has one edge.
  const edgeMaterial = new THREE.MeshBasicMaterial({ color: EDGE_REST.clone() });
  for (const v of [-1, 1]) {
    const points: THREE.Vector3[] = [];
    for (let k = 0; k <= SAMPLES; k += 2) points.push(pointAt(k / SAMPLES, v, new THREE.Vector3()));
    root.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 240, 0.022, 8),
        edgeMaterial,
      ),
    );
  }

  // The tunnel: rectangular frames round the band, standing FRAME_DEPTH off each side. Built in
  // a unit frame (x along the band, y across it, z off it) and placed per instance.
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const t = 0.028;
  const span = halfWidth + 0.05;
  const frameGeometry = mergeGeometries([
    bar(t, 2 * span, t, 0, 0, FRAME_DEPTH),
    bar(t, 2 * span, t, 0, 0, -FRAME_DEPTH),
    bar(t, t, 2 * FRAME_DEPTH + t, 0, span, 0),
    bar(t, t, 2 * FRAME_DEPTH + t, 0, -span, 0),
  ]);
  const frames = new THREE.InstancedMesh(
    frameGeometry,
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    FRAMES,
  );
  frames.frustumCulled = false;
  const frameS: number[] = [];
  {
    const along = new THREE.Vector3();
    const width = new THREE.Vector3();
    const off = new THREE.Vector3();
    const at = new THREE.Vector3();
    const placement = new THREE.Matrix4();
    for (let i = 0; i < FRAMES; i++) {
      const s = (i + 0.5) / FRAMES;
      frameS.push(s);
      sampleAt(s, tangent, along).normalize();
      sampleAt(s, across, width).normalize();
      off.crossVectors(along, width).normalize();
      placement.makeBasis(along, width, off).setPosition(sampleAt(s, centre, at));
      frames.setMatrixAt(i, placement);
      frames.setColorAt(i, FRAME_REST);
    }
  }
  root.add(frames);

  // Ghosts.
  const glow = glowTexture();
  const shade = shadowTexture();
  const makeGhost = (): Ghost => {
    const group = new THREE.Group();
    const coin = makeDisc();
    coin.scale.setScalar(GHOST_SCALE);
    // The ghost lights itself: it is seen through the board, away from the key light.
    coin.traverse((object) => {
      object.castShadow = false;
      if (!(object instanceof THREE.Mesh)) return;
      const material = object.material as THREE.Material;
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      const lit = material.clone();
      if (lit.emissive.getHex() === 0) lit.emissive.copy(lit.color);
      lit.emissiveIntensity = 1.3;
      object.material = lit;
    });
    const auraMaterial = new THREE.MeshBasicMaterial({
      map: glow,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0,
    });
    const aura = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), auraMaterial);
    aura.renderOrder = 2;
    const light = new THREE.PointLight(0xffffff, 0, 3.2, 1.6);
    group.add(coin, aura, light);
    group.visible = false;

    // The ghost's silhouette, thrown onto the glass as light in its colour.
    const shadowMaterial = new THREE.MeshBasicMaterial({
      map: shade,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40), shadowMaterial);
    shadow.renderOrder = 12;
    shadow.visible = false;

    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(TRAIL_SAMPLES * 2 * 3), 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    trailGeometry.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(TRAIL_SAMPLES * 2 * 3), 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    const trailIndex: number[] = [];
    for (let i = 0; i < TRAIL_SAMPLES - 1; i++) {
      const a = i * 2;
      trailIndex.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    trailGeometry.setIndex(trailIndex);
    const trailMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const trail = new THREE.Mesh(trailGeometry, trailMaterial);
    trail.frustumCulled = false;
    trail.renderOrder = 2;
    trail.visible = false;
    root.add(group, shadow, trail);
    return {
      group,
      coin,
      aura,
      auraMaterial,
      light,
      shadow,
      shadowMaterial,
      trail,
      trailMaterial,
      busy: false,
    };
  };
  const ghosts = [makeGhost(), makeGhost(), makeGhost()];
  const rides: Ride[] = [];

  const cabinetToV = (y: number): number => frame.toWorld(0, y).y / halfWidth;
  /** The ghost keeps its height round the loops and crosses the band's axis mid-twist. */
  const vAt = (ride: Ride, s: number): number => {
    const w = sampleAt(s, across, new THREE.Vector3());
    return ride.v0 * w.y;
  };
  const sAt = (ride: Ride, t: number): number => {
    const eased = 0.35 * t + 0.65 * t * t * (3 - 2 * t);
    return ride.options.from === 'left' ? eased : 1 - eased;
  };

  const position = new THREE.Vector3();
  const along = new THREE.Vector3();
  const width = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const p = new THREE.Vector3();

  const placeGhost = (ride: Ride): void => {
    const t = Math.min(1, ride.elapsed / ride.options.duration);
    const s = sAt(ride, t);
    const v = vAt(ride, s);
    pointAt(s, v, position);
    sampleAt(s, tangent, along).normalize();
    sampleAt(s, across, width).normalize();
    // The coin's +z (cobalt) side: toward the camera at s = 0 for a cobalt-up disc. Following
    // the band's own normal through the twist turns it to face away by s = 1.
    normal.crossVectors(width, along).normalize();
    if (ride.options.faceBefore === 1) normal.negate();
    const y = new THREE.Vector3().crossVectors(normal, along);
    basis.makeBasis(along, y, normal);
    const { ghost } = ride;
    ghost.group.position.copy(position);
    ghost.coin.quaternion.setFromRotationMatrix(basis);
    // Aura faces the camera roughly; the band is behind the board, so +z is close enough.
    const fadeIn = Math.min(1, t * 6);
    const fadeOut = Math.min(1, (1 - t) * 6);
    const presence = Math.min(fadeIn, fadeOut);
    ghost.auraMaterial.opacity = 0.95 * presence;
    ghost.light.intensity = 4 * presence;

    // Shadow: project the ghost's silhouette from the lamp onto the board face (z = 0).
    const k = -LAMP.z / (position.z - LAMP.z);
    p.copy(position).sub(LAMP).multiplyScalar(k).add(LAMP);
    const onBoard =
      Math.abs(p.x) < halfBoard &&
      Math.abs(p.y) < frame.worldHeight / 2 - 0.1 &&
      position.z < -0.05;
    ghost.shadow.visible = onBoard;
    if (onBoard) {
      const r = frame.len(cabinet.discRadius) * GHOST_SCALE * k;
      const facing = Math.abs(normal.z);
      ghost.shadow.position.set(p.x, p.y, 0.004);
      ghost.shadow.rotation.z = Math.atan2(normal.y, normal.x);
      ghost.shadow.scale.set(r * Math.max(0.07, facing), r, 1);
      const edge = Math.min(1, (halfBoard - Math.abs(p.x)) / 0.4);
      ghost.shadowMaterial.opacity = 0.32 * edge * presence;
    }

    // Trail painted on the band behind the ghost.
    const positionAttr = ghost.trail.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colourAttr = ghost.trail.geometry.getAttribute('color') as THREE.BufferAttribute;
    const colour = new THREE.Color(FACE_GLOW[ride.options.faceBefore]);
    const flipped = new THREE.Color(FACE_GLOW[ride.options.faceBefore === 0 ? 1 : 0]);
    const head = t;
    const tail = Math.max(0, t - 0.45);
    for (let i = 0; i < TRAIL_SAMPLES; i++) {
      const f = i / (TRAIL_SAMPLES - 1);
      const tt = head + (tail - head) * f;
      const ss = sAt(ride, tt);
      const vv = vAt(ride, ss);
      const spread = 0.07 * (1 - f);
      pointAt(ss, vv + spread, p);
      positionAttr.setXYZ(i * 2, p.x, p.y, p.z);
      pointAt(ss, vv - spread, p);
      positionAttr.setXYZ(i * 2 + 1, p.x, p.y, p.z);
      const mix = colour.clone().lerp(flipped, tt);
      const intensity = 1.3 * (1 - f) * (1 - f) * presence;
      colourAttr.setXYZ(i * 2, mix.r * intensity, mix.g * intensity, mix.b * intensity);
      colourAttr.setXYZ(i * 2 + 1, mix.r * intensity, mix.g * intensity, mix.b * intensity);
    }
    positionAttr.needsUpdate = true;
    colourAttr.needsUpdate = true;
    const tint = colour.clone().lerp(flipped, t);
    ghost.auraMaterial.color.copy(tint);
    ghost.shadowMaterial.color.copy(tint);
    ghost.light.color.copy(tint);
  };

  const release = (ride: Ride): void => {
    ride.ghost.busy = false;
    ride.ghost.group.visible = false;
    ride.ghost.shadow.visible = false;
    ride.ghost.trail.visible = false;
    ride.ghost.light.intensity = 0;
  };

  let flow = 0;
  let surge = 0;
  const frameColour = new THREE.Color();
  const scratch = new THREE.Color();

  return {
    root,
    ride(options) {
      const ghost = ghosts.find((g) => !g.busy);
      if (!ghost) return false;
      ghost.busy = true;
      ghost.group.visible = true;
      ghost.trail.visible = true;
      const ride: Ride = { options, ghost, v0: cabinetToV(options.y), elapsed: 0 };
      rides.push(ride);
      placeGhost(ride);
      return true;
    },
    backlight() {
      let amount = 0;
      for (const ride of rides) {
        const t = Math.min(1, ride.elapsed / ride.options.duration);
        // Flash up fast, hold while the ghost is behind the board, fade as it comes back.
        const up = Math.min(1, t * 8);
        const down = Math.min(1, (1 - t) * 3.5);
        amount = Math.max(amount, Math.min(up, down));
      }
      return amount;
    },
    isRiding: () => rides.length > 0,
    current() {
      const ride = rides[rides.length - 1];
      return ride
        ? { from: ride.options.from, t: Math.min(1, ride.elapsed / ride.options.duration) }
        : null;
    },
    cancel() {
      for (const ride of rides.splice(0)) release(ride);
    },
    update(dt) {
      surge = Math.max(rides.length > 0 ? 1 : 0, surge - dt * 1.5);
      flow += dt * (0.05 + surge * 0.9);
      lines.offset.x = -flow;
      for (const material of sides) material.emissiveIntensity = 0.5 + surge * 1.2;
      edgeMaterial.color.copy(EDGE_REST).multiplyScalar(1 + surge * 2.2);
      // Frames near a ghost light up in its colour; the rest breathe with the surge.
      for (let i = 0; i < FRAMES; i++) {
        frameColour.copy(FRAME_REST).multiplyScalar(1 + surge * 1.5);
        for (const ride of rides) {
          const ghostS = sAt(ride, Math.min(1, ride.elapsed / ride.options.duration));
          const near = Math.max(0, 1 - Math.abs(frameS[i]! - ghostS) * 9);
          if (near > 0)
            frameColour.add(
              scratch.copy(ride.ghost.auraMaterial.color).multiplyScalar(near * near * 3),
            );
        }
        frames.setColorAt(i, frameColour);
      }
      if (frames.instanceColor) frames.instanceColor.needsUpdate = true;
      for (let i = rides.length - 1; i >= 0; i--) {
        const ride = rides[i]!;
        ride.elapsed += dt;
        placeGhost(ride);
        if (ride.elapsed >= ride.options.duration) {
          rides.splice(i, 1);
          release(ride);
          ride.options.onDone();
        }
      }
    },
  };
}
