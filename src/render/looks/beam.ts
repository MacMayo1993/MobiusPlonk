import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';

/**
 * A shaft of light on the catcher a PLÖNK lands in: soft, dusty quads in one draw call. The room
 * is lit, so a beam lays a pale wash over the picture instead of adding light, which would vanish
 * against the sky.
 */

/** Two quads a landing, so a dozen landings can be lit at once. */
const CAPACITY = 24;
/** A little off upright, falling to the right as the key light does. */
const LEAN = -1.32;
const WARM = new THREE.Color(0xffe2ae);

export interface BeamArea {
  readonly height: number;
  readonly binWidth: number;
}

export function createBeam(area: BeamArea, prefs: Prefs) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const attribute = (name: string): THREE.InstancedBufferAttribute => {
    const made = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
    made.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, made);
    return made;
  };
  /** Mouth x and y, direction, length. */
  const lie = attribute('lie');
  /** Half width at the mouth and at the far end, birth, life. */
  const span = attribute('span');
  /** Colour and strength. */
  const ink = attribute('ink');
  geometry.instanceCount = CAPACITY;
  const clock = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 lie, span, ink;
      uniform float clock;
      varying vec2 at, world;
      varying vec4 light;
      void main() {
        float age = clock - span.z;
        float lit = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.18, 1.0, age / max(span.w, 0.001)));
        light = vec4(ink.rgb, ink.a * lit);
        if (light.a <= 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        at = position.xy;
        vec2 dir = vec2(cos(lie.z), sin(lie.z));
        world = lie.xy + dir * position.x * lie.w
          + vec2(-dir.y, dir.x) * position.y * mix(span.x, span.y, position.x);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 0.42, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float clock;
      varying vec2 at, world;
      varying vec4 light;
      float spot(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float drift(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(spot(i), spot(i + vec2(1.0, 0.0)), f.x),
          mix(spot(i + vec2(0.0, 1.0)), spot(i + 1.0), f.x), f.y);
      }
      void main() {
        float edge = 1.0 - smoothstep(0.2, 1.0, abs(at.y));
        float along = smoothstep(0.0, 0.36, at.x) * (1.0 - smoothstep(0.45, 1.0, at.x));
        float dust = 0.72 + 0.56 * drift(world * 2.2 + vec2(clock * 0.1, clock * 0.17));
        gl_FragColor = vec4(light.rgb, light.a * edge * along * dust);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Catcher beam';
  // Over the board and its lamps, under PLÖNKS in flight.
  mesh.renderOrder = 45;
  mesh.frustumCulled = false;
  mesh.visible = false;
  let next = 0;
  let last = 0;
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
  ): void => {
    const slot = next++ % CAPACITY;
    lie.setXYZW(slot, x, y, turn, length);
    span.setXYZW(slot, mouth, end, clock.value, life);
    ink.setXYZW(slot, colour.r, colour.g, colour.b, strength);
    lie.needsUpdate = span.needsUpdate = ink.needsUpdate = true;
    last = Math.max(last, clock.value + life);
  };
  return {
    root: mesh,
    /** A PLÖNK landed. One that rises into the top row is lit from the opposite corner. */
    land(at: THREE.Vector3, light: number, rising: boolean, weight: number): void {
      if (!prefs.flashes) return;
      const turn = LEAN + (rising ? Math.PI : 0);
      const length = area.height * 0.94;
      const x = at.x - Math.cos(turn) * length * 0.86;
      const y = at.y - Math.sin(turn) * length * 0.86;
      colour.setHex(light).lerp(WARM, 0.55).multiplyScalar(1.2);
      const wide = area.binWidth * 0.62;
      send(x, y, turn, length, wide * 0.24, wide, 0.42 + 0.3 * weight, 1.1 + 0.7 * weight);
      send(x, y, turn, length, wide * 0.06, wide * 0.42, 0.4 + 0.3 * weight, 0.9 + 0.6 * weight);
      mesh.visible = true;
    },
    update(dt: number): void {
      if (!mesh.visible) return;
      clock.value += dt;
      mesh.visible = clock.value < last;
    },
  };
}
