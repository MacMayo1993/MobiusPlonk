import * as THREE from 'three';
import { RESOLUTION } from '../../core/index.ts';
import type { Prefs } from '../prefs.ts';

/** Indexed by the points of one PLONK, before drop-wide effects. A loss can cool it. */
export const POWER_STEPS = [1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e11, 1e12] as const;

export function lightTier(points: number): number {
  let tier = 0;
  while (tier < POWER_STEPS.length && points >= POWER_STEPS[tier]!) tier++;
  return tier;
}

/** Individual multiplier, independent of points and of the side facing up.
 * Bronze from 1.5×, orange at 4×, gold at 10×, white-hot by 25×. */
export function rimHeat(milli: number) {
  if (milli < 1500) return 0;
  return Math.min(1, 0.12 + (0.88 * Math.log(milli / 1500)) / Math.log(25000 / 1500));
}

// A single transparent pass for all the airborne Contract chips. The reflections and
// satellites share a quad. Neither the number of draws nor the geometry grows with score.
// Each quad is sized in the vertex shader to the furthest pixel its tier can light, so a
// plain chip shades a 1.84r square instead of the 5.2r square the top tier needs.
export function createPlonkLight(prefs: Prefs, halfWidth = 3, halfHeight = 4) {
  const limit = RESOLUTION.maxLiveDiscs;
  const geometry = new THREE.PlaneGeometry(2, 2);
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
        // The outer edge of each layer the fragment shader can draw, in chip radii, with
        // 0.01 to spare. Its thresholds mirror the fragment shader's; keep the two in step.
        float tier = shine.x;
        float reach = .92;                    // lacquer highlight, d < .91
        if (tier > .5) reach = 1.32;          // rim, d < 1.31
        if (tier >= 2.) reach = 2.17;         // kites, d < 2.162
        if (tier >= 6.) reach = 2.21;         // lens caustic, d < 2.20
        if (tier >= 7.) reach = 2.5;          // lens path and shards, d < 2.49
        if (tier >= 9.) reach = 2.6;          // half-twist strand, cut at d = 2.58
        if (heat > 0.) reach = max(reach, heat >= .42 ? 1.68 : 1.24);              // hot rim, d < 1.23
        if (shine.w > 0.) reach = max(reach, 1.32 + .69*shine.w); // fusion arcs
        p = position.xy * reach;
        finish = shine;
        ignition = heat;
        ink = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p,0.,1.);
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
        if (d > 2.58) discard;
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
          // Leave the milled bevel visible, even through a hot multiplier.
          float rim = 1. - smoothstep(0.022,0.115,abs(edge-1.19));
          if(rim>alpha) {
            colour = mix(ink*ink*3.,vec3(1.65),0.21*rim);
            alpha = rim*0.68;
          }
          if (tier > 1.5 && d > 1.14) {
            float a = atan(p.y,p.x);
            float t = clock;
            vec3 pearl = vec3(1.65,1.52,1.23);
            vec3 enamel = mix(ink * 2.0,pearl,0.12);
            // The inner conductor follows the chip through the flip. Keep the
            // exterior ornaments in the plane of the board, outside its face.
            float wire = 1.39 + 0.061*sin(9.*a-4.*t) + 0.042*cos(14.*a+5.*t);
            float arc = 1.-smoothstep(.026,.13,abs(d-wire));
            float glint = pow(max(0.,cos(3.*a-2.4*t)),4.);
            vec3 bandInk = mix(enamel,pearl,0.29+0.7*glint);
            float band = tier >= 3. ? arc * (.72+.27*glint) : 0.;
            if(tier >= 4.) {
              // A precessing brass orbit outside the chip, seen at an angle.
              float inclination=.46+.23*sin(t*.82);
              vec2 axis=vec2(cos(inclination),sin(inclination));
              float ellipse=length(vec2(dot(p,axis),1.72*dot(p,vec2(-axis.y,axis.x))));
              float orbitLine=1.-smoothstep(.02,.083,abs(ellipse-2.06));
              if (orbitLine>band) {
                bandInk=mix(vec3(1.2,.49,.085),pearl,glint);
                band=orbitLine*.86;
              }
            }
            {
              // Fold the polar angle into three sectors to cut orbiting kites
              // from two-tone brass. The diamonds rotate as a group.
              float orbit = a - t*1.8;
              float sector = mod(orbit + 1.0472,2.0944) - 1.0472;
              vec2 kite = vec2(d - 1.79, sector*1.79);
              float facets = 1.-smoothstep(.71,1.18,abs(kite.x)/.315+abs(kite.y)/.24);
              if (facets > band) {
                bandInk = mix(vec3(1.5,.66,.11),pearl,smoothstep(-.055,.055,kite.y));
                band = facets;
              }
            }
            if (tier >= 6.) {
              // A caustic at the inner edge of the screen-space lens.
              float edgeLight = 1.-smoothstep(.025,.16,abs(d-2.04));
              float lens = edgeLight*(.28+.62*pow(abs(sin(a+t)),5.));
              if (tier >= 7.) {
                float path = length(vec2(p.x,p.y*1.36));
                float u = 1.-smoothstep(.05,.2,abs(path-2.29));
                lens = max(lens, u * (.52 + .45*sin(2.*a-2.5*t)));
              }
              if (tier >= 8.) {
                // Offset alternating beveled shards. Small clear gaps keep the
                // silhouette legible over the base pegs.
                float phase = (a+.38*t)*1.90986;
                float sector = floor(phase);
                float x = fract(phase);
                float gap = smoothstep(.0,.10,min(x,1.-x));
                float shard = abs(d - 2.07 - .18*(x-.5) - .1*cos(2.618*sector));
                lens = gap*(1.-smoothstep(.06,.21,shard))*(.48+.51*x);
              }
              if (tier >= 9.) {
                // One half twist around the full circumference. The two edges
                // exchange places across the angular seam without a visible cut.
                float angle = .5*a - 1.3*t;
                float width = .39*cos(angle);
                float center = 1.94 + .14*sin(3.*t);
                float delta = d-center;
                float strand = 1.-smoothstep(.024,.13,abs(abs(delta)-abs(width)));
                float silk = .3*(1.-smoothstep(0.,.12,abs(delta)-abs(width)));
                float side = clamp(.5+delta*2.*sin(angle)*cos(angle),0.,1.);
                float flare=pow(abs(cos(5.*a-.91*t+.18*sin(3.*a+2.*t))),12.);
                float rays=flare*(1.-smoothstep(2.12,2.58,d))*smoothstep(1.15,1.67,d);
                lens = max(rays,max(silk, strand*(.62+.36*side)));
              }
              if (lens>band) {
                bandInk = mix(enamel, pearl, lens * .8);
                band = lens;
              }
            }
            if (band > alpha) {
              colour = bandInk;
              alpha = band;
            }
          }
        }
        // Keep the face, inlays and outer satellites in their original inks.
        if (ignition > 0. && edge > 0.75 && edge < 1.23) {
          float metal = 1. - smoothstep(0.045,0.15,abs(edge-0.975));
          if(tier > .5) metal *= 1. - smoothstep(.91,1.03,edge);
          vec3 hot = mix(vec3(0.72,0.26,0.055), vec3(2.2,0.30,0.012), smoothstep(0.1,0.45,ignition));
          hot = mix(hot, vec3(2.6,1.05,0.05), smoothstep(0.45,0.75,ignition));
          hot = mix(hot, vec3(3.1,2.8,1.95), smoothstep(0.73,1.,ignition));
          float glint = max(0., dot(axis,face));
          colour = mix(colour, hot + pow(glint,8.) * 0.42, metal);
          alpha = max(alpha, metal);
        }
        // A slotted brass escapement records multiplication independently of points.
        // Keep it inside the score satellites and outside the face.
        if (ignition >= .42 && d>1.24 && d<1.68) {
          float teeth=ignition>.83 ? 8. : 4.;
          float phase=atan(p.y,p.x)+clock*(.65+.95*ignition);
          float notch=smoothstep(-.12,.36,cos(teeth*phase));
          float band=1.-smoothstep(.027,.075,abs(d-1.55));
          float lip=1.-smoothstep(.01,.055,abs(d-1.31));
          float brass=band*notch*.8 + lip*.66*smoothstep(.72,.99,ignition);
          vec3 alloy=mix(vec3(1.8,.43,.035),vec3(2.,1.72,.89),ignition);
          colour=mix(colour,alloy,brass);
          alpha=max(alpha,brass);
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
  // Reflect a softened, offset crescent onto the *back* glass. This shares
  // the exact face, radius and position buffers with the front lacquer pass.
  const pool = new THREE.PlaneGeometry(2, 2);
  pool.setAttribute('shine', state);
  const reflections = new THREE.InstancedMesh(
    pool,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { bounds: { value: new THREE.Vector2(halfWidth, halfHeight) } },
      vertexShader: /* glsl */ `
      attribute vec4 shine;
      varying vec2 local;
      varying vec2 at;
      varying vec3 ink;
      varying float gain;
      void main(){
        ink=instanceColor;
        gain=min(1.,shine.x*.11);
        // A tier-0 chip reflects nothing: cull its quad instead of shading it.
        if(gain<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
        // Fit the square around the haze, the widest layer: a disc of radius
        // 2.3+1.35*gain about the crescent's centre. The glint lies inside it.
        local = vec2(.31,-.43) + position.xy*(2.31+1.35*gain);
        vec4 p=instanceMatrix*vec4(local,0.,1.);
        at=p.xy;
        p.z=.009;
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,
      fragmentShader: /* glsl */ `
      uniform vec2 bounds;
      varying vec2 local,at;
      varying vec3 ink;
      varying float gain;
      void main(){
        if(gain<=0.||any(greaterThan(abs(at),bounds)))discard;
        vec2 q=local-vec2(.31,-.43);
        float r=length(q);
        float haze=1.-smoothstep(.6,2.3+1.35*gain,r);
        float mirror=length(vec2(q.x+.21*q.y,q.y*1.32));
        float bevel=1.-smoothstep(.01,.27,abs(mirror-1.62));
        float glint=bevel*smoothstep(-.2,1.,q.x-q.y);
        float f=gain*(haze*.53+glint*.67);
        if(f<.012)discard;
        gl_FragColor=vec4(ink*1.8+vec3(.24*glint),min(f,.82));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
    limit,
  );
  reflections.name = 'Enamel reflected in glass';
  reflections.instanceMatrix = mesh.instanceMatrix;
  reflections.instanceColor = mesh.instanceColor;
  reflections.frustumCulled = false;
  reflections.renderOrder = 11;
  reflections.visible = false;
  reflections.count = 0;
  let lit = false;
  mesh.count = 0;
  mesh.visible = false;
  return {
    root,
    reflections,
    begin(dt: number) {
      lit = false;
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
      lit ||= tier > 0;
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
    flush(reflect = true) {
      reflections.count = reflect && lit && prefs.flashes && !prefs.reducedMotion ? mesh.count : 0;
      reflections.visible = reflections.count > 0;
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
