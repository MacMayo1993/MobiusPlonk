import * as THREE from 'three';

/**
 * Sparks: one `Points` draw call for every burst on screen. The room is lit, so they are drawn
 * as solid flecks of colour (normal blending), not as added light. Effects randomness lives
 * here (Math.random is fine in render); nothing here can reach the simulation.
 */
export interface Particles {
  readonly root: THREE.Object3D;
  burst(options: BurstOptions): void;
  /** Sparks strung along a segment (pulses, Stitch releases). */
  streak(from: THREE.Vector3, to: THREE.Vector3, colour: number, count?: number): void;
  /** A ring expanding in the plane perpendicular to `axis` (the seam portal). */
  ring(centre: THREE.Vector3, axis: THREE.Vector3, colour: number, radius?: number): void;
  clear(): void;
  update(dt: number): void;
}

export interface BurstOptions {
  readonly at: THREE.Vector3;
  readonly colour: number;
  readonly count: number;
  readonly speed: number;
  /** Seconds. */
  readonly life?: number;
  /** World units at unit distance. */
  readonly size?: number;
  /** Bias direction (unit vector) and how much of the speed goes into it. */
  readonly direction?: THREE.Vector3;
  readonly bias?: number;
  /** World units per second squared, along -y. */
  readonly gravity?: number;
  /** How solid the sparks start (0..1). */
  readonly brightness?: number;
}

const VERTEX = /* glsl */ `
  attribute float size;
  attribute vec4 tint;
  uniform float viewportHeight;
  varying vec4 vTint;
  void main() {
    vTint = tint;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = size * viewportHeight * projectionMatrix[1][1] * 0.5 / max(0.001, -mv.z);
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec4 vTint;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c) * 4.0;
    float a = smoothstep(1.0, 0.0, d);
    a *= a;
    gl_FragColor = vec4(vTint.rgb, a * vTint.a);
  }
`;

/**
 * Soft round points whose size is in world units (they shrink with distance). Geometry
 * needs `position`, `size` (float) and `tint` (rgb plus alpha) attributes.
 */
export function glowPoints(geometry: THREE.BufferGeometry): THREE.Points {
  const uniforms = { viewportHeight: { value: 800 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  const buffer = new THREE.Vector2();
  points.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(buffer);
    uniforms.viewportHeight.value = buffer.y;
  };
  return points;
}

export function createParticles(capacity = 900): Particles {
  const position = new Float32Array(capacity * 3);
  const velocity = new Float32Array(capacity * 3);
  const tint = new Float32Array(capacity * 4);
  const base = new Float32Array(capacity * 3);
  const size = new Float32Array(capacity);
  const startSize = new Float32Array(capacity);
  const life = new Float32Array(capacity);
  const age = new Float32Array(capacity);
  const gravity = new Float32Array(capacity);
  const strength = new Float32Array(capacity);
  let next = 0;
  let live = 0;

  const geometry = new THREE.BufferGeometry();
  const positionAttr = new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage);
  const tintAttr = new THREE.BufferAttribute(tint, 4).setUsage(THREE.DynamicDrawUsage);
  const sizeAttr = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttr);
  geometry.setAttribute('tint', tintAttr);
  geometry.setAttribute('size', sizeAttr);
  const points = glowPoints(geometry);
  points.renderOrder = 40;

  const colour = new THREE.Color();
  const spawn = (
    at: THREE.Vector3,
    vx: number,
    vy: number,
    vz: number,
    hex: number,
    brightness: number,
    seconds: number,
    radius: number,
    fall: number,
  ): void => {
    const i = next;
    next = (next + 1) % capacity;
    position.set([at.x, at.y, at.z], i * 3);
    velocity.set([vx, vy, vz], i * 3);
    colour.setHex(hex);
    base.set([colour.r, colour.g, colour.b], i * 3);
    strength[i] = Math.min(1, brightness);
    life[i] = seconds;
    age[i] = 0;
    startSize[i] = radius;
    gravity[i] = fall;
    live = Math.min(capacity, live + 1);
  };

  const scratch = new THREE.Vector3();

  return {
    root: points,
    burst(options) {
      const {
        at,
        colour: hex,
        count,
        speed,
        life: seconds = 0.6,
        size: radius = 0.05,
        direction,
        bias = 0,
        gravity: fall = 0,
        brightness = 0.9,
      } = options;
      for (let n = 0; n < count; n++) {
        // Random direction, mostly in the board plane so sparks skate over the enamel.
        const angle = Math.random() * Math.PI * 2;
        const lift = (Math.random() - 0.3) * 0.5;
        scratch.set(Math.cos(angle), Math.sin(angle), lift);
        if (direction) scratch.multiplyScalar(1 - bias).addScaledVector(direction, bias);
        const v = speed * (0.35 + Math.random() * 0.65);
        spawn(
          at,
          scratch.x * v,
          scratch.y * v,
          scratch.z * v,
          hex,
          brightness,
          seconds * (0.6 + Math.random() * 0.6),
          radius * (0.6 + Math.random() * 0.8),
          fall,
        );
      }
    },
    streak(from, to, hex, count = 14) {
      for (let n = 0; n < count; n++) {
        scratch.copy(from).lerp(to, n / Math.max(1, count - 1));
        spawn(
          scratch,
          (Math.random() - 0.5) * 0.3,
          (Math.random() - 0.5) * 0.3,
          0.1,
          hex,
          0.85,
          0.35 + Math.random() * 0.2,
          0.045,
          0,
        );
      }
    },
    ring(centre, axis, hex, radius = 0.5) {
      const a = new THREE.Vector3(0, 1, 0);
      if (Math.abs(a.dot(axis)) > 0.9) a.set(1, 0, 0);
      const u = new THREE.Vector3().crossVectors(axis, a).normalize();
      const w = new THREE.Vector3().crossVectors(axis, u).normalize();
      const count = 48;
      for (let n = 0; n < count; n++) {
        const angle = (n / count) * Math.PI * 2;
        scratch.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(w, Math.sin(angle));
        const v = radius * 2.6 * (0.9 + Math.random() * 0.2);
        spawn(centre, scratch.x * v, scratch.y * v, scratch.z * v, hex, 0.9, 0.45, 0.06, 0);
      }
    },
    clear() {
      age.fill(0);
      life.fill(0);
      tint.fill(0);
      tintAttr.needsUpdate = true;
      live = 0;
    },
    update(dt) {
      if (live === 0) return;
      let alive = 0;
      for (let i = 0; i < capacity; i++) {
        if (life[i]! <= 0) continue;
        age[i] = age[i]! + dt;
        const k = age[i]! / life[i]!;
        if (k >= 1) {
          life[i] = 0;
          tint[i * 4 + 3] = 0;
          size[i] = 0;
          continue;
        }
        alive++;
        const drag = Math.exp(-dt * 2.2);
        velocity[i * 3] = velocity[i * 3]! * drag;
        velocity[i * 3 + 1] = velocity[i * 3 + 1]! * drag - gravity[i]! * dt;
        velocity[i * 3 + 2] = velocity[i * 3 + 2]! * drag;
        position[i * 3] = position[i * 3]! + velocity[i * 3]! * dt;
        position[i * 3 + 1] = position[i * 3 + 1]! + velocity[i * 3 + 1]! * dt;
        position[i * 3 + 2] = position[i * 3 + 2]! + velocity[i * 3 + 2]! * dt;
        const fade = (1 - k) * (1 - k);
        tint[i * 4] = base[i * 3]!;
        tint[i * 4 + 1] = base[i * 3 + 1]!;
        tint[i * 4 + 2] = base[i * 3 + 2]!;
        tint[i * 4 + 3] = fade * strength[i]!;
        size[i] = startSize[i]! * (0.4 + 0.6 * (1 - k));
      }
      live = alive;
      positionAttr.needsUpdate = true;
      tintAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
    },
  };
}
