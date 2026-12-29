import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';

/**
 * Brass needles set in the glass, one draw call. They have no head or tail, so a needle turned by
 * a half-turn is the same needle: across the board they turn by exactly that much, and the field
 * meets itself at the seam. Arrows could not.
 *
 * Each needle is a damped spring toward the blend of its resting lie and the lie round every
 * PLÖNK near it. Lines blend by doubled angle, where a line and its half-turn are one point.
 */
const PITCH = 0.2;
const REACH = 0.85;
const PULL = 5;
const STIFFNESS = 210;
const DAMPING = 7.5;

/** The resting lie at `x` from -1 (left rail) to 1 (right rail): half a turn from rail to rail. */
export function restAngle(x: number): number {
  return ((x + 1) / 2) * Math.PI;
}

/** The shorter way round between two lines, in (-π/2, π/2]. */
export function lineTurn(from: number, to: number): number {
  const d = (to - from) / Math.PI;
  return (d - Math.ceil(d - 0.5)) * Math.PI;
}

export interface CompassArea {
  readonly width: number;
  readonly top: number;
  readonly bottom: number;
  readonly pegs: readonly THREE.Vector3[];
  readonly clear: number;
  /** Rails that join without a twist need no turn between them: every needle rests upright. */
  readonly straight?: boolean;
}

export function createCompass(area: CompassArea, prefs: Prefs) {
  const at: number[] = [];
  const half = area.width / 2 - 0.1;
  let row = 0;
  for (let y = area.bottom + 0.08; y < area.top - 0.08; y += PITCH * 0.87, row++)
    for (let x = -half + ((row % 2) * PITCH) / 2; x <= half; x += PITCH)
      if (!area.pegs.some((peg) => (peg.x - x) ** 2 + (peg.y - y) ** 2 < area.clear ** 2))
        at.push(x, y);
  const count = at.length / 2;
  const place = new Float32Array(at);
  const angle = new Float32Array(count);
  const speed = new Float32Array(count);
  /** x: angle, y: how strongly a PLÖNK holds it. */
  const pose = new Float32Array(count * 2);
  const rest = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    rest[i] =
      angle[i] =
      pose[i * 2] =
        restAngle(area.straight ? 0 : place[i * 2]! / (area.width / 2));
  }
  const geometry = new THREE.InstancedBufferGeometry();
  // A lozenge: a needle seen from above, with a ridge down its middle for the light to split on.
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, 0, 0, 0, 1, 0, 1, 0, 0, 0, -1, 0], 3),
  );
  geometry.setIndex([0, 2, 1, 0, 3, 2]);
  geometry.setAttribute('place', new THREE.InstancedBufferAttribute(place, 2));
  const poses = new THREE.InstancedBufferAttribute(pose, 2).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('pose', poses);
  geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec2 place, pose;
      varying float side, shine, held;
      void main() {
        vec2 dir = vec2(cos(pose.x), sin(pose.x));
        // The key light comes from the upper left; a needle flashes as it lies across it.
        float across = abs(dir.x * -0.6 - dir.y * 0.8);
        shine = pow(1.0 - across, 6.0);
        held = pose.y;
        side = position.y;
        vec2 p = position.xy * vec2(0.084 + 0.02 * held, 0.0125 + 0.004 * held);
        p = place + dir * p.x + vec2(-dir.y, dir.x) * p.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.003, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float side, shine, held;
      void main() {
        vec3 brass = mix(vec3(0.24, 0.16, 0.07), vec3(0.62, 0.44, 0.2), step(0.0, side));
        vec3 ink = mix(brass, vec3(1.35, 1.12, 0.74), clamp(shine * 0.8 + held * 0.55, 0.0, 1.0));
        gl_FragColor = vec4(ink, 0.62 + 0.3 * shine + 0.35 * held);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Compass field';
  mesh.renderOrder = 11;
  mesh.frustumCulled = false;
  const near = new Float32Array(16);
  let live = 0;
  let still = true;
  return {
    root: mesh,
    count,
    begin(): void {
      live = 0;
    },
    magnet(x: number, y: number): void {
      if (live * 2 + 1 >= near.length) return;
      near[live * 2] = x;
      near[live * 2 + 1] = y;
      live++;
    },
    update(dt: number): void {
      if (!mesh.visible || prefs.reducedMotion || (still && !live)) return;
      const span = Math.min(dt, 1 / 20);
      const steps = Math.ceil(span / (1 / 120));
      const h = span / steps;
      let moving = 0;
      for (let i = 0; i < count; i++) {
        const x = place[i * 2]!;
        const y = place[i * 2 + 1]!;
        let held = 0;
        let c = 0;
        let s = 0;
        for (let k = 0; k < live; k++) {
          const dx = x - near[k * 2]!;
          const dy = y - near[k * 2 + 1]!;
          const d2 = (dx * dx + dy * dy) / (REACH * REACH);
          if (d2 > 4) continue;
          const w = Math.exp(-2 * d2);
          // Round the PLÖNK: at right angles to the way out from it, doubled.
          const r2 = dx * dx + dy * dy || 1;
          c -= (w * PULL * (dx * dx - dy * dy)) / r2;
          s -= (w * PULL * 2 * dx * dy) / r2;
          held = Math.max(held, w);
        }
        let goal = rest[i]!;
        if (held > 0.002) goal = Math.atan2(s + Math.sin(2 * goal), c + Math.cos(2 * goal)) / 2;
        const settled = held <= 0.002 && Math.abs(speed[i]!) < 0.01;
        if (settled && Math.abs(lineTurn(angle[i]!, goal)) < 0.002 && !pose[i * 2 + 1]) continue;
        for (let n = 0; n < steps; n++) {
          speed[i]! += (lineTurn(angle[i]!, goal) * STIFFNESS - speed[i]! * DAMPING) * h;
          angle[i]! += speed[i]! * h;
        }
        pose[i * 2] = angle[i]!;
        const glow = pose[i * 2 + 1]! + (held - pose[i * 2 + 1]!) * Math.min(1, dt * 9);
        pose[i * 2 + 1] = glow < 0.003 ? 0 : glow;
        moving++;
      }
      still = moving === 0;
      if (!still) poses.needsUpdate = true;
    },
  };
}
