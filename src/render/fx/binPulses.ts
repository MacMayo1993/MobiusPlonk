import * as THREE from 'three';

/**
 * V2 — Balanced Prism Plume (A + C hybrid):
 * Fires a ~16° outward-flaring volumetric light shaft + 5 shimmering caustic prism rays +
 * cut-glass edge caustics + buoyant micro-embers upward from bottom slots or downward from top
 * slots whenever a chip lands.
 */
export interface BinPulses {
  readonly root: THREE.Group;
  /** Fire a directional pulse from a slot lip (`dir = +1` upward, `-1` downward in world Y). */
  fire(x: number, lipY: number, dir: 1 | -1, colourHex: number): void;
  update(dt: number, reducedMotion: boolean): void;
}

const MAX_PULSES = 18;
const EMBERS_PER_PULSE = 13;
const TOTAL_EMBERS = MAX_PULSES * EMBERS_PER_PULSE;
const PULSE_DURATION = 0.92;

const PLUME_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// vUv.x in [0, 1] across the full outer-halo width (plane width = slotWidth * 2.6).
// vUv.y = 0 at the slot lip, 1 at the far tip of the plume.
const PLUME_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uProgress;
  uniform float uReduced;
  varying vec2 vUv;

  void main() {
    float p = clamp(uProgress, 0.0, 1.0);
    float easeOut = 1.0 - pow(1.0 - p, 3.0);
    float fade = pow(1.0 - p, 1.45);
    if (fade <= 0.001 || easeOut <= 0.001) discard;

    // Leading edge grows smoothly from lip (0) to full reach (1).
    float reach = mix(0.18, 1.0, easeOut);
    float yNorm = vUv.y / max(reach, 0.001);
    if (yNorm > 1.05) discard;
    float tipMask = 1.0 - smoothstep(0.72, 1.02, yNorm);

    // Horizontal coordinate in slot-half-width units (plane width = 2.6 * slotWidth => half = 1.3).
    float x = (vUv.x - 0.5) * 2.6;
    float ax = abs(x);

    // V2 Balanced Prism Plume cone: base half = 0.48 slotWidth, flares to 1.42x at tip (~16 deg).
    float baseHalf = 0.48;
    float coneHalf = baseHalf * (1.0 + 0.42 * yNorm * easeOut);
    float haloHalf = baseHalf * (1.14 + 0.92 * yNorm * easeOut);

    // 1. Soft feathered outer atmospheric diffusion cone
    float haloX = 1.0 - smoothstep(0.0, haloHalf, ax);
    haloX = haloX * haloX;
    float haloY = pow(max(0.0, 1.0 - yNorm), 1.35) * tipMask;
    float halo = haloX * haloY * 0.28;

    // 2. Main volumetric prism pillar (Concept A)
    float pillarX = 1.0 - smoothstep(coneHalf * 0.72, coneHalf * 1.08, ax);
    float pillarY = mix(0.95, 0.0, pow(clamp(yNorm, 0.0, 1.0), 0.82)) * tipMask;
    float pillar = pillarX * pillarY * 0.46;

    // 3. Five softly fanned fluted refractive caustic rays (Concept C)
    float uCone = x / max(coneHalf, 0.001);
    float rays = 0.0;
    if (abs(uCone) < 1.02) {
      for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float center = (fi / 4.0) * 1.64 - 0.82;
        float dist = abs(uCone - center);
        float rayW = mod(fi, 2.0) < 0.5 ? 0.135 : 0.095;
        float shimmer = uReduced > 0.5 ? 0.88 : (0.76 + 0.24 * sin(fi * 1.9 + p * 6.0));
        float rMask = exp(-pow(dist / rayW, 2.0));
        float rLen = 1.0 - smoothstep(0.15, shimmer, yNorm);
        rays += rMask * rLen;
      }
      rays *= 0.34 * tipMask;
    }

    // 4. Cut-glass edge caustics along the cone walls
    float edgeDist = abs(ax - coneHalf * 0.96);
    float edge = exp(-pow(edgeDist / 0.055, 2.0)) * pow(max(0.0, 1.0 - yNorm), 1.6) * tipMask * 0.56;

    // 5. Hot glass-lip flash right at the slot mouth
    float lip = exp(-pow(x / 0.56, 2.0) - pow(vUv.y / 0.12, 2.0)) * 0.85;

    float intensity = (halo + pillar + rays + edge + lip) * fade;
    if (intensity <= 0.002) discard;

    // White-hot core near the lip and along the sharpest ray peaks, pure payout colour in the mist.
    vec3 hotColor = mix(uColor, vec3(1.0, 0.96, 0.92), 0.72);
    float hotMix = clamp(lip * 0.85 + rays * 0.45 + edge * 0.4, 0.0, 1.0);
    vec3 col = mix(uColor, hotColor, hotMix);

    gl_FragColor = vec4(col * intensity, intensity);
  }
`;

const EMBER_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (280.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const EMBER_FRAG = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    if (vAlpha <= 0.005) discard;
    vec2 d = gl_PointCoord - vec2(0.5);
    float r2 = dot(d, d);
    if (r2 > 0.25) discard;
    float core = exp(-r2 * 22.0);
    float halo = exp(-r2 * 6.5) * 0.55;
    vec3 col = mix(vColor, vec3(1.0, 0.97, 0.92), core * 0.8);
    float a = (core + halo) * vAlpha;
    gl_FragColor = vec4(col * a, a);
  }
`;

interface EmberSeed {
  readonly u: number;
  readonly speed: number;
  readonly size: number;
  readonly wobble: number;
  readonly delay: number;
}

interface PulseSlot {
  active: boolean;
  age: number;
  x: number;
  lipY: number;
  dir: 1 | -1;
  readonly color: THREE.Color;
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly embers: EmberSeed[];
}

export function createBinPulses(slotWidth: number, reachHeight: number): BinPulses {
  const root = new THREE.Group();
  root.name = 'binPulses';

  // Unit plane shifted so its bottom edge (v = 0) sits at local y = 0 and extends to y = +1.
  // Scaling y by `dir * reachHeight` points it cleanly upward (+1) or downward (-1) from the lip.
  const plumeGeometry = new THREE.PlaneGeometry(slotWidth * 2.6, 1);
  plumeGeometry.translate(0, 0.5, 0);

  // Deterministic pseudo-random ember seeds per pooled slot (pure visual variety).
  let seed = 0x51a7c3;
  const rand = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  const slots: PulseSlot[] = Array.from({ length: MAX_PULSES }, () => {
    const material = new THREE.ShaderMaterial({
      vertexShader: PLUME_VERT,
      fragmentShader: PLUME_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color(0xffffff) },
        uProgress: { value: 1 },
        uReduced: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(plumeGeometry, material);
    mesh.visible = false;
    mesh.renderOrder = 15;
    root.add(mesh);

    const embers: EmberSeed[] = Array.from({ length: EMBERS_PER_PULSE }, (_, i) => ({
      u: (i + 0.5) / EMBERS_PER_PULSE + (rand() - 0.5) * 0.08,
      speed: 0.62 + rand() * 0.62,
      size: 0.095 + rand() * 0.085,
      wobble: (rand() - 0.5) * 10,
      delay: rand() * 0.14,
    }));

    return {
      active: false,
      age: PULSE_DURATION,
      x: 0,
      lipY: 0,
      dir: 1,
      color: new THREE.Color(0xffffff),
      mesh,
      embers,
    };
  });

  // Pooled ember points across all active pulses (1 draw call).
  const emberPositions = new Float32Array(TOTAL_EMBERS * 3);
  const emberSizes = new Float32Array(TOTAL_EMBERS);
  const emberAlphas = new Float32Array(TOTAL_EMBERS);
  const emberColors = new Float32Array(TOTAL_EMBERS * 3);
  const emberGeometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(emberPositions, 3);
  const sizeAttr = new THREE.BufferAttribute(emberSizes, 1);
  const alphaAttr = new THREE.BufferAttribute(emberAlphas, 1);
  const colorAttr = new THREE.BufferAttribute(emberColors, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  sizeAttr.setUsage(THREE.DynamicDrawUsage);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);
  colorAttr.setUsage(THREE.DynamicDrawUsage);
  emberGeometry.setAttribute('position', posAttr);
  emberGeometry.setAttribute('aSize', sizeAttr);
  emberGeometry.setAttribute('aAlpha', alphaAttr);
  emberGeometry.setAttribute('aColor', colorAttr);

  const emberMaterial = new THREE.ShaderMaterial({
    vertexShader: EMBER_VERT,
    fragmentShader: EMBER_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const emberPoints = new THREE.Points(emberGeometry, emberMaterial);
  emberPoints.frustumCulled = false;
  emberPoints.renderOrder = 16;
  emberPoints.visible = false;
  root.add(emberPoints);

  let cursor = 0;
  const baseHalf = slotWidth * 0.44;

  return {
    root,
    fire(x, lipY, dir, colourHex) {
      // Pick an inactive slot, or recycle the oldest slot if all are busy.
      let slot = slots.find((s) => !s.active);
      if (!slot) {
        slot = slots[cursor % MAX_PULSES]!;
        cursor++;
      }
      slot.active = true;
      slot.age = 0;
      slot.x = x;
      slot.lipY = lipY;
      slot.dir = dir;
      slot.color.setHex(colourHex);
      slot.mesh.material.uniforms.uColor!.value.copy(slot.color);
      slot.mesh.material.uniforms.uProgress!.value = 0;
      slot.mesh.position.set(x, lipY, 0.014);
      slot.mesh.scale.set(1, dir * reachHeight, 1);
      slot.mesh.visible = true;
      emberPoints.visible = true;
    },
    update(dt, reducedMotion) {
      let anyActive = false;
      for (let sIdx = 0; sIdx < MAX_PULSES; sIdx++) {
        const slot = slots[sIdx]!;
        const baseOffset = sIdx * EMBERS_PER_PULSE;
        if (!slot.active) {
          for (let e = 0; e < EMBERS_PER_PULSE; e++) emberAlphas[baseOffset + e] = 0;
          continue;
        }
        slot.age += dt;
        const prog = slot.age / PULSE_DURATION;
        if (prog >= 1) {
          slot.active = false;
          slot.mesh.visible = false;
          for (let e = 0; e < EMBERS_PER_PULSE; e++) emberAlphas[baseOffset + e] = 0;
          continue;
        }
        anyActive = true;
        slot.mesh.material.uniforms.uProgress!.value = prog;
        slot.mesh.material.uniforms.uReduced!.value = reducedMotion ? 1 : 0;

        for (let e = 0; e < EMBERS_PER_PULSE; e++) {
          const idx = baseOffset + e;
          if (reducedMotion) {
            emberAlphas[idx] = 0;
            continue;
          }
          const seedEmber = slot.embers[e]!;
          const sp = (prog - seedEmber.delay) / (1 - seedEmber.delay);
          if (sp <= 0 || sp >= 1) {
            emberAlphas[idx] = 0;
            continue;
          }
          const sf = Math.sin(sp * Math.PI);
          const norm = seedEmber.u * 2 - 1;
          const ex =
            slot.x +
            norm * baseHalf * (0.85 + 0.42 * sp) +
            Math.sin(sp * 5.2 + seedEmber.wobble) * 0.032;
          const ey = slot.lipY + slot.dir * sp * reachHeight * seedEmber.speed;
          emberPositions[idx * 3] = ex;
          emberPositions[idx * 3 + 1] = ey;
          emberPositions[idx * 3 + 2] = 0.022;
          emberSizes[idx] = seedEmber.size * (0.55 + 0.45 * sf);
          emberAlphas[idx] = sf * 0.92;
          emberColors[idx * 3] = slot.color.r;
          emberColors[idx * 3 + 1] = slot.color.g;
          emberColors[idx * 3 + 2] = slot.color.b;
        }
      }
      if (anyActive || emberPoints.visible) {
        posAttr.needsUpdate = true;
        sizeAttr.needsUpdate = true;
        alphaAttr.needsUpdate = true;
        colorAttr.needsUpdate = true;
        emberPoints.visible = anyActive && !reducedMotion;
      }
    },
  };
}
