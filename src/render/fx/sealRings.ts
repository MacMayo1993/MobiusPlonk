import * as THREE from 'three';
import type { StampId } from '../../core/index.ts';
import { STAMP_COLORS } from '../palette.ts';

/** Motif artwork around the peg hardware, drawn in a single instanced shader pass. */
export interface SealRings {
  readonly root: THREE.Object3D;
  set(stamps: ReadonlyMap<number, StampId>): void;
  strike(id: number): void;
  update(dt: number, still: boolean): void;
}

const VERTEX = /* glsl */ `
  attribute vec3 sealColour;
  attribute vec3 sealInfo;
  varying vec2 vUv;
  varying vec3 vColour;
  varying vec3 vInfo;
  void main() {
    vUv = uv * 2.0 - 1.0;
    vColour = sealColour;
    vInfo = sealInfo;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

// vInfo: active flag, motif index, last payout time.
const FRAGMENT = /* glsl */ `
  uniform float time;
  varying vec2 vUv;
  varying vec3 vColour;
  varying vec3 vInfo;

  float ink(float distanceToLine) {
    return 1.0 - smoothstep(0.014, 0.040, abs(distanceToLine));
  }

  float segment(vec2 p, vec2 a, vec2 b) {
    vec2 edge = b - a;
    vec2 offset = p - a;
    return ink(length(offset - edge * clamp(dot(offset, edge) / dot(edge, edge), 0.0, 1.0)));
  }

  float triangle(vec2 p, float r) {
    vec2 a = vec2(0.0, r);
    vec2 b = vec2(-0.866, -0.5) * r;
    vec2 c = vec2(0.866, -0.5) * r;
    return max(segment(p, a, b), max(segment(p, b, c), segment(p, c, a)));
  }

  void main() {
    if (vInfo.x < 0.5) discard;
    float age = clamp((time - vInfo.z) / 0.44, 0.0, 1.0);
    vec2 p = vUv / (1.0 + 0.16 * sin(age * 3.14159));
    float d = length(p);
    float style = vInfo.y;
    vec3 col = vColour;
    float shape;

    if (style < 0.5) {
      // Euclid's intersecting compass circles and construction triangle.
      shape = max(ink(length(p - vec2(0.25, 0.0)) - 0.62),
                  ink(length(p + vec2(0.25, 0.0)) - 0.62));
      shape = max(shape, triangle(p, 0.91) * 0.85);
    } else if (style < 1.5) {
      // Three smaller triangles trace the first Sierpinski subdivision.
      shape = max(triangle(p - vec2(0.0, 0.48), 0.48),
                  max(triangle(p - vec2(-0.416, -0.24), 0.48),
                      triangle(p - vec2(0.416, -0.24), 0.48)));
    } else if (style < 2.5) {
      // Minimalist: an unbroken pale circle with open space around it.
      shape = ink(d - 0.71) * 0.85;
    } else if (style < 3.5) {
      // Separate primary-color forms around the central peg.
      vec2 square = abs(p + vec2(0.59, 0.22));
      float blue = 1.0 - smoothstep(0.16, 0.19, max(square.x, square.y));
      float gold = 1.0 - smoothstep(0.17, 0.2, length(p - vec2(-0.25, 0.59)));
      float red = triangle(p - vec2(0.57, -0.21), 0.32);
      shape = max(blue, max(gold, red));
      col = mix(col, vec3(0.12, 0.40, 1.0), blue);
      col = mix(col, vec3(1.0, 0.70, 0.08), gold);
      col = mix(col, vec3(1.0, 0.10, 0.13), red);
    } else if (style < 4.5) {
      // A floating red apple and an offset bank of pale clouds.
      vec2 apple = p - vec2(0.0, 0.59);
      float fruit = 1.0 - smoothstep(0.19, 0.23,
        min(length(apple + vec2(0.075, 0.0)), length(apple - vec2(0.075, 0.0))));
      fruit = max(fruit, segment(p, vec2(0.0, 0.74), vec2(0.09, 0.87)));
      float cloud = max(ink(length(p - vec2(-0.32, -0.51)) - 0.27),
        max(ink(length(p - vec2(0.03, -0.58)) - 0.30),
            ink(length(p - vec2(0.36, -0.47)) - 0.23)));
      shape = max(fruit, cloud);
      col = mix(col, vec3(1.0, 0.12, 0.18), fruit);
    } else {
      // Gilded arch over a floor receding to a single vanishing point.
      float arch = ink(length(vec2(p.x, max(p.y, 0.0))) - 0.72) * step(-0.54, p.y);
      float floorLines = max(segment(p, vec2(-0.72, -0.63), vec2(0.0, 0.0)),
                             segment(p, vec2(0.72, -0.63), vec2(0.0, 0.0)));
      floorLines = max(floorLines, segment(p, vec2(-0.48, -0.46), vec2(0.48, -0.46)));
      shape = max(arch, floorLines);
    }

    float flash = pow(1.0 - age, 2.0);
    float halo = flash * ink(d - mix(0.57, 0.96, age)) * 0.55;
    float alpha = max(shape * (0.48 + 0.52 * flash), halo);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * (1.0 + 1.4 * flash) + vec3(0.25 * flash), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const STAMP_STYLE: Record<StampId, number> = {
  nonEuclidean: 0, // Card only.
  euclidean: 0,
  surreal: 4,
  renaissance: 5,
  fractal: 1,
  minimalist: 2,
  abstract: 3,
};

export function createSealRings(
  positions: readonly THREE.Vector3[],
  capRadius: number,
  compact = false,
): SealRings {
  const count = positions.length;
  const colours = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const infos = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const time = { value: 0 };

  const geometry = new THREE.PlaneGeometry(2, 2);
  geometry.setAttribute('sealColour', colours);
  geometry.setAttribute('sealInfo', infos);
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
  quads.renderOrder = 13;
  quads.frustumCulled = false;

  // A metallic foot collar keeps the motif seated on the peg hardware.
  const foot = new THREE.InstancedMesh(
    new THREE.TorusGeometry(
      capRadius * 1.22,
      capRadius * 0.09,
      compact ? 6 : 10,
      compact ? 24 : 36,
    ),
    new THREE.MeshStandardMaterial({ metalness: 0.82, roughness: 0.44 }),
    count,
  );
  foot.count = 0;
  foot.frustumCulled = false;

  const root = new THREE.Group();
  root.add(quads, foot);

  const slotByPeg = new Int32Array(count).fill(-1);
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  const radius = capRadius * 2.18;
  quads.count = 0;

  let hasAny = false;

  return {
    root,
    set(stamps) {
      slotByPeg.fill(-1);
      let footCount = 0;
      for (let i = 0; i < count; i++) {
        const stamp = stamps.get(i);
        const at = positions[i]!;
        if (!stamp || stamp === 'nonEuclidean') continue;
        slotByPeg[i] = footCount;
        matrix.makeScale(radius, radius, 1).setPosition(at.x, at.y, 0.0055);
        quads.setMatrixAt(footCount, matrix);
        colour.setHex(STAMP_COLORS[stamp]);
        colours.setXYZ(footCount, colour.r, colour.g, colour.b);
        infos.setXYZ(footCount, 1, STAMP_STYLE[stamp], -1);

        matrix.makeTranslation(at.x, at.y, 0.014);
        foot.setMatrixAt(footCount, matrix);
        foot.setColorAt(footCount, colour);
        footCount++;
      }
      quads.count = foot.count = footCount;
      hasAny = footCount > 0;
      quads.instanceMatrix.needsUpdate = true;
      colours.needsUpdate = true;
      infos.needsUpdate = true;
      foot.instanceMatrix.needsUpdate = true;
      if (foot.instanceColor) foot.instanceColor.needsUpdate = true;
    },
    strike(id) {
      const slot = slotByPeg[id] ?? -1;
      if (slot >= 0) {
        infos.setZ(slot, time.value);
        infos.needsUpdate = true;
      }
    },
    update(dt, still) {
      if (!hasAny || still) return;
      time.value += dt;
    },
  };
}
