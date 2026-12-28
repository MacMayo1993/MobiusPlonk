import * as THREE from 'three';
import type { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { bakeGrade, GRADE_STATES, LUT_SIZE, type SceneTint } from './grades.ts';

/** Grades the finished picture, after tone mapping, inside the pass that already draws it. */
const SAMPLE = /* glsl */ `
  uniform sampler2D gradeTable;
  uniform vec2 gradeMix;
  // Rows of the texture are the states; a state is a strip of blue tiles.
  vec3 gradeAt(vec3 c, float state) {
    const float n = ${LUT_SIZE}.0;
    c = clamp(c, 0.0, 1.0) * (n - 1.0);
    float tile = min(floor(c.b), n - 2.0);
    vec2 uv = vec2((c.r + 0.5) / (n * n), (state * n + c.g + 0.5) / (n * 3.0));
    vec3 low = texture2D(gradeTable, uv + vec2(tile / n, 0.0)).rgb;
    vec3 high = texture2D(gradeTable, uv + vec2((tile + 1.0) / n, 0.0)).rgb;
    return mix(low, high, c.b - tile);
  }
  vec3 graded(vec3 c) {
    vec3 result = gradeAt(c, 0.0);
    if (gradeMix.x > 0.0) result = mix(result, gradeAt(c, 1.0), gradeMix.x);
    if (gradeMix.y > 0.0) result = mix(result, gradeAt(c, 2.0), gradeMix.y);
    return result;
  }
`;

const EASE_SECONDS = { tense: 0.9, clear: 0.35 } as const;

export function createGradePass(pass: OutputPass) {
  const data = new Uint8Array(LUT_SIZE ** 3 * 4 * GRADE_STATES.length);
  const table = new THREE.DataTexture(data, LUT_SIZE ** 2, LUT_SIZE * GRADE_STATES.length);
  table.minFilter = table.magFilter = THREE.LinearFilter;
  table.generateMipmaps = false;
  /** Tension, triumph. */
  const mixes = new THREE.Vector2();
  const goal = new THREE.Vector2();
  Object.assign(pass.uniforms, { gradeTable: { value: table }, gradeMix: { value: mixes } });
  const source = pass.material.fragmentShader;
  const end = source.lastIndexOf('}');
  pass.material.fragmentShader =
    source.slice(0, end).replace('void main() {', SAMPLE + '\nvoid main() {') +
    '  gl_FragColor.rgb = graded(gl_FragColor.rgb);\n}';
  pass.material.needsUpdate = true;

  let baked = '';
  let resting = false;
  return {
    setScene(scene: SceneTint) {
      const key = [...scene.light, ...scene.shade].join();
      if (key === baked) return;
      baked = key;
      GRADE_STATES.forEach((state, i) => data.set(bakeGrade(state, scene), i * LUT_SIZE ** 3 * 4));
      table.needsUpdate = true;
    },
    /** 0 at ease … 1 on the last PLÖNK. */
    setTension(amount: number) {
      goal.x = amount;
    },
    setTriumph(amount: number) {
      goal.y = amount;
    },
    /** Show the painting's plain grade, whatever the live round is doing. */
    setResting(on: boolean) {
      resting = on;
      if (on) mixes.set(0, 0);
      else mixes.copy(goal);
    },
    update(dt: number) {
      if (resting) return;
      const ease = (now: number, to: number, seconds: number): number =>
        Math.abs(to - now) < 0.004 ? to : now + (to - now) * (1 - Math.exp((-3 * dt) / seconds));
      mixes.x = ease(mixes.x, goal.x, EASE_SECONDS.tense);
      mixes.y = ease(mixes.y, goal.y, EASE_SECONDS.clear);
    },
  };
}
