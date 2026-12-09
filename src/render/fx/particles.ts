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
  trace(path: readonly THREE.Vector3[], colour: number, strength: number): void;
  /** A ring expanding in the plane perpendicular to `axis` (the seam portal). */
  ring(centre: THREE.Vector3, axis: THREE.Vector3, colour: number, radius?: number): void;
  /** Stacked harmonic sine-cosine ripples with an orbiting orb along the inner cosine wave. */
  harmonicRipple(centre: THREE.Vector3, colour: number, radius?: number): void;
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
    // A printed fleck: a solid round of colour with a soft edge and a darker rim, so it reads
    // on the lit glass instead of dissolving into it.
    vec2 c = gl_PointCoord - 0.5;
    float d = sqrt(dot(c, c)) * 2.0;
    float a = 1.0 - smoothstep(0.72, 1.0, d);
    float rim = smoothstep(0.45, 0.8, d);
    vec3 colour = mix(vTint.rgb, vTint.rgb * 0.5, rim);
    gl_FragColor = vec4(colour, a * vTint.a);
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

  // Root group holds both spark points and pooled stacked harmonic sine-cosine peg ripples.
  const root = new THREE.Group();
  root.add(points);

  // Short, independently fading routes. Dense drops reuse the oldest of eight strips.
  const routes = Array.from({ length: 8 }, () => {
    const positions = new THREE.BufferAttribute(new Float32Array(33 * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', positions);
    const material = new THREE.LineBasicMaterial({ transparent: true, depthWrite: false });
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    line.visible = false;
    line.renderOrder = 41;
    root.add(line);
    return { line, positions, count: 0, age: 0 };
  });
  let nextRoute = 0;
  const WAVE_POOL = 18;
  const WAVE_SEGS = 72;
  const TRAIL_SEGS = 28;
  const ORB_GEO = new THREE.CircleGeometry(0.036, 12);
  const ORB_HALO_GEO = new THREE.CircleGeometry(0.075, 14);

  interface HarmonicWave {
    readonly group: THREE.Group;
    readonly innerPos: Float32Array;
    readonly innerGeo: THREE.BufferGeometry;
    readonly innerMat: THREE.LineBasicMaterial;
    readonly outerPos: Float32Array;
    readonly outerGeo: THREE.BufferGeometry;
    readonly outerMat: THREE.LineBasicMaterial;
    readonly trailPos: Float32Array;
    readonly trailCol: Float32Array;
    readonly trailGeo: THREE.BufferGeometry;
    readonly trailMat: THREE.LineBasicMaterial;
    readonly orb: THREE.Mesh;
    readonly orbMat: THREE.MeshBasicMaterial;
    readonly orbHalo: THREE.Mesh;
    readonly orbHaloMat: THREE.MeshBasicMaterial;
    readonly colour: THREE.Color;
    readonly bright: THREE.Color;
    age: number;
    life: number;
    radius: number;
    startAngle: number;
  }

  const waves: HarmonicWave[] = Array.from({ length: WAVE_POOL }, () => {
    const group = new THREE.Group();
    group.visible = false;
    group.renderOrder = 42;

    const innerPos = new Float32Array(WAVE_SEGS * 3);
    const innerGeo = new THREE.BufferGeometry();
    innerGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(innerPos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    const innerMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const innerLine = new THREE.LineLoop(innerGeo, innerMat);
    innerLine.frustumCulled = false;

    const outerPos = new Float32Array(WAVE_SEGS * 3);
    const outerGeo = new THREE.BufferGeometry();
    outerGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(outerPos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    const outerMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const outerLine = new THREE.LineLoop(outerGeo, outerMat);
    outerLine.frustumCulled = false;

    const trailPos = new Float32Array(TRAIL_SEGS * 3);
    const trailCol = new Float32Array(TRAIL_SEGS * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(trailPos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    trailGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(trailCol, 3).setUsage(THREE.DynamicDrawUsage),
    );
    const trailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;

    const orbMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const orb = new THREE.Mesh(ORB_GEO, orbMat);
    orb.renderOrder = 44;

    const orbHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const orbHalo = new THREE.Mesh(ORB_HALO_GEO, orbHaloMat);
    orbHalo.renderOrder = 43;

    group.add(outerLine, innerLine, trailLine, orbHalo, orb);
    root.add(group);
    return {
      group,
      innerPos,
      innerGeo,
      innerMat,
      outerPos,
      outerGeo,
      outerMat,
      trailPos,
      trailCol,
      trailGeo,
      trailMat,
      orb,
      orbMat,
      orbHalo,
      orbHaloMat,
      colour: new THREE.Color(),
      bright: new THREE.Color(),
      age: 0,
      life: 0,
      radius: 0.4,
      startAngle: 0,
    };
  });
  let nextWave = 0;
  let liveWaves = 0;
  const white = new THREE.Color(0xffffff);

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
    root,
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
    trace(path, hex, strength) {
      if (path.length < 2) return;
      const route = routes[nextRoute]!;
      nextRoute = (nextRoute + 1) % routes.length;
      route.age = 0;
      route.count = Math.min(path.length, route.positions.count);
      for (let i = 0; i < route.count; i++) {
        const p = path[i]!;
        route.positions.setXYZ(i, p.x, p.y, p.z);
      }
      route.positions.needsUpdate = true;
      route.line.visible = true;
      route.line.material.color.setHex(hex);
      route.line.material.opacity = 1;
      route.line.geometry.setDrawRange(0, 2);
      spawn(path[route.count - 1]!, 0, 0, 0, hex, 1, 0.4, strength * 2, 0);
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
    harmonicRipple(centre, hex, radius = 0.38) {
      const wave = waves[nextWave]!;
      nextWave = (nextWave + 1) % WAVE_POOL;
      if (wave.life <= 0) liveWaves++;
      wave.group.position.copy(centre);
      wave.group.visible = true;
      wave.colour.setHex(hex);
      wave.bright.copy(wave.colour).lerp(white, 0.55);
      wave.innerMat.color.copy(wave.bright);
      wave.outerMat.color.copy(wave.colour);
      wave.orbMat.color.copy(wave.bright);
      wave.orbHaloMat.color.copy(wave.colour);
      wave.age = 0;
      wave.life = 0.72;
      wave.radius = radius;
      wave.startAngle = Math.random() * Math.PI * 2;
    },
    clear() {
      for (const route of routes) route.line.visible = false;
      age.fill(0);
      life.fill(0);
      tint.fill(0);
      tintAttr.needsUpdate = true;
      live = 0;
      for (const wave of waves) {
        wave.life = 0;
        wave.group.visible = false;
      }
      liveWaves = 0;
    },
    update(dt) {
      for (const route of routes) {
        if (!route.line.visible) continue;
        route.age += dt;
        route.line.geometry.setDrawRange(
          0,
          Math.min(route.count, 2 + Math.floor((route.count * route.age) / 0.11)),
        );
        route.line.material.opacity = Math.min(1, Math.max(0, (0.58 - route.age) / 0.34));
        route.line.visible = route.age < 0.58;
      }
      if (liveWaves > 0) {
        let activeWaves = 0;
        for (const wave of waves) {
          if (wave.life <= 0) continue;
          wave.age += dt;
          const u = wave.age / wave.life;
          if (u >= 1) {
            wave.life = 0;
            wave.group.visible = false;
            continue;
          }
          activeWaves++;
          const ease = 1 - Math.pow(1 - u, 2.3);
          const fade = (1 - u) * (1 - u);
          // 40% tighter spread diameter, with both strands sharing a common ring radius so they
          // actively braid over and under each other instead of separating into flower petals.
          const rBase = 0.06 + ease * wave.radius * 0.56;
          const braidAmp = rBase * 0.12;
          const spin = wave.startAngle + ease * 7.5;
          const twist = 2;

          for (let i = 0; i < WAVE_SEGS; i++) {
            const theta = (i / WAVE_SEGS) * Math.PI * 2;
            const phase = twist * theta + spin;
            const rA = rBase + braidAmp * Math.cos(phase);
            const zA = 0.008 + 0.008 * Math.sin(phase);
            wave.innerPos[i * 3] = Math.cos(theta) * rA;
            wave.innerPos[i * 3 + 1] = Math.sin(theta) * rA;
            wave.innerPos[i * 3 + 2] = zA;

            const rB = rBase - braidAmp * Math.cos(phase + 0.35);
            const zB = 0.008 - 0.008 * Math.sin(phase + 0.35);
            wave.outerPos[i * 3] = Math.cos(theta) * rB;
            wave.outerPos[i * 3 + 1] = Math.sin(theta) * rB;
            wave.outerPos[i * 3 + 2] = zB;
          }
          (wave.innerGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          (wave.outerGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          wave.innerMat.opacity = fade * 0.88;
          wave.outerMat.opacity = fade * 0.78;

          // Orbiting Play-menu orb + tapered trail riding directly along the braided cosine strand
          const orbTheta = wave.startAngle + u * Math.PI * 5.2;
          const trailArc = 2.4;
          for (let i = 0; i < TRAIL_SEGS; i++) {
            const s = i / (TRAIL_SEGS - 1); // 0 = tail, 1 = head at orb
            const a = orbTheta - (1 - s) * trailArc;
            const phase = twist * a + spin;
            const r = rBase + braidAmp * Math.cos(phase);
            wave.trailPos[i * 3] = Math.cos(a) * r;
            wave.trailPos[i * 3 + 1] = Math.sin(a) * r;
            wave.trailPos[i * 3 + 2] = 0.014 + 0.008 * Math.sin(phase);
            const lum = s * s;
            const c = s > 0.82 ? wave.bright : wave.colour;
            wave.trailCol[i * 3] = c.r * lum;
            wave.trailCol[i * 3 + 1] = c.g * lum;
            wave.trailCol[i * 3 + 2] = c.b * lum;
          }
          (wave.trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          (wave.trailGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
          wave.trailMat.opacity = fade * 0.95;

          const headPhase = twist * orbTheta + spin;
          const headR = rBase + braidAmp * Math.cos(headPhase);
          const ox = Math.cos(orbTheta) * headR;
          const oy = Math.sin(orbTheta) * headR;
          wave.orb.position.set(ox, oy, 0.02);
          wave.orbHalo.position.set(ox, oy, 0.016);
          const orbScale = 0.55 + 0.45 * (1 - u);
          wave.orb.scale.setScalar(orbScale);
          wave.orbHalo.scale.setScalar(orbScale * 1.15);
          wave.orbMat.opacity = fade;
          wave.orbHaloMat.opacity = fade * 0.48;
        }
        liveWaves = activeWaves;
      }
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
        // Hold near full strength, then go: a fleck is either there or gone, like ink.
        const fade = 1 - k * k * k;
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
