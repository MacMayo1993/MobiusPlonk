import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';

/**
 * Bowler hats hung in ranks in the painted sky, one draw call. They sink slowly and turn over
 * together, near ones first, while the sky shows its other face.
 */
const RANKS = [
  { z: -5, gap: 4.6, slide: 0 },
  { z: -9, gap: 3.9, slide: 0.42 },
  { z: -14, gap: 3.3, slide: 0.77 },
] as const;

function hat(): THREE.BufferGeometry {
  // Radius, height, and whether the ribbon covers it.
  const profile: [number, number, boolean][] = [
    [0.02, 0.72, false],
    [0.3, 0.7, false],
    [0.48, 0.58, false],
    [0.56, 0.38, false],
    [0.575, 0.17, false],
    [0.585, 0.165, true],
    [0.6, 0.02, true],
    [0.6, 0.01, false],
    [0.84, 0.0, false],
    [0.93, 0.05, false],
    [0.9, 0.09, false],
    [0.82, 0.03, false],
  ];
  const lathe = new THREE.LatheGeometry(
    profile.map(([r, h]) => new THREE.Vector2(r, h)),
    16,
  );
  const position = lathe.getAttribute('position');
  const colour = new Float32Array(position.count * 3);
  const felt = new THREE.Color(0x2b2b34);
  const silk = new THREE.Color(0x7a1f30);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const r = Math.sqrt(x * x + z * z);
    // The brim curls up at the sides and dips front and back; the crown is a little long.
    if (r > 0.62)
      position.setY(i, position.getY(i) + ((x * x - z * z * 0.5) / (r * r)) * (r - 0.6) * 0.2);
    position.setZ(i, z * 1.14);
    (profile[i % profile.length]![2] ? silk : felt).toArray(colour, i * 3);
  }
  lathe.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  lathe.computeVertexNormals();
  lathe.translate(0, -0.3, 0);
  return lathe;
}

export function createBowlers(boardWidth: number, boardHeight: number, prefs: Prefs) {
  const seats: number[] = [];
  // Each rank spans a whole number of its own rows, so a hat leaves the foot as one enters the head.
  const spans: number[] = [];
  RANKS.forEach(({ z, gap, slide }) => {
    const rows = 2 * Math.round(20 / gap / 2);
    const tall = rows * gap;
    for (let row = 0; row < rows; row++)
      for (let x = -16 + ((row % 2) * 0.5 + slide) * gap; x <= 16; x += gap) {
        seats.push(x, (row + slide) * gap - tall / 2, z, seats.length * 0.618);
        spans.push(tall);
      }
  });
  const shape = hat();
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = shape.index;
  for (const name of ['position', 'normal', 'color'])
    geometry.setAttribute(name, shape.getAttribute(name));
  geometry.setAttribute('seat', new THREE.InstancedBufferAttribute(new Float32Array(seats), 4));
  geometry.setAttribute('span', new THREE.InstancedBufferAttribute(new Float32Array(spans), 1));
  geometry.instanceCount = spans.length;
  const uniforms = {
    hatClock: { value: 0 },
    hatTurn: { value: 0 },
    hatBoard: { value: new THREE.Vector2(boardWidth / 2 + 0.75, boardHeight / 2 + 0.2) },
  };
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
    side: THREE.DoubleSide,
    envMapIntensity: 1.1,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec4 seat;
        attribute float span;
        uniform float hatClock, hatTurn;
        uniform vec2 hatBoard;
        vec3 worn(vec3 v) {
          float phase = seat.w * 6.2832;
          float late = 0.5 * fract(seat.w);
          float a = 3.14159 * smoothstep(late, late + 0.5, hatTurn)
            + 0.07 * sin(hatClock * 0.7 + phase);
          float b = 0.5 + 0.35 * sin(phase * 3.0 + hatClock * 0.12);
          v.xz = mat2(cos(b), -sin(b), sin(b), cos(b)) * v.xz;
          v.yz = mat2(0.97, -0.24, 0.24, 0.97) * v.yz;
          v.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * v.xy;
          return v;
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nobjectNormal = worn(objectNormal);',
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        float fall = seat.y - hatClock * 0.09 * mix(1.0, -1.0, step(0.5, hatTurn));
        vec3 hung = vec3(seat.x, mod(fall + span * 0.5, span) - span * 0.5, seat.z);
        // Behind the glass a hat would smudge the pegs' ground, so it is gone by then. The board
        // hides more of a farther rank.
        vec2 past = abs(hung.xy) - hatBoard * (1.0 - seat.z / 40.0);
        float shown = smoothstep(-0.5, 0.1, max(past.x, past.y));
        transformed = worn(transformed * shown * mix(0.26, 0.5, (seat.z + 14.0) / 9.0)) + hung;`,
      );
  };
  material.customProgramCacheKey = () => 'falling-bowlers';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Falling bowlers';
  mesh.frustumCulled = false;
  mesh.visible = false;
  let goal = 0;
  return {
    root: mesh,
    count: geometry.instanceCount,
    turn(over: boolean): void {
      goal = over ? 1 : 0;
    },
    update(dt: number): void {
      if (!mesh.visible) return;
      if (prefs.reducedMotion) {
        uniforms.hatTurn.value = goal;
        return;
      }
      uniforms.hatClock.value += dt;
      const now = uniforms.hatTurn.value;
      uniforms.hatTurn.value =
        now + Math.sign(goal - now) * Math.min(dt / 1.1, Math.abs(goal - now));
    },
  };
}
