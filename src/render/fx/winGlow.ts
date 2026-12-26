import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';

/**
 * Gold frames on the catchers that would win the round from here. One instanced draw over the
 * dimmed board. On a miss the gold drains to pewter and fades.
 */
export interface WinGlow {
  readonly mesh: THREE.InstancedMesh;
  show(centres: readonly THREE.Vector3[]): void;
  /** `won` flares before it goes. */
  release(won: boolean, missed?: boolean): void;
  clear(): void;
  update(dt: number): void;
}

const OUT_SECONDS = 0.7;

export function createWinGlow(
  width: number,
  height: number,
  capacity: number,
  prefs: Prefs,
): WinGlow {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const uniforms = {
    clock: { value: 0 },
    amount: { value: 0 },
    flare: { value: 0 },
    fold: { value: 0 },
    ink: { value: new THREE.Color(0xffc94a) },
    size: { value: new THREE.Vector2(width, height) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 at;
      uniform float fold;
      void main() {
        at = position.xy;
        // The long sides fold together, then the last sliver pinches out.
        vec3 v=position;
        v.y*=1.-.94*smoothstep(0.,.64,fold);
        v.x*=1.-smoothstep(.48,1.,fold);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(v, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float clock, amount, flare;
      uniform vec3 ink;
      uniform vec2 size;
      varying vec2 at;
      uniform float fold;
      void main() {
        vec2 edge = (0.5 - abs(at)) * size;
        float d = min(edge.x, edge.y);
        float line = 1.0 - smoothstep(0.018, 0.034, d);
        float halo = exp(-d * 11.0) * 0.5;
        float beat = 0.8 + 0.2 * sin(clock * 6.0);
        float fill = 0.16 + 0.5 * flare;
        float alpha = max(line, max(halo * beat, fill * beat)) * amount;
        gl_FragColor = vec4(ink * (1.0 + 0.9 * flare + 0.4 * line), min(0.96, alpha));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = 'Winning catchers';
  mesh.frustumCulled = false;
  // Over the finale's dim (spotlight order 900), so the way to win is the brightest thing left.
  mesh.renderOrder = 910;
  mesh.visible = false;
  mesh.count = 0;
  const matrix = new THREE.Matrix4();
  const gold = new THREE.Color(0xffc94a);
  const pewter = new THREE.Color(0x7f8894);
  let goal = 0,
    lostAt = -1;
  return {
    mesh,
    show(centres) {
      mesh.count = Math.min(capacity, centres.length);
      for (let i = 0; i < mesh.count; i++) {
        const c = centres[i]!;
        matrix.makeScale(width, height, 1).setPosition(c.x, c.y, 0.2);
        mesh.setMatrixAt(i, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      uniforms.ink.value.copy(gold);
      uniforms.flare.value = 0;
      lostAt = -1;
      uniforms.fold.value = 0;
      goal = 1;
      mesh.visible = mesh.count > 0;
    },
    release(won, missed = false) {
      if (goal === 0) return;
      goal = 0;
      if (won) uniforms.flare.value = prefs.flashes && !prefs.reducedMotion ? 1 : 0.2;
      else if (missed && !prefs.reducedMotion) lostAt = 0;
      else uniforms.ink.value.copy(pewter);
    },
    clear() {
      goal = 0;
      uniforms.amount.value = uniforms.flare.value = 0;
      mesh.visible = false;
    },
    update(dt) {
      if (!mesh.visible) return;
      if (lostAt >= 0) {
        lostAt += dt;
        uniforms.fold.value = prefs.reducedMotion ? 0 : Math.min(1, lostAt / 0.56);
        uniforms.ink.value.copy(gold).lerp(pewter, Math.min(1, lostAt / 0.38));
      }
      if (!prefs.reducedMotion) uniforms.clock.value += dt;
      uniforms.flare.value = Math.max(0, uniforms.flare.value - dt * 1.6);
      const seconds = goal ? 0.22 : OUT_SECONDS;
      uniforms.amount.value = THREE.MathUtils.clamp(
        uniforms.amount.value + (goal ? dt : -dt) / seconds,
        0,
        1,
      );
      if (!goal && uniforms.amount.value === 0) mesh.visible = false;
    },
  };
}
