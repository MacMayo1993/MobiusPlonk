import * as THREE from 'three';
import type { LedgerEvent } from '../../core/index.ts';
import type { Prefs } from '../prefs.ts';
import { SCORE_INKS } from '../scoreTrace.ts';

const MODE = {
  link: 0,
  multiply: 1,
  repair: 2,
  reverse: 3,
  fork: 4,
  nova: 5,
  construction: 6,
} as const;
type Reaction = keyof typeof MODE;
const CAPACITY = 28;
const LIFETIME: Record<Reaction, number> = {
  link: 0.36,
  multiply: 0.49,
  repair: 0.49,
  reverse: 0.49,
  fork: 0.28,
  nova: 0.76,
  construction: 0.64,
};

/** The changing value must come from this hit, never the accumulated multiplier. */
export function multiplierInk(event: LedgerEvent): number | undefined {
  if (!('ops' in event)) return;
  if (
    (event.payoutFactor ?? 0) > 1000 ||
    event.ops.some((op) => op.kind === 'mulMult' && op.factorMilli > 1000)
  )
    return SCORE_INKS.factor;
  if (event.ops.some((op) => op.kind === 'addMult' && op.milli > 0)) return SCORE_INKS.mult;
}

// Short travelling pulses, fork branches and geometric impressions share one draw.
// The coordinates are local to the glass. Only a fork can track a moving endpoint.
export function createReactions(prefs: Prefs, positionOf: (id: number) => THREE.Vector3 | null) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const state = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3);
  geometry.setAttribute('reaction', state);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      attribute vec3 reaction;
      varying vec3 effect;
      varying vec2 point;
      varying vec3 ink;
      void main(){
        point = uv*2.-1.;
        effect = reaction;
        ink = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 effect;
      varying vec2 point;
      varying vec3 ink;
      float stroke(float d, float w){return 1.-smoothstep(w*.32,w,abs(d));}
      void main() {
        float mode = effect.x;
        float age = effect.y;
        float fade = 1.-smoothstep(.54,1.,age);
        float t = 1.-(1.-age)*(1.-age);
        float alpha = 0.;
        vec3 light = ink;
        vec3 pearl = vec3(1.7,1.55,1.26);
        if (mode < .5 || (mode > 3.5 && mode < 4.5)) {
          // Offset the bright core from the hairline so both are visible on pale glass.
          float x = .5+.5*point.x;
          float span = effect.z;
          float y = point.y - .36*sin(3.141593*x);
          float lead = mode > 3.5 ? 1. : min(1.,t*1.16);
          float distanceToHead = (x-lead)*span;
          float spark = stroke(abs(y)+abs(distanceToHead),.74);
          float tail = stroke(y,.19)*smoothstep(lead-.8,lead,x);
          float body = stroke(y,.32)*.34 + tail*.6;
          float edge = stroke(y+.19,.32)*.54;
          light = mix(ink*.09,ink*1.55, smoothstep(.1,.51,body));
          light = mix(light,pearl,spark);
          alpha = max(spark,max(body,edge)*(1.-smoothstep(lead,lead+.03,x)));
        } else {
          vec2 p = point;
          float r = length(p);
          if(r>1.) discard;
          vec2 q = abs(p);
          float octagon = max(max(q.x,q.y),.707107*(q.x+q.y));
          if(mode > 5.5) {
            // Compass arcs and a triangular construction drawn with three straightedges.
            float a=atan(p.y,p.x);
            float tri=cos(mod(a+1.0472,2.0944)-1.0472)*r;
            float lines=stroke(tri-.39,.024)*smoothstep(.0,.46,age);
            float arc=stroke(r-.78,.028)*smoothstep(.0,.07,t-(a+3.14159)/6.28318);
            float guide=stroke(r-.57,.022)*step(.0,sin(24.*a));
            alpha=max(max(arc,lines),guide*.62);
            light=mix(ink*1.6,pearl,lines);
          } else if(mode > 4.5) {
            float a=atan(p.y,p.x);
            float open=smoothstep(.15,.84,age);
            float radius=.46-.39*smoothstep(0.,.15,age)+.85*open;
            float blast=stroke(r-radius,.034)+.4*stroke(r-radius,.109);
            float rays=pow(abs(cos(a*9.+.2*sin(a*7.))),10.)*stroke(r-.73*radius,.3);
            alpha=min(1.,max(blast+.56*stroke(r-radius*.73,.025),rays));
            light=mix(ink*1.8,pearl,clamp(blast*.72+rays,0.,1.));
          } else if(mode < 1.5) {
            float reach = .32+.58*t;
            float ring = stroke(octagon-reach,.052);
            float echo = stroke(r-reach+.12,.041);
            float cross = stroke(q.x-q.y,.1)*stroke(r-reach,.2);
            alpha = max(max(ring,echo*.52),cross);
            light = mix(ink*1.4,pearl,cross);
          } else if(mode < 2.5) {
            // Close the broken arcs around a protected socket and stitch four
            // small crosses at its edges, leaving the hazard icon readable.
            float arc = stroke(r-(.87-.25*t),.074)*smoothstep(.32*(1.-t),.36,min(q.x,q.y));
            vec2 crossAt = vec2(max(q.x,q.y)-.71,min(q.x,q.y));
            float plus = stroke(min(abs(crossAt.x),crossAt.y),.066)*stroke(length(crossAt),.22);
            float a=atan(p.y,p.x);
            float cinder=stroke(r-.48-.42*t-.08*sin(7.*a),.063)
              *smoothstep(.32,.9,cos(a*13.))*(1.-t);
            alpha = max(cinder,max(arc,plus));
            light = mix(mix(ink*1.6,pearl,plus),vec3(1.4,.03,.02),cinder);
          } else {
            // An inward red drain turns outward in the refund ink.
            float give = smoothstep(.19,.48,age);
            float radius = .44+.44*abs(age-.33)/.67;
            float a = atan(p.y,p.x);
            float arc = stroke(r-radius,.082)*smoothstep(-.6,.18,cos(2.*a+radius*8.));
            float teeth = stroke(abs(max(q.x,q.y)-radius+(2.*give-1.)*min(q.x,q.y)),.06)
              * (1.-smoothstep(.08,.22,min(q.x,q.y)));
            alpha = max(arc,teeth);
            light = mix(vec3(1.4,.048,.08),ink*1.7,give);
          }
        }
        if (alpha<.015) discard;
        gl_FragColor = vec4(light,alpha*fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
  mesh.name = 'Peg reactions';
  mesh.frustumCulled = false;
  mesh.renderOrder = 39;
  const matrix = new THREE.Matrix4(),
    colour = new THREE.Color();
  mesh.setColorAt(0, colour);
  mesh.visible = false;
  mesh.count = 0;
  const slots = Array.from({ length: CAPACITY }, () => ({
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
    kind: 'link' as Reaction,
    ink: 0,
    age: 1,
    disc: -1,
  }));
  let next = 0;
  const clear = () => {
    for (const slot of slots) slot.age = 1;
    mesh.visible = false;
    mesh.count = 0;
  };
  return {
    mesh,
    clear,
    send(kind: Reaction, from: THREE.Vector3, ink: number, to = from, disc = -1) {
      if (!prefs.flashes || prefs.reducedMotion) return;
      // Coalesce simultaneous credits from the same peg, including Turnabout's
      // separate contact and gallery events.
      if (
        slots.some(
          (s) =>
            s.age < 0.2 &&
            s.kind === kind &&
            s.disc === disc &&
            s.from.equals(from) &&
            s.to.equals(to),
        )
      )
        return;
      const s = slots[next]!;
      next = (next + 1) % CAPACITY;
      s.from.copy(from);
      s.to.copy(to);
      s.kind = kind;
      s.ink = ink;
      s.disc = disc;
      s.age = 0;
    },
    update(dt: number) {
      if (!prefs.flashes || prefs.reducedMotion) return clear();
      mesh.count = 0;
      for (const s of slots) {
        if (s.age >= 1) continue;
        const { from, to, kind } = s;
        s.age += dt / LIFETIME[kind];
        if (s.age >= 1) continue;
        let span = 1;
        if (kind === 'fork' || kind === 'link') {
          if (kind === 'fork') {
            const tip = positionOf(s.disc);
            if (!tip || tip.distanceToSquared(from) > 1.44) {
              s.age = 1;
              continue;
            }
            to.copy(tip);
          }
          const dx = to.x - from.x,
            dy = to.y - from.y;
          const length = Math.hypot(dx, dy);
          if (length < 0.035) continue;
          span = length / 0.084;
          matrix.set(
            dx,
            (-2 * dy) / span,
            0,
            (from.x + to.x) / 2,
            dy,
            (2 * dx) / span,
            0,
            (from.y + to.y) / 2,
            0,
            0,
            1,
            0.19,
            0,
            0,
            0,
            1,
          );
        } else {
          const scale = kind === 'nova' ? 2.96 : kind === 'construction' ? 1.18 : 0.76;
          matrix.makeScale(scale, scale, 1).setPosition(from.x, from.y, 0.19);
        }
        const i = mesh.count++;
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, colour.setHex(s.ink));
        state.setXYZ(i, MODE[kind], s.age, span);
      }
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
        state.needsUpdate = true;
      }
    },
  };
}
