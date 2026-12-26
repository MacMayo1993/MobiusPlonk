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
  /** Tumbling foil discs, for a celebration. Without it a burst is wisps of moving air. */
  readonly foil?: boolean;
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

const WISP_VERTEX = /* glsl */ `
  attribute float size;
  attribute vec4 tint;
  attribute float angle;
  attribute float seed;
  uniform float viewportHeight;
  varying vec4 vTint;
  varying float vAngle;
  varying float vSeed;
  void main() {
    vTint = tint;
    vSeed = seed;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    // Screen-space heading of the wisp (the camera faces the board nearly head-on).
    vAngle = angle;
    gl_PointSize = size * viewportHeight * projectionMatrix[1][1] * 0.5 / max(0.001, -mv.z);
  }
`;

const WISP_FRAGMENT = /* glsl */ `
  varying vec4 vTint;
  varying float vAngle;
  varying float vSeed;
  // A curl of moving air: a comma-shaped tendril with its head along the heading, a thinner
  // second strand peeling off it, a pale core and a soft shadow under it so it reads on lit glass.
  float strand(float along, float across, float width, float from, float to) {
    float body = exp(-(across * across) / (width * width));
    return body * smoothstep(from, from + 0.25, along) * (1.0 - smoothstep(to - 0.18, to, along));
  }
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    p.y = -p.y;
    if (vSeed > 1.5) {
      // A foil disc: vAngle is its tumble, so it narrows edge-on, shows its darker back and
      // flashes as it faces the lamp. The whole number in the seed marks it as foil.
      float tilt = (vSeed - 2.0) * 6.2832;
      vec2 q = vec2(cos(tilt) * p.x + sin(tilt) * p.y, cos(tilt) * p.y - sin(tilt) * p.x);
      float facing = cos(vAngle);
      q.y /= max(0.14, abs(facing));
      float r = length(q) * 2.0;
      float glint = pow(max(0.0, cos(vAngle - 0.5)), 14.0);
      vec3 side = facing > 0.0 ? vTint.rgb * 1.25 : vTint.rgb * 0.62;
      side = mix(side, vec3(1.9, 1.75, 1.4), glint);
      side *= 1.0 - 0.35 * smoothstep(0.62, 0.86, r);
      gl_FragColor = vec4(side, (1.0 - smoothstep(0.82, 0.96, r)) * vTint.a);
      return;
    }
    float c = cos(vAngle);
    float s = sin(vAngle);
    float along = c * p.x + s * p.y;
    float across = -s * p.x + c * p.y;
    float bend = (vSeed - 0.5) * 3.2;
    float lead = along - 0.18;
    float tail = smoothstep(-0.5, 0.3, along);
    float body = strand(along, across - bend * lead * lead, mix(0.03, 0.12, tail), -0.48, 0.42);
    float curl = across + 0.1 + bend * 0.7 * (along + 0.1) * (along + 0.1);
    float wisp = strand(along, curl, mix(0.015, 0.05, tail), -0.4, 0.2) * 0.75;
    float air = max(body, wisp);
    float shade = strand(along, across - bend * lead * lead, mix(0.06, 0.2, tail), -0.5, 0.46);
    vec3 pale = mix(vTint.rgb, vec3(1.0), 0.12 + 0.45 * air * air);
    vec3 deep = vTint.rgb * 0.35;
    float a = max(min(1.0, air * 1.25), shade * 0.5);
    vec3 colour = mix(deep, pale, clamp(air / max(a, 0.001), 0.0, 1.0));
    gl_FragColor = vec4(colour, a * vTint.a);
  }
`;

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
  const heading = new Float32Array(capacity);
  const seedArr = new Float32Array(capacity);
  /** Signed swirl rate (radians per second the velocity turns): the curl of each wisp. */
  const swirl = new Float32Array(capacity);
  let next = 0;
  let live = 0;
  let seedDirty = false;

  const geometry = new THREE.BufferGeometry();
  const positionAttr = new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage);
  const tintAttr = new THREE.BufferAttribute(tint, 4).setUsage(THREE.DynamicDrawUsage);
  const sizeAttr = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttr);
  geometry.setAttribute('tint', tintAttr);
  geometry.setAttribute('size', sizeAttr);
  const angleAttr = new THREE.BufferAttribute(heading, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('angle', angleAttr);
  geometry.setAttribute(
    'seed',
    new THREE.BufferAttribute(seedArr, 1).setUsage(THREE.DynamicDrawUsage),
  );
  const wispUniforms = { viewportHeight: { value: 800 } };
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: wispUniforms,
      vertexShader: WISP_VERTEX,
      fragmentShader: WISP_FRAGMENT,
      transparent: true,
      depthWrite: false,
    }),
  );
  points.frustumCulled = false;
  const drawing = new THREE.Vector2();
  points.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(drawing);
    wispUniforms.viewportHeight.value = drawing.y;
  };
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
  /** How far round each gust sweeps (radians). */
  const GUST_ARC = Math.PI * 1.35;
  const TRAIL_SEGS = 28;
  const ORB_GEO = new THREE.CircleGeometry(0.036, 12);
  const ORB_HALO_GEO = new THREE.CircleGeometry(0.075, 14);

  interface HarmonicWave {
    readonly group: THREE.Group;
    readonly innerPos: Float32Array;
    readonly innerGeo: THREE.BufferGeometry;
    readonly innerMat: THREE.LineBasicMaterial;
    readonly innerCol: Float32Array;
    readonly outerPos: Float32Array;
    readonly outerGeo: THREE.BufferGeometry;
    readonly outerMat: THREE.LineBasicMaterial;
    readonly outerCol: Float32Array;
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
    const innerCol = new Float32Array(WAVE_SEGS * 3);
    innerGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(innerCol, 3).setUsage(THREE.DynamicDrawUsage),
    );
    const innerMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    // An open gust, not a closed ring: it fades at both ends (vertex colours).
    const innerLine = new THREE.Line(innerGeo, innerMat);
    innerLine.frustumCulled = false;

    const outerPos = new Float32Array(WAVE_SEGS * 3);
    const outerGeo = new THREE.BufferGeometry();
    outerGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(outerPos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    const outerCol = new Float32Array(WAVE_SEGS * 3);
    outerGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(outerCol, 3).setUsage(THREE.DynamicDrawUsage),
    );
    const outerMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    // An open gust, not a closed ring: it fades at both ends (vertex colours).
    const outerLine = new THREE.Line(outerGeo, outerMat);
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
      innerCol,
      outerPos,
      outerGeo,
      outerMat,
      outerCol,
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
    foil = false,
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
    seedArr[i] = Math.random() * 0.999 + (foil ? 2 : 0);
    // Wisps curl one way or the other, a few hard: air, not shrapnel.
    swirl[i] = (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 3.4);
    heading[i] = Math.atan2(vy, vx);
    live = Math.min(capacity, live + 1);
    seedDirty = true;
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
        foil = false,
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
          foil,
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

          // Two gusts of wind, half a turn apart, each an open spiral that unwinds outward and
          // thins to nothing at both ends.
          for (let i = 0; i < WAVE_SEGS; i++) {
            const t = i / (WAVE_SEGS - 1);
            const taper = Math.sin(Math.PI * t) ** 0.8 * (0.35 + 0.65 * t);
            const theta = spin + t * GUST_ARC;
            const phase = twist * theta;
            const spread = 0.45 + 0.55 * t;
            const rA = rBase * spread + braidAmp * Math.cos(phase);
            wave.innerPos[i * 3] = Math.cos(theta) * rA;
            wave.innerPos[i * 3 + 1] = Math.sin(theta) * rA;
            wave.innerPos[i * 3 + 2] = 0.008 + 0.008 * Math.sin(phase);
            wave.innerCol[i * 3] = wave.bright.r * taper;
            wave.innerCol[i * 3 + 1] = wave.bright.g * taper;
            wave.innerCol[i * 3 + 2] = wave.bright.b * taper;

            const thetaB = theta + Math.PI;
            const rB = rBase * spread * 0.92 - braidAmp * Math.cos(phase + 0.35);
            wave.outerPos[i * 3] = Math.cos(thetaB) * rB;
            wave.outerPos[i * 3 + 1] = Math.sin(thetaB) * rB;
            wave.outerPos[i * 3 + 2] = 0.008 - 0.008 * Math.sin(phase + 0.35);
            wave.outerCol[i * 3] = wave.colour.r * taper;
            wave.outerCol[i * 3 + 1] = wave.colour.g * taper;
            wave.outerCol[i * 3 + 2] = wave.colour.b * taper;
          }
          (wave.innerGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
          (wave.outerGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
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
        const drag = Math.exp(-dt * 2.6);
        // Turn the velocity a little each frame: every wisp curls into a spiral as it slows.
        const foil = seedArr[i]! >= 2;
        const turn = foil ? 0 : swirl[i]! * dt * (1 - k * 0.5);
        const cs = Math.cos(turn);
        const sn = Math.sin(turn);
        const vx = velocity[i * 3]!;
        const vy = velocity[i * 3 + 1]!;
        velocity[i * 3] = (vx * cs - vy * sn) * drag;
        // Warm air rises: a gentle lift instead of a fall, unless the burst asked for gravity.
        velocity[i * 3 + 1] =
          (vx * sn + vy * cs) * drag - gravity[i]! * dt + (foil ? -1.6 : 0.35) * dt;
        velocity[i * 3 + 2] = velocity[i * 3 + 2]! * drag;
        const hx = velocity[i * 3]!;
        const hy = velocity[i * 3 + 1]!;
        if (foil) heading[i] = heading[i]! + swirl[i]! * 3.4 * dt;
        else if (hx * hx + hy * hy > 1e-6) heading[i] = Math.atan2(hy, hx);
        position[i * 3] = position[i * 3]! + velocity[i * 3]! * dt;
        position[i * 3 + 1] = position[i * 3 + 1]! + velocity[i * 3 + 1]! * dt;
        position[i * 3 + 2] = position[i * 3 + 2]! + velocity[i * 3 + 2]! * dt;
        // Breathe in fast, thin out slowly: air gathers, then disperses.
        const fade = foil ? Math.min(1, (1 - k) * 3) : Math.min(1, k * 9) * (1 - k) * (1 - k * 0.4);
        tint[i * 4] = base[i * 3]!;
        tint[i * 4 + 1] = base[i * 3 + 1]!;
        tint[i * 4 + 2] = base[i * 3 + 2]!;
        tint[i * 4 + 3] = fade * strength[i]!;
        // A wisp spreads as it thins.
        size[i] = startSize[i]! * (foil ? 0.95 : 1.9 + 1.4 * k);
      }
      live = alive;
      angleAttr.needsUpdate = true;
      if (seedDirty) {
        (geometry.attributes.seed as THREE.BufferAttribute).needsUpdate = true;
        seedDirty = false;
      }
      positionAttr.needsUpdate = true;
      tintAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
    },
  };
}
