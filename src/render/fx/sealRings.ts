import * as THREE from 'three';
import type { StampId } from '../../core/index.ts';
import { STAMP_COLORS } from '../palette.ts';

/**
 * Animated glowing dashed seal rings lying just above the smoked glass around stamped pegs
 * (inspired by arcade bumper rings, tuned to PLÖNK's horological brass-and-glass aesthetic).
 * Drawn in a single instanced shader pass; Fractal cycles smoothly through a
 * rainbow around the dashes, while the other five stamps glow in their metal hue.
 */
export interface SealRings {
  readonly root: THREE.Object3D;
  set(stamps: ReadonlyMap<number, StampId>): void;
  strike(id: number): void;
  update(dt: number, still: boolean): void;
}

const VERTEX = /* glsl */ `
  attribute vec3 sealColour;
  attribute vec4 sealInfo;
  varying vec2 vUv;
  varying vec3 vColour;
  varying vec4 vInfo;
  void main() {
    vUv = uv * 2.0 - 1.0;
    vColour = sealColour;
    vInfo = sealInfo;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

// vInfo: x active (>0.5), y style (0 standard 12-dash, 1 echoSeal polychrome, 2 steel 8-lug, 3 gilt star), z phase
const FRAGMENT = /* glsl */ `
  uniform float time;
  varying vec2 vUv;
  varying vec3 vColour;
  varying vec4 vInfo;

  vec3 polychrome(float t) {
    return 0.58 + 0.42 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  void main() {
    if (vInfo.x < 0.5) discard;
    float d = length(vUv);
    if (d > 1.0 || d < 0.42) discard;

    float style = vInfo.y;
    float t = time * 0.55 + vInfo.z;
    float angle = atan(vUv.y, vUv.x);

    // Outer rotating dashed seal ring (12 dashes standard, 8 heavier lugs for Minimalist).
    float segments = mix(12.0, 8.0, step(1.5, style) * step(style, 2.5));
    float spin = angle - t * mix(1.0, 1.35, step(0.5, style) * step(style, 1.5));
    float cell = fract(spin * segments / 6.2831853);
    float duty = mix(0.58, 0.66, step(1.5, style) * step(style, 2.5));
    float dash = smoothstep(0.04, 0.12, cell) * (1.0 - smoothstep(duty, duty + 0.08, cell));

    // Crisp radial band for the dashed ring + delicate inner horological hairline.
    float ringBand = smoothstep(0.64, 0.69, d) * (1.0 - smoothstep(0.82, 0.87, d));
    float innerHair = (1.0 - smoothstep(0.0, 0.032, abs(d - 0.58))) * 0.48;
    float aura = (1.0 - smoothstep(0.52, 0.98, d)) * smoothstep(0.42, 0.64, d) * 0.36;

    // Fractal gets a subtle outer ghost ring; Abstract gets fine 8-point radial ticks.
    float echoOuter = step(0.5, style) * step(style, 1.5) *
      (1.0 - smoothstep(0.0, 0.028, abs(d - 0.93))) * 0.55;
    float giltTicks = step(2.5, style) * step(style, 3.5) *
      smoothstep(0.82, 0.85, d) * (1.0 - smoothstep(0.92, 0.96, d)) *
      smoothstep(0.75, 0.94, cos((angle + t * 0.4) * 8.0)) * 0.8;

    vec3 col = vColour;
    if (style > 0.5 && style < 1.5) {
      col = mix(polychrome(angle / 6.2831853 - t * 0.45), vec3(1.0), 0.15);
    }

    float solid = max(ringBand * dash * 0.96, max(innerHair, max(echoOuter, giltTicks)));
    if (style < 0.5) {
      // Planished foil facets catch a moving silver highlight.
      col = mix(col, vec3(1.0), 0.65 * pow(max(0.0, cos(angle * 5.0 - t)), 3.0));
    } else if (style > 3.5 && style < 4.5) {
      // A continuous enamel band with two wet specular streaks.
      solid = max(innerHair, ringBand * 0.94);
      col = mix(col, vec3(1.0,0.68,0.54), pow(abs(cos(angle-t)), 14.0));
    } else if (style > 4.5) {
      // Four gold leaves, pointed at each end.
      float blade = max(0.0, 1.0 - abs(d - 0.72) / 0.16 - abs(sin(2.0*(angle-t*0.18))));
      solid = max(innerHair, smoothstep(0.0,0.22,blade));
    }
    // The seal impression expands and fades once when it pays.
    float age = clamp((time-vInfo.w)/0.42, 0.0, 1.0);
    float strike = (1.0-age)*(1.0-smoothstep(0.018,0.09,abs(d-mix(0.62,0.96,age))));
    solid = max(solid,strike);
    col = mix(col,vec3(1.0),0.38*strike);
    float alpha = max(solid, aura);
    // Boost dash brightness slightly so it reads crisply against smoked dark glass.
    vec3 litCol = mix(col, col * 1.45 + vec3(0.14), clamp(solid, 0.0, 1.0));
    gl_FragColor = vec4(litCol, clamp(alpha, 0.0, 1.0));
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

export function createSealRings(positions: readonly THREE.Vector3[], capRadius: number): SealRings {
  const count = positions.length;
  const colours = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const infos = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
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

  // Delicate machined metallic foot collar under the dashed glow so the seal still feels physical.
  const foot = new THREE.InstancedMesh(
    new THREE.TorusGeometry(capRadius * 1.22, capRadius * 0.09, 10, 36),
    new THREE.MeshStandardMaterial({ metalness: 0.92, roughness: 0.28 }),
    count,
  );
  foot.count = 0;
  foot.frustumCulled = false;

  const root = new THREE.Group();
  root.add(quads, foot);

  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  const radius = capRadius * 2.18;
  for (let i = 0; i < count; i++) quads.setMatrixAt(i, zero);
  quads.instanceMatrix.needsUpdate = true;

  let hasAny = false;

  return {
    root,
    set(stamps) {
      hasAny = stamps.size > 0;
      let footCount = 0;
      for (let i = 0; i < count; i++) {
        const stamp = stamps.get(i);
        const at = positions[i]!;
        if (!stamp) {
          quads.setMatrixAt(i, zero);
          infos.setXYZW(i, 0, 0, 0, -1);
          continue;
        }
        matrix.makeScale(radius, radius, 1).setPosition(at.x, at.y, 0.0055);
        quads.setMatrixAt(i, matrix);
        colour.setHex(STAMP_COLORS[stamp]);
        colours.setXYZ(i, colour.r, colour.g, colour.b);
        infos.setXYZW(i, 1, STAMP_STYLE[stamp], i * 0.41, -1);

        matrix.makeTranslation(at.x, at.y, 0.014);
        foot.setMatrixAt(footCount, matrix);
        foot.setColorAt(footCount, colour);
        footCount++;
      }
      foot.count = footCount;
      quads.instanceMatrix.needsUpdate = true;
      colours.needsUpdate = true;
      infos.needsUpdate = true;
      foot.instanceMatrix.needsUpdate = true;
      if (foot.instanceColor) foot.instanceColor.needsUpdate = true;
    },
    strike(id) {
      if (infos.getX(id)) {
        infos.setW(id, time.value);
        infos.needsUpdate = true;
      }
    },
    update(dt, still) {
      if (!hasAny || still) return;
      time.value += dt;
    },
  };
}
