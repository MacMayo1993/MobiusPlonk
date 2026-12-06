import * as THREE from 'three';

/**
 * Marks printed on the glass round pegs whose rule reaches past the peg: a Vane Magnet's arrow
 * and the chevrons streaming the way it pushes, the spiral a Black Hole or a Rift draws in
 * with, and the hatched ring round a hazard. One instanced quad per peg drawn by a small shader,
 * just above the glass and under the discs. A Black Hole and a Rift also get an accretion ring,
 * a tilted torus that turns round the post.
 *
 * Normal blending: the room is lit, so a mark is colour laid on the glass, never added light.
 */
export type MarkKind = 'push' | 'pull' | 'rift' | 'hazard' | 'conePull';

export interface PegMark {
  readonly kind: MarkKind;
  readonly colour: number;
  /** How far the mark reaches from the peg's centre, in world units. */
  readonly radius: number;
  /** For a push: the way it points, as an angle in the board's plane (0 = +x, anticlockwise). */
  readonly angle?: number;
}

export interface PegMarks {
  readonly root: THREE.Object3D;
  /** Mark a peg, or clear it (null). */
  set(id: number, mark: PegMark | null): void;
  /** `still` (reduced motion) stops the chevrons and spirals moving. */
  update(dt: number, still: boolean): void;
}

const KIND_INDEX: Record<MarkKind, number> = {
  push: 1,
  pull: 2,
  rift: 3,
  hazard: 4,
  conePull: 5,
};
/** A Black Hole's accretion ring, as a share of a Rift's: the part is drawn smaller. */
const HOLE_RING_SCALE = 0.85;

const VERTEX = /* glsl */ `
  attribute vec3 markColour;
  attribute vec4 markInfo;
  varying vec2 vUv;
  varying vec3 vColour;
  varying vec4 vInfo;
  void main() {
    vUv = uv * 2.0 - 1.0;
    vColour = markColour;
    vInfo = markInfo;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

// vInfo: x kind (1 push, 2 pull, 3 rift, 4 hazard), yz the push direction, w a per-peg phase.
const FRAGMENT = /* glsl */ `
  uniform float time;
  varying vec2 vUv;
  varying vec3 vColour;
  varying vec4 vInfo;
  void main() {
    float kind = vInfo.x;
    float d = length(vUv);
    if (kind < 0.5 || d > 1.0) discard;
    float t = time + vInfo.w;
    vec3 colour = vColour;
    float alpha = 0.0;
    float rim = (1.0 - smoothstep(0.0, 0.025, abs(d - 0.975))) * 0.35;
    if (kind < 1.5) {
      // Vane Magnet pull cone: a fan ahead of the arrow with chevrons drawn in, and the arrow.
      vec2 dir = vInfo.yz;
      float s = dot(vUv, dir);
      float side = dot(vUv, vec2(-dir.y, dir.x));
      float nd = d > 1e-4 ? s / d : 1.0;
      float inCone = smoothstep(0.48, 0.56, nd);
      float coneEdge = (1.0 - smoothstep(0.0, 0.045, abs(nd - 0.52))) * smoothstep(0.22, 0.34, d) * (1.0 - smoothstep(0.88, 1.0, d));
      float coneArc = (1.0 - smoothstep(0.0, 0.032, abs(d - 0.96))) * inCone * 0.45;
      // Chevrons point at the peg and stream in toward it: the cone pulls. The arrow is the kick.
      float v = fract((abs(side) * 0.45 - s) * 3.0 - t * 1.35);
      float chevron = smoothstep(0.0, 0.07, v) * (1.0 - smoothstep(0.24, 0.34, v));
      float field = (1.0 - smoothstep(0.62, 1.0, d)) * smoothstep(0.22, 0.32, d) * inCone;
      float wash = field * 0.14;
      float shaft = (1.0 - smoothstep(0.045, 0.072, abs(side))) *
        smoothstep(0.22, 0.25, s) * (1.0 - smoothstep(0.56, 0.59, s));
      float head = (1.0 - smoothstep(0.0, 0.028, abs(side) - (0.78 - s) * 0.8)) *
        smoothstep(0.54, 0.57, s) * (1.0 - smoothstep(0.76, 0.79, s));
      alpha = max(max(max(chevron * field * 0.62, wash), max(shaft, head) * 0.92), max(coneEdge * 0.5, coneArc));
    } else if (kind > 4.5) {
      // Seam Magnet pull cone: directional fan pulling inward toward the peg.
      vec2 dir = vInfo.yz;
      float s = dot(vUv, dir);
      float nd = d > 1e-4 ? s / d : 1.0;
      float inCone = smoothstep(0.54, 0.62, nd);
      float coneEdge = (1.0 - smoothstep(0.0, 0.045, abs(nd - 0.58))) * smoothstep(0.2, 0.32, d) * (1.0 - smoothstep(0.88, 1.0, d));
      float coneArc = (1.0 - smoothstep(0.0, 0.03, abs(d - 0.96))) * inCone * 0.48;
      // Curved magnetic flux arcs sweeping INWARD toward d = 0.
      float wave = fract(d * 3.6 + t * 1.25);
      float arc = smoothstep(0.0, 0.09, wave) * (1.0 - smoothstep(0.22, 0.34, wave));
      float field = (1.0 - smoothstep(0.6, 1.0, d)) * smoothstep(0.18, 0.28, d) * inCone;
      alpha = max(max(arc * field * 0.62, field * 0.14), max(coneEdge * 0.52, coneArc));
    } else if (kind < 3.5) {
      // Pull: spiral arms winding in toward a dark core. A Rift's turn the other way, ragged.
      float rift = step(2.5, kind);
      float a = atan(vUv.y, vUv.x);
      float turn = mix(1.0, -1.0, rift);
      float phase = a * 3.0 * turn + log(max(d, 0.02)) * 6.0 + t * 2.4;
      float ragged = rift * 0.35 * sin(a * 11.0 + t * 3.0);
      float arm = smoothstep(0.35, 0.9, 0.5 + 0.5 * cos(phase + ragged));
      float field = (1.0 - smoothstep(0.55, 1.0, d)) * smoothstep(0.2, 0.4, d);
      float core = 1.0 - smoothstep(0.24, 0.32, d);
      // A Rift is a hazard, so it wears the hazards' hatched ring too, just outside its core
      // (hatched as finely as theirs on the glass: its mark is about 3.4 times wider).
      float band = smoothstep(0.31, 0.33, d) * (1.0 - smoothstep(0.41, 0.43, d));
      float hatch = step(0.5, fract((vUv.x + vUv.y) * 10.8));
      float danger = rift * band * mix(0.35, 0.9, hatch);
      // A Black Hole's arms are fainter than a Rift's: it is a part, not a warning.
      alpha = max(max(max(arm * field * mix(0.3, 0.5, rift), rim), core * 0.92), danger);
      colour = mix(colour, vec3(0.02, 0.02, 0.03), core);
    } else {
      // Hazard: a hatched danger ring round the peg.
      float band = smoothstep(0.66, 0.7, d) * (1.0 - smoothstep(0.92, 0.96, d));
      float hatch = step(0.5, fract((vUv.x + vUv.y) * 3.2));
      alpha = band * mix(0.35, 0.9, hatch);
    }
    gl_FragColor = vec4(colour, clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * `positions` are the pegs' centres in world units; `capRadius` sizes the accretion rings and
 * `ringZ` is the height they turn at (about the top of a post).
 */
export function createPegMarks(
  positions: readonly THREE.Vector3[],
  capRadius: number,
  ringZ: number,
): PegMarks {
  const count = positions.length;
  const colours = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const infos = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const time = { value: 0 };
  const geometry = new THREE.PlaneGeometry(2, 2);
  geometry.setAttribute('markColour', colours);
  geometry.setAttribute('markInfo', infos);
  const quads = new THREE.InstancedMesh(
    geometry,
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { time },
      transparent: true,
      depthWrite: false,
    }),
    count,
  );
  quads.renderOrder = 12;
  quads.frustumCulled = false;

  const tube = capRadius * 0.13;
  const rings = new THREE.InstancedMesh(
    new THREE.TorusGeometry(capRadius * 1.2, tube, 10, 48),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.25,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    }),
    count,
  );
  rings.castShadow = true;
  const root = new THREE.Group();
  root.add(quads, rings);

  const matrix = new THREE.Matrix4();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const colour = new THREE.Color();
  const tilt = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const ringScale = new THREE.Vector3(1, 1, 1);
  const zAxis = new THREE.Vector3(0, 0, 1);
  const ringAt = new THREE.Vector3();
  const marks: (PegMark | null)[] = positions.map(() => null);
  for (let i = 0; i < count; i++) {
    quads.setMatrixAt(i, zero);
    rings.setMatrixAt(i, zero);
    rings.setColorAt(i, colour.setHex(0xffffff));
  }
  let clock = 0;

  const placeRing = (i: number): void => {
    const mark = marks[i];
    if (!mark || (mark.kind !== 'pull' && mark.kind !== 'rift')) {
      rings.setMatrixAt(i, zero);
      return;
    }
    // A tilted ring turning about the post; each peg starts at its own angle.
    const turn = (mark.kind === 'rift' ? -1 : 1) * clock * 1.6 + i * 1.3;
    tilt.setFromEuler(euler.set(1.05, 0, 0));
    spin.setFromAxisAngle(zAxis, turn);
    spin.multiply(tilt);
    const at = positions[i]!;
    const size = mark.kind === 'rift' ? 1 : HOLE_RING_SCALE;
    matrix.compose(ringAt.set(at.x, at.y, ringZ), spin, ringScale.setScalar(size));
    rings.setMatrixAt(i, matrix);
  };

  return {
    root,
    set(id, mark) {
      if (id < 0 || id >= count) return;
      marks[id] = mark;
      const at = positions[id]!;
      if (!mark) {
        quads.setMatrixAt(id, zero);
        infos.setXYZW(id, 0, 0, 0, 0);
      } else {
        matrix.makeScale(mark.radius, mark.radius, 1).setPosition(at.x, at.y, 0.003);
        quads.setMatrixAt(id, matrix);
        colour.setHex(mark.colour);
        colours.setXYZ(id, colour.r, colour.g, colour.b);
        const angle = mark.angle ?? 0;
        infos.setXYZW(id, KIND_INDEX[mark.kind], Math.cos(angle), Math.sin(angle), id * 0.37);
        if (mark.kind === 'pull' || mark.kind === 'rift') rings.setColorAt(id, colour);
      }
      placeRing(id);
      quads.instanceMatrix.needsUpdate = true;
      rings.instanceMatrix.needsUpdate = true;
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      colours.needsUpdate = true;
      infos.needsUpdate = true;
    },
    update(dt, still) {
      if (still) return;
      clock += dt;
      time.value = clock;
      let moved = false;
      for (let i = 0; i < count; i++) {
        const kind = marks[i]?.kind;
        if (kind !== 'pull' && kind !== 'rift') continue;
        placeRing(i);
        moved = true;
      }
      if (moved) rings.instanceMatrix.needsUpdate = true;
    },
  };
}
