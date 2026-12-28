import * as THREE from 'three';
import type { Face } from '../../core/index.ts';
import { FACE_GLOW } from '../palette.ts';
import type { Prefs } from '../prefs.ts';
import type { Look } from './catalogue.ts';

/**
 * Shafts of light as soft, dusty quads, all in one draw call. The room is lit, so these lay a pale
 * wash over the picture instead of adding light, which would vanish against the sky.
 */
export type ShaftId = NonNullable<Look['shafts']>;

const CAPACITY = 40;
const PANES = 4;
/** Toward the lower right, away from the key light. */
const SUN = Math.atan2(-6.8, 5.1);
const WARM = new THREE.Color(0xffe2ae);

export interface ShaftArea {
  readonly width: number;
  readonly height: number;
  readonly binWidth: number;
}

export function createShafts(area: ShaftArea, prefs: Prefs) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const attribute = (name: string, size: number): THREE.InstancedBufferAttribute => {
    const made = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * size), size);
    made.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, made);
    return made;
  };
  /** Mouth x and y, direction, length. */
  const lie = attribute('lie', 4);
  /** Half width at the mouth and at the far end, birth, life (0: always lit). */
  const span = attribute('span', 4);
  /** Colour and strength. */
  const ink = attribute('ink', 4);
  geometry.instanceCount = CAPACITY;
  const uniforms = {
    clock: { value: 0 },
    flood: { value: 0 },
    pane: { value: new THREE.Vector2(area.width / 2, area.height / 2) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 lie, span, ink;
      uniform float clock, flood;
      varying vec2 at;
      varying vec4 light;
      varying float bars, lead;
      varying vec2 world;
      void main() {
        float age = clock - span.z;
        float lit = span.w > 0.0
          ? smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.18, 1.0, age / span.w))
          : 0.3 + 0.7 * flood + 0.05 * sin(clock * 0.6 + lie.x * 2.0);
        light = vec4(ink.rgb, ink.a * lit * step(0.0, age));
        if (light.a <= 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        bars = span.w > 0.0 ? 0.0 : 1.0;
        // A rail mouth is a bright point; a beam from outside fades in.
        lead = span.x < 0.02 ? 0.05 : 0.36;
        at = position.xy;
        vec2 dir = vec2(cos(lie.z), sin(lie.z));
        vec2 p = lie.xy + dir * position.x * lie.w
          + vec2(-dir.y, dir.x) * position.y * mix(span.x, span.y, position.x);
        world = p;
        // Window light lands on the glass, so pegs and parts stand clear of it.
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, mix(0.42, 0.004, bars), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float clock;
      uniform vec2 pane;
      varying vec2 at, world;
      varying vec4 light;
      varying float bars, lead;
      float spot(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float drift(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(spot(i), spot(i + vec2(1.0, 0.0)), f.x),
          mix(spot(i + vec2(0.0, 1.0)), spot(i + 1.0), f.x), f.y);
      }
      void main() {
        float edge = 1.0 - smoothstep(mix(0.2, 0.72, bars), 1.0, abs(at.y));
        float along = smoothstep(0.0, lead, at.x) * (1.0 - smoothstep(mix(0.45, 0.6, bars), 1.0, at.x));
        // The window's crossbars, thrown along the beam.
        float cross_ = bars * (1.0 - smoothstep(0.0, 0.03, abs(fract(at.x * 4.0) - 0.5) - 0.02));
        float dust = 0.72 + 0.56 * drift(world * 2.2 + vec2(clock * 0.1, clock * 0.17));
        float a = light.a * edge * along * dust * (1.0 - 0.6 * cross_);
        // It falls on the glass, so it ends where the glass does.
        vec2 inside = pane - abs(world);
        a *= mix(1.0, smoothstep(0.0, 0.05, min(inside.x, inside.y)), bars);
        gl_FragColor = vec4(light.rgb, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Light shafts';
  // Over the board and its lamps, under PLÖNKS in flight.
  mesh.renderOrder = 45;
  mesh.frustumCulled = false;
  mesh.visible = false;
  let id: ShaftId | null = null;
  let next = 0;
  let last = 0;
  let flood = 0;
  const colour = new THREE.Color();
  const send = (
    x: number,
    y: number,
    turn: number,
    length: number,
    mouth: number,
    end: number,
    strength: number,
    life: number,
    delay = 0,
  ): void => {
    const slot = life ? PANES + (next++ % (CAPACITY - PANES)) : next++;
    lie.setXYZW(slot, x, y, turn, length);
    span.setXYZW(slot, mouth, end, uniforms.clock.value + delay, life);
    ink.setXYZW(slot, colour.r, colour.g, colour.b, strength);
    for (const buffer of [lie, span, ink]) buffer.needsUpdate = true;
    last = Math.max(last, uniforms.clock.value + delay + life);
  };
  return {
    root: mesh,
    count: CAPACITY,
    set(chosen: ShaftId | null): void {
      id = chosen;
      (ink.array as Float32Array).fill(0);
      ink.needsUpdate = true;
      next = last = flood = 0;
      mesh.visible = id === 'window';
      if (id !== 'window') return;
      colour.copy(WARM).multiplyScalar(1.15);
      const reach = area.height * 1.5;
      for (let i = 0; i < PANES; i++) {
        // Set the panes square to the beam, so the gaps between them stay straight.
        const off = (i - (PANES - 1) / 2) * 0.92 + 0.3;
        send(
          -Math.sin(SUN) * off - Math.cos(SUN) * reach * 0.55,
          Math.cos(SUN) * off - Math.sin(SUN) * reach * 0.55,
          SUN,
          reach,
          0.33,
          0.42,
          0.4,
          0,
        );
      }
      next = 0;
    },
    /** A PLÖNK landed. Chips that rise into the top row are lit from the opposite corner. */
    land(at: THREE.Vector3, light: number, rising: boolean, weight: number): void {
      if (id !== 'catcher' || !prefs.flashes) return;
      const turn = -1.32 + (rising ? Math.PI : 0);
      const length = area.height * 0.94;
      const x = at.x - Math.cos(turn) * length * 0.86;
      const y = at.y - Math.sin(turn) * length * 0.86;
      colour.setHex(light).lerp(WARM, 0.55).multiplyScalar(1.2);
      const wide = area.binWidth * 0.62;
      send(x, y, turn, length, wide * 0.24, wide, 0.42 + 0.3 * weight, 1.1 + 0.7 * weight);
      send(x, y, turn, length, wide * 0.06, wide * 0.42, 0.4 + 0.3 * weight, 0.9 + 0.6 * weight);
    },
    /** A PLÖNK leaves or arrives at a rail mouth. */
    cross(at: THREE.Vector3, face: Face, leaving: boolean): void {
      if (id !== 'seam' || !prefs.flashes) return;
      const inward = at.x > 0 ? Math.PI : 0;
      colour.setHex(FACE_GLOW[face]).multiplyScalar(1.5);
      const rays = leaving ? 7 : 9;
      for (let i = 0; i < rays; i++) {
        const spread = (i / (rays - 1) - 0.5) * 2;
        send(
          at.x,
          at.y,
          inward + spread * 0.95 + (i % 2 ? 0.05 : -0.05),
          (leaving ? 1.5 : 2.7) * (1 - 0.4 * spread * spread) * (i % 2 ? 0.72 : 1),
          0.012,
          0.16,
          leaving ? 0.45 : 0.72,
          leaving ? 0.55 : 0.95,
          i * 0.012,
        );
      }
    },
    /** Flood the window for a moment. */
    flood(): void {
      if (prefs.flashes) flood = 1;
    },
    update(dt: number): void {
      if (!id) return;
      if (!prefs.reducedMotion || id !== 'window') uniforms.clock.value += dt;
      flood = Math.max(0, flood - dt / 2.6);
      const target = flood > 0.35 ? 1 : flood / 0.35;
      uniforms.flood.value += (target - uniforms.flood.value) * Math.min(1, dt * 7);
      if (id !== 'window') mesh.visible = uniforms.clock.value < last;
    },
  };
}
