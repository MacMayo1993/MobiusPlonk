import * as THREE from 'three';
import { alignPegLayers } from '../pegProjection.ts';
import type { HazardId, Scored } from '../../core/index.ts';

// Store the pattern in the existing per-instance state. A burst of hits still uses
// only two draws, one on the glass and one on the crown of each struck peg.
const SIGNALS = { tap: 0, chips: 1, mult: 2, cash: 3, drain: 4, refund: 5 } as const;
export type PegSignal = keyof typeof SIGNALS;

/** Read actual operations. A copied reward can differ from the face or the part's colour. */
export function pegSignal(event: Pick<Scored, 'ops' | 'cash'> & { hazard?: HazardId }): PegSignal {
  let chips = 0;
  let mult = 0;
  let factor = 1;
  for (const op of event.ops) {
    if (op.kind === 'addChips') chips += op.chips;
    else if (op.kind === 'addMult') mult += op.milli;
    else factor *= op.factorMilli / 1000;
  }
  if ((event.hazard === 'rustPeg' || event.hazard === 'leechPeg') && (chips > 0 || mult > 0))
    return 'refund';
  // Part trades can pay cash while spending chips. Show the sale and label the cost separately.
  if (event.cash > 0) return 'cash';
  if (chips < 0 || mult < 0 || factor < 1 || event.cash < 0) return 'drain';
  if (mult > 0 || factor > 1) return 'mult';
  return chips > 0 ? 'chips' : 'tap';
}

export interface PegFlares {
  readonly root: THREE.Object3D;
  /** Flare a peg. `power` 1 is a plain direct hit; parts and pulses go higher or lower. */
  flare(
    id: number,
    colour: number,
    power: number,
    rim?: { x: number; y: number },
    openRing?: boolean,
    signal?: PegSignal,
    stamped?: boolean,
  ): void;
  /** Move a peg's cap with its post while the post rocks from a knock. */
  follow(id: number, x: number, y: number, z: number, squash?: THREE.Matrix4): void;
  clear(): void;
  /** `ripples` false (reduced motion) holds the highlight and outline still. */
  update(dt: number, ripples: boolean): void;
}

/** Seconds a flare lasts, at power 1 (stronger flares last a little longer). */
const LIFE = 0.5;
const GLINT_LIFE = 0.26;

/** The splash flies past the ring. Only the quad grows; the ring keeps its size. */
const SPREAD = 1.42;

const VERTEX = /* glsl */ `
  uniform float cap;
  attribute vec3 flareColour;
  attribute vec4 flareState;
  attribute vec4 flareRim;
  varying vec4 vRim;
  varying vec2 vUv;
  varying vec3 vColour;
  varying vec4 vState;
  void main() {
    // Idle pegs have no fragments, even on the larger halo quads.
    if (flareState.x >= 1.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float spread = cap > 0.5 ? 1.0 : ${SPREAD};
    vUv = (uv * 2.0 - 1.0) * spread;
    vColour = flareColour;
    vState = flareState;
    vRim = flareRim;
    vec3 transformed = position * vec3(spread, spread, 1.0);
    #include <project_vertex>
  }
`;

// vState.x: age, 0 (struck) to 1 (gone). vState.y: power. `cap` picks the layer. Colours go
// above 1 on purpose: the output pass's tone mapping rolls them toward white, which is what
// makes a flare read as light and not as paint (plain white would come out cream).
const FRAGMENT = /* glsl */ `
  varying vec4 vRim;
  uniform float cap;
  uniform float ripples;
  varying vec2 vUv;
  varying vec3 vColour;
  varying vec4 vState;
  void main() {
    float age = vState.x;
    if (age > 0.995) discard;
    float power = min(1.4, vState.y);
    float d = length(vUv);
    if (d > (cap > 0.5 ? 1.0 : ${SPREAD})) discard;
    bool open = vRim.z > 0.5;
    bool stamped = vState.w > 0.5;
    float signal = floor(vState.z + 0.5);
    bool drain = signal == ${SIGNALS.drain}.0;
    bool refund = signal == ${SIGNALS.refund}.0;
    bool cash = signal == ${SIGNALS.cash}.0;
    bool mult = signal == ${SIGNALS.mult}.0;
    bool tap = signal == ${SIGNALS.tap}.0;
    float fade = 1.0 - smoothstep(0.25, 1.0, age);
    // Strike direction in board space, with a fixed orientation for pulses.
    vec2 n = dot(vRim.xy,vRim.xy) < 0.01 ? vec2(0.,1.) : vRim.xy;
    vec2 t = vec2(-n.y, n.x);
    vec2 local = vec2(dot(vUv,n),dot(vUv,t));
    vec3 hot = vec3(3.2, 2.7, 1.8);
    vec3 ink = drain ? vec3(0.92,0.025,0.042) : refund ? vec3(0.06,0.98,0.72) : vColour;
    vec3 colour;
    float alpha;
    if (cap > 0.5) {
      // Trace the bevel, leaving the hole in a glass ring and the engraved icon exposed.
      // A keyed face stays at its seated radius. Keep the glint on its
      // bevel and leave the rotating enamel outside it in view.
      float r = open ? 0.41 : (stamped ? 0.56 : 0.84);
      float band = 1.0 - smoothstep(0.015, open ? 0.155 : 0.16, abs(d - r));
      float edge = 1.0 - smoothstep(0.0, 0.048, abs(d - r));
      float turn = 1.85 * smoothstep(0.0, 1.0, vRim.w) * ripples;
      vec2 p = local - r * vec2(cos(turn),sin(turn));
      float spark = 1.0 - smoothstep(0.01, 0.125, length(p));
      vec2 rays = abs(p);
      float star = 1.0 - smoothstep(0.0,0.39,min(rays.x+5.*rays.y,rays.y+5.*rays.x));
      float shine = max(spark,star*ripples) * (1.0 - smoothstep(0.28,1.0,vRim.w));
      float sweep = (1.0 - smoothstep(0.0,0.66,length(p))) * (1.0-vRim.w);
      colour = mix(ink * 1.72,hot,clamp(shine + sweep*0.85 + edge*0.28,0.,1.));
      alpha = max(shine,band*(0.66 + 0.34*sweep) + edge*0.24) * fade;
      if (stamped) alpha *= 0.14 + 0.55 * shine;
    } else {
      // A bright leading edge with a dark hairline reads against glass and shadow.
      // Only drains travel inward. Reduced motion holds the pattern at a fixed radius.
      float progress = mix(0.62, 1.0 - (1.0 - age) * (1.0 - age), ripples);
      float start = open ? 0.39 : 0.68;
      float radius = mix(start, open ? 0.685 : 0.89, drain ? 1.0-progress : progress);
      float delta = d - radius;
      float edge = 1.0 - smoothstep(0.006,0.035,abs(delta));
      float outline = 1.0 - smoothstep(0.025,0.066,abs(delta));
      float glow = 1.0 - smoothstep(0.0,0.21,abs(delta));
      // A real blow lands on one side. The wave is heaviest where the PLONK struck and thins
      // round the back. A drain, a pulse and reduced motion keep an even ring.
      bool struck = !drain && dot(vRim.xy,vRim.xy) > 0.01;
      float facing = local.x / max(d,0.001);
      float push = struck ? ripples : 0.0;
      float weight = mix(1.0, 0.16 + 0.98*smoothstep(-0.55,0.8,facing), push);
      glow = mix(glow, 1.0 - smoothstep(0.0,0.10+0.20*max(0.0,facing),abs(delta)), push);
      // Fold the plane into octants. Four bright points for chips, diagonal
      // cuts for mult, a reeded double rim for brass, inward teeth for a drain.
      vec2 p = abs(vUv);
      vec2 q = vec2(max(p.x,p.y), min(p.x,p.y));
      float diag = (q.x-q.y)*0.7071;
      float tip = 0.0;
      float arc = 1.0;
      if (drain) {
        float tooth = abs(q.x-radius+0.04-0.8*q.y);
        tip = (1.0-smoothstep(0.016,0.049,tooth))*(1.0-smoothstep(0.095,0.15,q.y));
        arc = smoothstep(0.12,0.20,q.y);
      } else if (refund) {
        tip = 1.0-smoothstep(0.01,0.04, min(abs(delta),q.y) + max(0.,max(abs(delta),q.y)-0.095));
        arc = 1.0-smoothstep(0.24,0.32,q.y);
      } else if (cash) {
        tip = 1.0-smoothstep(0.002,0.032,abs(delta+0.102));
        float tick = min(min(q.y,diag), abs(0.92388*q.y-0.38268*q.x));
        tip = max(tip, (1.-smoothstep(0.008,0.032,tick))*(1.-smoothstep(0.035,0.063,abs(delta+0.05))));
      } else if (mult) {
        tip = (1.0-smoothstep(0.012,0.044,diag))*(1.0-smoothstep(0.07,0.17,abs(delta)));
        arc = smoothstep(0.05,0.23,q.y);
      } else if (!tap) {
        tip = 1.0-smoothstep(0.066,0.122,abs(delta)+1.7*q.y);
        arc = smoothstep(0.02,0.11,diag);
      }
      float line = edge*arc*weight;
      outline *= weight;
      glow *= weight;
      // Drops of light thrown off the struck side: long as they leave, round as they slow.
      float splash = 0.0;
      if (push > 0.5 && facing > -0.25) {
        float out1 = 1.0 - (1.0-age)*(1.0-age);
        for (int i = 0; i < 5; i++) {
          float k = float(i) - 2.0;
          float a = 0.6*k + 0.13*sin(k*4.7);
          vec2 heading = vec2(cos(a),sin(a));
          float far = 0.62 + (0.72 - 0.11*abs(k) + 0.08*cos(k*3.1))*out1;
          vec2 drop = vec2(dot(local,heading)-far, dot(local,vec2(-heading.y,heading.x)));
          drop.x /= 1.0 + 3.4*(1.0-age)*(1.0-age);
          splash = max(splash, 1.0 - smoothstep(0.015,(0.085-0.012*abs(k))*(1.0-0.35*age),length(drop)));
        }
      }
      vec3 shade = drain ? vec3(0.09,0.003,0.019) : ink*0.15;
      colour = mix(ink,shade,outline);
      colour = mix(colour,ink*1.8,line);
      colour = mix(colour,drain ? vec3(3.2,0.30,0.16) : hot,tip);
      colour = mix(colour,mix(hot,ink*2.0,smoothstep(0.1,0.7,age)),splash);
      alpha = max(max(max(line,tip),splash),max(outline*arc*0.62,glow*0.42)) * fade * mix(1.0-smoothstep(0.96,1.0,d),1.0,splash);
      alpha *= (tap ? 0.48 : 1.) * min(1.0,power*1.3) * mix(0.72,1.0,ripples);
      if (stamped) alpha *= 0.38;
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
  const rims = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  for (let i = 0; i < count; i++) rims.setW(i, 1);
  rims.setUsage(THREE.DynamicDrawUsage);
  const states = new THREE.InstancedBufferAttribute(new Float32Array(count * 4).fill(1), 4);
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
    alignPegLayers([material]);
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
  const deformed = new Uint8Array(count);
  const capZ = new Float64Array(count);
  const capX = Float64Array.from(positions, (at) => at.x);
  const capY = Float64Array.from(positions, (at) => at.y);

  return {
    root,
    flare(id, hex, power, rim, openRing = false, signal = 'tap', stamped = false) {
      if (id < 0 || id >= count) return;
      // A weak flare does not cut short a stronger one still burning.
      const live = (1 - ages[id]!) * states.getY(id);
      if (!rim && power < live) return;
      // An immediate split, warp or gate flash must not erase the contact's payout.
      if (signal === 'tap' && !rim && rims.getW(id) < 1 && states.getZ(id) !== SIGNALS.tap) return;
      // Pulses can refresh the underlying flare during a strike; only physical contacts
      // start or redirect the shorter reflection on top of it.
      if (rim) {
        const length = Math.hypot(rim.x, rim.y);
        rims.setXYZW(
          id,
          length ? rim.x / length : 0,
          length ? -rim.y / length : 1,
          openRing ? 1 : 0,
          0,
        );
      } else {
        // Light from elsewhere has no struck side. Leave a strike still glinting alone.
        if (rims.getW(id) >= 1) rims.setXY(id, 0, 0);
        rims.setZ(id, openRing ? 1 : 0);
      }
      rims.needsUpdate = true;
      ages[id] = 0;
      lives[id] = openRing ? 0.39 : LIFE * (0.8 + 0.25 * Math.min(2, power));
      colour.setHex(hex);
      colours.setXYZ(id, colour.r, colour.g, colour.b);
      states.setXYZW(id, 0, power, SIGNALS[signal], Number(stamped));
      colours.needsUpdate = true;
      states.needsUpdate = true;
    },
    follow(id, x, y, z, squash) {
      if (
        id < 0 ||
        id >= count ||
        (!squash && !deformed[id] && capX[id] === x && capY[id] === y && capZ[id] === z)
      )
        return;
      capX[id] = x;
      capY[id] = y;
      capZ[id] = z;
      matrix.makeTranslation(x, y, z);
      if (squash) matrix.premultiply(squash);
      deformed[id] = squash ? 1 : 0;
      caps.setMatrixAt(id, matrix);
      caps.instanceMatrix.needsUpdate = true;
    },
    clear() {
      ages.fill(1);
      for (let i = 0; i < count; i++) {
        states.setXYZW(i, 1, 0, SIGNALS.tap, 0);
        rims.setW(i, 1);
      }
      rims.needsUpdate = true;
      states.needsUpdate = true;
    },
    update(dt, showRipples) {
      ripples.value = showRipples ? 1 : 0;
      let dirty = false;
      let glintDirty = false;
      for (let i = 0; i < count; i++) {
        if (ages[i]! >= 1) continue;
        ages[i] = Math.min(1, ages[i]! + dt / lives[i]!);
        states.setX(i, ages[i]!);
        if (rims.getW(i) < 1) {
          rims.setW(i, Math.min(1, rims.getW(i) + dt / GLINT_LIFE));
          glintDirty = true;
        }
        dirty = true;
      }
      if (dirty) states.needsUpdate = true;
      if (glintDirty) rims.needsUpdate = true;
    },
  };
}
