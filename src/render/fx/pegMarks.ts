import * as THREE from 'three';

/**
 * Marks printed on the glass round pegs whose rule reaches past the peg: a Vane Magnet's arrow
 * and the marks streaming toward each magnet, the spiral a Black Hole or a Rift draws in
 * with, and the hatched ring round a hazard. One instanced quad per peg drawn by a small shader,
 * just above the glass and under the discs. A Black Hole and a Rift also get an accretion ring,
 * a tilted torus that turns round the post.
 *
 * Normal blending: the room is lit, so a mark is colour laid on the glass, never added light.
 */
export type MarkKind = 'vane' | 'pull' | 'rift' | 'hazard' | 'seam';

export interface PegMark {
  readonly kind: MarkKind;
  readonly colour: number;
  /** How far the mark reaches from the peg's centre, in world units. */
  readonly radius: number;
  /** For a magnet: the direction its cone opens, as an angle in the board's plane (0 = +x, anticlockwise). */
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
  vane: 1,
  pull: 2,
  rift: 3,
  hazard: 4,
  seam: 5,
};
/** A Black Hole's accretion ring, as a share of a Rift's: the part is drawn smaller. */
const HOLE_RING_SCALE = 0.85;

const VERTEX = /* glsl */ `
  attribute vec3 markColour;
  attribute vec4 markInfo;
  varying vec2 vUv;
  varying float vMarkRadius;
  varying vec3 vColour;
  varying vec4 vInfo;
  void main() {
    vUv = uv * 2.0 - 1.0;
    vMarkRadius = length(instanceMatrix[0].xyz);
    vColour = markColour;
    vInfo = markInfo;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

// vInfo: x kind (1 vane, 2 pull, 3 rift, 4 hazard, 5 seam), yz the cone direction, w a per-peg phase.
const FRAGMENT = /* glsl */ `
  uniform float time;
  uniform float warningRadius;
  varying vec2 vUv;
  varying float vMarkRadius;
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
    if (kind < 1.5 || kind > 4.5) {
      // Two open strokes draw toward the post. The Vane's cap arrow shows the kick direction.
      vec2 dir = vInfo.yz;
      float forward = dot(vUv, dir);
      float side = abs(dot(vUv, vec2(-dir.y, dir.x)));
      float vane = 1.0 - step(4.5, kind);
      float along = mix(d, forward - 0.72 * side, vane);
      float width = max(fwidth(along), 0.02);
      float phase = fract(along * 2.8 + t * 1.4);
      float stroke = 1.0 - smoothstep(0.06, 0.06 + width * 2.8, abs(phase - 0.5));
      float mouth = smoothstep(0.28, 0.4, forward) * (1.0 - smoothstep(0.27, 0.43, side));
      alpha = stroke * mouth * (1.0 - smoothstep(0.82, 0.98, d)) * 0.9;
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
      float band = smoothstep(0.39, 0.42, d) * (1.0 - smoothstep(0.55, 0.58, d));
      float hatch = step(0.5, fract((vUv.x + vUv.y) * 5.3));
      alpha = band * mix(0.35, 0.9, hatch);
    }
    if (kind > 2.5 && kind < 4.5) {
      // A coal-red glow under the existing markings. Size it from the peg, even on a wide Rift.
      float r = d * vMarkRadius / warningRadius;
      float breath = 0.5 - 0.5 * cos(t * 2.1);
      float ember = 1.0 - smoothstep(0.0, 0.24, abs(r - mix(0.49, 0.64, breath)));
      float haze = (1.0 - smoothstep(0.68, 1.0, r)) * smoothstep(0.21, 0.38, r);
      float glowAlpha = haze * mix(0.58, 0.86, breath) * (1.0 - alpha);
      vec3 glow = mix(vec3(0.008, 0.002, 0.005), vec3(1.0, 0.015, 0.042), ember * (0.55 + 0.45 * breath));
      colour = (colour * alpha + glow * glowAlpha) / max(alpha + glowAlpha, 0.0001);
      alpha += glowAlpha;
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
      uniforms: { time, warningRadius: { value: capRadius * 2.8 } },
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
