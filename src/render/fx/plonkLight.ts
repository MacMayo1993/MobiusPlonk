import * as THREE from 'three';
import { RESOLUTION } from '../../core/index.ts';
import type { Prefs } from '../prefs.ts';

/** Based on one chip's live points, before drop-wide effects. Reversible on a loss. */
export function lightTier(points: number): number {
  if (points >= 100_000) return 5;
  if (points >= 50_000) return 4;
  if (points >= 10_000) return 3;
  if (points >= 2_000) return 2;
  return points >= 500 ? 1 : 0;
}

/** Individual multiplier, independent of points and of the side facing up.
 * Bronze from 1.5×, orange at 4×, gold at 10×, white-hot by 25×. */
export function rimHeat(milli: number) {
  if (milli < 1500) return 0;
  return Math.min(1, 0.12 + (0.88 * Math.log(milli / 1500)) / Math.log(25000 / 1500));
}

// A single transparent pass for all the airborne Contract chips. The reflections and
// satellites share a quad. Neither the number of draws nor the geometry grows with score.
export function createPlonkLight(prefs: Prefs) {
  const limit = RESOLUTION.maxLiveDiscs;
  const geometry = new THREE.PlaneGeometry(4, 4);
  const state = new THREE.InstancedBufferAttribute(new Float32Array(4 * limit), 4);
  geometry.setAttribute('shine', state);
  const heat = new THREE.InstancedBufferAttribute(new Float32Array(limit), 1);
  geometry.setAttribute('heat', heat);
  const clock = { value: 0 };
  const motion = { value: 1 };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { clock, motion },
    vertexShader: /* glsl */ `
      attribute vec4 shine;
      attribute float heat;
      varying vec2 p;
      varying vec4 finish;
      varying vec3 ink;
      varying float ignition;
      void main() {
        p = position.xy;
        finish = shine;
        ignition = heat;
        ink = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 p;
      varying vec4 finish;
      varying vec3 ink;
      varying float ignition;
      uniform float clock;
      uniform float motion;
      float bead(vec2 q, float r) {
        return 1. - smoothstep(r*0.4, r, length(q));
      }
      void main() {
        float tier = finish.x;
        float d = length(p);
        if (d > 1.98) discard;
        // The lacquer highlight rolls with the face and narrows as the chip turns.
        float angle = finish.y*motion;
        vec2 axis = vec2(cos(angle),sin(angle));
        vec2 face = vec2(p.x / max(0.21,finish.z),p.y);
        float edge = length(face);
        float gloss = bead(face - 0.61*axis,0.30) * 0.62;
        float stripe = 1. - smoothstep(0.02,0.19,abs(dot(face,axis)-0.49));
        float alpha = (gloss+0.14*stripe)*(1.-smoothstep(0.73,0.91,edge));
        vec3 colour = vec3(1.5,1.4,1.1);
        if (tier > 0.5) {
          float rim = 1. - smoothstep(0.048,0.17,abs(edge-1.14));
          if(rim>alpha) {
            colour = mix(ink*ink*3.,vec3(1.65),0.21*rim);
            alpha = rim*0.96;
          }
          if (tier>2.5 && d>1.13) {
            float a = atan(p.y,p.x);
            float t = clock + angle*0.23;
            // Taper the rays toward the adjacent pegs and keep the die face clear.
            float spoke = max(0., cos(10.*a - 2.*t));
            float ray = pow(spoke, 5.) * (1.-smoothstep(1.22,1.86,d));
            ray *= smoothstep(1.13,1.27,d);
            if (ray > alpha) {
              colour = mix(ink,vec3(1.8,1.05,0.28),0.75);
              alpha = ray;
            }
            if (tier>3.5) {
              float ring = 1.-smoothstep(0.03,0.18,abs(d-1.39-0.052*cos(9.*a-4.*t)));
              vec3 prism = 0.8 + 0.74*cos(2.*a-t+vec3(0.,2.094,4.189));
              colour = mix(colour,prism,ring);
              alpha = max(alpha,0.94*ring);
            }
            if (tier>4.5) {
              float orbit = t*2.6;
              vec2 q=1.72*vec2(cos(orbit),sin(orbit));
              float star=max(bead(p-q,0.19),bead(p+q,0.19));
              if(star>alpha) {
                colour=mix(vec3(0.91,0.31,0.025),vec3(1.6,0.92,0.33),star);
                alpha=star;
              }
            }
          }
        }
        // Keep the face, inlays and outer satellites in their original inks.
        if (ignition > 0. && edge > 0.75 && edge < 1.23) {
          float metal = 1. - smoothstep(0.045,0.15,abs(edge-0.975));
          vec3 hot = mix(vec3(0.72,0.26,0.055), vec3(2.2,0.30,0.012), smoothstep(0.1,0.45,ignition));
          hot = mix(hot, vec3(2.6,1.05,0.05), smoothstep(0.45,0.75,ignition));
          hot = mix(hot, vec3(3.1,2.8,1.95), smoothstep(0.73,1.,ignition));
          float glint = max(0., dot(axis,face));
          colour = mix(colour, hot + pow(glint,8.) * 0.42, metal);
          alpha = max(alpha, metal);
        }
        if (finish.w>0. && d>1.) {
          // Opposing arcs wind inward with the surviving chip, meeting on its violet rim.
          float left = finish.w;
          float phase = atan(p.y,p.x) + 5.*left + 2.6*(d-1.);
          float arm = cos(phase);
          float band = 1.-smoothstep(0.04,0.23,abs(d-1.08-0.69*left));
          float glow = band * smoothstep(0.,0.22,left) * (0.25+0.75*abs(arm));
          vec3 pair = mix(vec3(0.06,0.45,2.),vec3(2.,0.13,0.05),smoothstep(-0.2,0.2,arm));
          colour = mix(colour,mix(vec3(1.3,0.26,2.),pair,smoothstep(0.18,0.6,left)),glow);
          alpha = max(alpha,glow);
        }
        if(alpha < 0.015) discard;
        gl_FragColor=vec4(colour,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, limit);
  const root = new THREE.Group();
  root.name = 'PLÖNK reflections';
  root.renderOrder = 51;
  root.add(mesh);
  mesh.frustumCulled = false;
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  // Allocate instanceColor before the renderer first sees this shader.
  mesh.setColorAt(0, colour);
  mesh.count = 0;
  mesh.visible = false;
  return {
    root,
    begin(dt: number) {
      mesh.count = 0;
      motion.value = prefs.reducedMotion ? 0 : 1;
      clock.value = prefs.reducedMotion ? 0 : clock.value + dt;
    },
    add(
      coin: THREE.Object3D,
      radius: number,
      tint: number,
      tier: number,
      fusion: number,
      ignition = 0,
    ) {
      if (mesh.count >= limit) return;
      const i = mesh.count++;
      mesh.setMatrixAt(i, matrix.makeScale(radius, radius, 1).setPosition(coin.position));
      mesh.setColorAt(i, colour.setHex(tint));
      heat.setX(i, ignition);
      state.setXYZW(
        i,
        tier,
        coin.rotation.z + 2.27,
        Math.abs(Math.cos(coin.rotation.y)),
        prefs.flashes && !prefs.reducedMotion ? fusion : 0,
      );
    },
    flush() {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
        state.needsUpdate = true;
        heat.needsUpdate = true;
      }
    },
  };
}
