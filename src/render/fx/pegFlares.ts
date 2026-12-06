import * as THREE from 'three';

/**
 * Peg flares: what a peg gives off when it is struck. A white-hot cap sits over the post, and a
 * halo of the peg's colour with a ripple ring running out from it lies on the glass. Two
 * instanced quads per peg sharing one set of attributes, drawn by a small shader, so a busy
 * drop costs two draw calls.
 *
 * The cap is drawn above the post (a struck post swells toward the viewer, and would hide
 * anything at the post's height). The halo and ring lie just above the glass, under the discs,
 * so a flare never hides the disc that caused it.
 *
 * The room is lit, so a flare is solid colour laid over the glass (normal blending) that turns
 * transparent as it fades, never a darker colour.
 */
export interface PegFlares {
  readonly root: THREE.Object3D;
  /** Flare a peg. `power` 1 is a plain direct hit; parts and pulses go higher or lower. */
  flare(id: number, colour: number, power: number, rim?: { x: number; y: number }): void;
  /** Move a peg's cap with its post while the post rocks from a knock. */
  follow(id: number, x: number, y: number, z: number): void;
  clear(): void;
  /** `ripples` false (reduced motion) keeps the glow but drops the running ring. */
  update(dt: number, ripples: boolean): void;
}

/** Seconds a flare lasts, at power 1 (stronger flares last a little longer). */
const LIFE = 0.5;

const VERTEX = /* glsl */ `
  attribute vec3 flareColour;
  attribute vec2 flareState;
  attribute vec2 flareRim;
  varying vec2 vRim;
  varying vec2 vUv;
  varying vec3 vColour;
  varying vec2 vState;
  void main() {
    vUv = uv * 2.0 - 1.0;
    vColour = flareColour;
    vState = flareState;
    vRim = flareRim;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

// vState.x: age, 0 (struck) to 1 (gone). vState.y: power. `cap` picks the layer. Colours go
// above 1 on purpose: the output pass's tone mapping rolls them toward white, which is what
// makes a flare read as light and not as paint (plain white would come out cream).
const FRAGMENT = /* glsl */ `
  varying vec2 vRim;
  uniform float cap;
  uniform float ripples;
  varying vec2 vUv;
  varying vec3 vColour;
  varying vec2 vState;
  void main() {
    float age = vState.x;
    if (age > 0.995) discard;
    float power = min(1.4, vState.y);
    float d = length(vUv);
    float fade = 1.0 - age;
    vec3 colour;
    float alpha;
    if (dot(vRim, vRim) > 0.1) {
      if (cap > 0.5) {
        // Light the whole steel head, with the hottest reflection on the struck edge.
        float head = 1.0 - smoothstep(0.33, 0.40, d);
        vec2 normal = normalize(vRim);
        vec2 p = vUv - normal * 0.31;
        vec2 q = vec2(dot(p, normal) / 0.14, dot(p, vec2(-normal.y, normal.x)) / 0.26);
        float glint = 1.0 - smoothstep(0.0, 1.0, length(q));
        alpha = head * (0.80 + 0.20 * glint) * (1.0 - smoothstep(0.10, 0.78, age));
        colour = mix(vec3(1.8 + 0.6 * glint), vColour, smoothstep(0.10, 0.32, age));
      } else {
        // A soft wave leaves the rim as the head cools, spreading into the glass.
        if (ripples < 0.5) discard;
        float travel = smoothstep(0.12, 0.94, age);
        float radius = mix(0.26, 0.88, travel);
        float width = mix(0.10, 0.24, travel);
        float wave = 1.0 - smoothstep(0.0, width, abs(d - radius));
        alpha = 0.95 * wave * smoothstep(0.10, 0.24, age) * (1.0 - smoothstep(0.50, 1.0, age));
        colour = vColour;
      }
    } else if (cap > 0.5) {
      // Over the post: a white-hot core in a body of the peg's colour, with a corona past the
      // rim. The core shrinks first, so the peg cools from white through its colour.
      float core = 1.0 - smoothstep(mix(0.34, 0.0, age) - 0.08, mix(0.34, 0.0, age), d);
      float body = 1.0 - smoothstep(0.5, 0.58, d);
      float corona = 1.0 - smoothstep(0.45, 1.0, d);
      alpha = max(body, corona * corona) * min(1.0, 1.5 * fade) * min(1.0, power);
      vec3 hot = vec3(1.0) * (2.0 + 2.0 * power);
      colour = mix(vColour * (1.0 + 0.5 * fade), hot, core);
    } else {
      // A ring running out from the rim, thinning as it goes, round a wash that shrinks.
      float radius = mix(0.28, 1.0, 1.0 - fade * fade);
      float width = mix(0.18, 0.05, age);
      float ring = (1.0 - smoothstep(0.0, width, abs(d - radius))) * ripples;
      float wash = 1.0 - smoothstep(0.1, 0.6 * (1.0 - 0.45 * age), d);
      alpha = max(ring, wash * 0.8) * fade * min(1.0, power);
      colour = vColour;
    }
    gl_FragColor = vec4(colour, clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * `positions` are the pegs' centres in world units, `capRadius` a post's radius, and `reach`
 * how far a ripple runs from the centre.
 */
export function createPegFlares(
  positions: readonly THREE.Vector3[],
  capRadius: number,
  reach: number,
): PegFlares {
  const count = positions.length;
  const colours = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const rims = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
  const states = new THREE.InstancedBufferAttribute(new Float32Array(count * 2).fill(1), 2);
  colours.setUsage(THREE.DynamicDrawUsage);
  states.setUsage(THREE.DynamicDrawUsage);
  const ripples = { value: 1 };
  const root = new THREE.Group();
  const matrix = new THREE.Matrix4();
  const layer = (size: number, z: number, cap: boolean, order: number): THREE.InstancedMesh => {
    const geometry = new THREE.PlaneGeometry(2 * size, 2 * size);
    geometry.setAttribute('flareColour', colours);
    geometry.setAttribute('flareState', states);
    geometry.setAttribute('flareRim', rims);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { cap: { value: cap ? 1 : 0 }, ripples },
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    positions.forEach((at, i) => mesh.setMatrixAt(i, matrix.makeTranslation(at.x, at.y, z)));
    root.add(mesh);
    return mesh;
  };
  // Halo and ripple on the glass, under the discs; the cap over a swollen post.
  layer(reach, 0.005, false, 13);
  const caps = layer(capRadius * 2.4, 0, true, 31);

  const ages = new Float32Array(count).fill(1);
  const lives = new Float32Array(count).fill(LIFE);
  const colour = new THREE.Color();
  const capZ = new Float64Array(count);
  const capX = Float64Array.from(positions, (at) => at.x);
  const capY = Float64Array.from(positions, (at) => at.y);

  return {
    root,
    flare(id, hex, power, rim) {
      if (id < 0 || id >= count) return;
      // A weak flare does not cut short a stronger one still burning.
      const live = (1 - ages[id]!) * states.getY(id);
      if (!rim && power < live) return;
      rims.setXY(id, rim?.x ?? 0, rim ? -rim.y : 0);
      rims.needsUpdate = true;
      ages[id] = 0;
      lives[id] = rim ? 0.32 : LIFE * (0.8 + 0.25 * Math.min(2, power));
      colour.setHex(hex);
      colours.setXYZ(id, colour.r, colour.g, colour.b);
      states.setXY(id, 0, power);
      colours.needsUpdate = true;
      states.needsUpdate = true;
    },
    follow(id, x, y, z) {
      if (id < 0 || id >= count || (capX[id] === x && capY[id] === y && capZ[id] === z)) return;
      capX[id] = x;
      capY[id] = y;
      capZ[id] = z;
      caps.setMatrixAt(id, matrix.makeTranslation(x, y, z));
      caps.instanceMatrix.needsUpdate = true;
    },
    clear() {
      ages.fill(1);
      for (let i = 0; i < count; i++) states.setX(i, 1);
      states.needsUpdate = true;
    },
    update(dt, showRipples) {
      ripples.value = showRipples ? 1 : 0;
      let dirty = false;
      for (let i = 0; i < count; i++) {
        if (ages[i]! >= 1) continue;
        ages[i] = Math.min(1, ages[i]! + dt / lives[i]!);
        states.setX(i, ages[i]!);
        dirty = true;
      }
      if (dirty) states.needsUpdate = true;
    },
  };
}
