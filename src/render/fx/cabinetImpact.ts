import * as THREE from 'three';
import type { LedgerEvent } from '../../core/index.ts';
import type { CabinetView } from '../cabinetView.ts';
import type { Prefs } from '../prefs.ts';
import type { Stage } from '../stage.ts';
import {
  ACTIVE_PEG_LIMIT,
  createPegMechanisms,
  MECHANISM_INK,
  type Mechanism,
} from './pegMechanisms.ts';

export const IMPACT_LIFE = 0.84;
const SHADE = [0, 0, 0, 0.16, 0.23, 0.28, 0.36];
const GOLD = 0xffce6a;
interface Strike {
  kind: Mechanism | undefined;
  at: THREE.Vector3;
  tier: number;
  age: number;
  face: number;
  priority: number;
}
type Board = Pick<CabinetView, 'pegPosition' | 'binPosition'>;

/** A bounded pool of mechanical actions shares one light and one glass wash.
 * Keep the light in the scene at zero power when idle, including during warmup. */
export function createCabinetImpact(
  board: Board,
  radius: number,
  prefs: Prefs,
  seam: Pick<Stage['seam'], 'accent'>,
) {
  const root = new THREE.Group();
  root.name = 'Cabinet impact';
  const fittings = createPegMechanisms(radius);
  const lamp = new THREE.PointLight(GOLD, 0, 2.45, 1.6);
  const ink = { value: new THREE.Color() };
  const strike = { value: new THREE.Vector3() };
  const wash = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { ink, strike },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: /* glsl */ `
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: /* glsl */ `
      varying vec2 p;
      uniform vec3 ink;
      uniform vec3 strike;
      float line(float d,float width){return 1.-smoothstep(.25*width,width,abs(d));}
      void main(){
        float r=length(p);
        if(r>1.)discard;
        float t=strike.x;
        float tier=strike.y;
        float heat=strike.z;
        float travel=1.-(1.-t)*(1.-t);
        // Amber light on smoked glass with a narrow reflected bevel.
        float pool=pow(max(0.,1.-r),2.)*smoothstep(.05,.21,r);
        float edge=line(r-.29,.14)*smoothstep(-.22,.29,p.x-p.y);
        float a=(.34*pool+.11*edge)*heat;
        vec3 tint=ink*1.48;
        if(tier>=3.){
          float angle=atan(p.y,p.x);
          float reach=.14+.76*travel;
          float flash=1.-smoothstep(.38,.98,t);
          float spokes=pow(abs(cos(12.*angle)),22.);
          float ticks=spokes*line(r-reach,.094)*.6;
          float ring=line(r-reach,.018)+.43*line(r-reach+.042,.009);
          float glow=max(ring,ticks);
          if(tier>=4.){
            // Diamond cuts propagate outwards along twelve alternating rays.
            float tip=reach*(.79+.1*cos(angle*6.));
            float rays=pow(abs(sin(6.*angle)),15.)*line(r-tip,.13)*.8;
            glow=max(glow,rays);
          }
          if(tier>=6.){
            float star=pow(abs(cos(angle*4.-t*.52)),18.);
            glow=max(glow,star*line(r-.53*reach,.39)*smoothstep(.08,.16,r));
          }
          vec3 gold=mix(vec3(1.6,.53,.055),vec3(1.84,1.64,.94),spokes+.25);
          if(tier>=5.) {
            vec3 opal=.86+.68*cos(vec3(0.,2.1,4.2)+angle*3.+t*5.);
            gold=mix(gold,opal,tier>=6.?1.:.44);
          }
          glow*=smoothstep(.085,.205,r);
          if(glow*flash>a){
            tint=gold;
            a=glow*flash*.82;
          }
        }
        if(a<.008)discard;
        gl_FragColor=vec4(tint,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  wash.visible = false;
  wash.renderOrder = 24;
  root.add(lamp, wash, fittings.root);
  const slots: Strike[] = Array.from({ length: ACTIVE_PEG_LIMIT }, () => ({
    at: new THREE.Vector3(),
    kind: undefined,
    tier: 0,
    age: IMPACT_LIFE,
    face: 0,
    priority: 0,
  }));
  const clear = () => {
    for (const slot of slots) slot.age = IMPACT_LIFE;
    fittings.begin();
    fittings.end();
    lamp.intensity = 0;
    wash.visible = false;
    seam.accent(null);
  };
  function add(
    at: THREE.Vector3,
    kind: Mechanism | undefined,
    tier: number,
    age: number,
    face = 0,
  ) {
    if (!kind && !tier) return;
    const priority =
      tier * 4 + (kind === 'supernovaPeg' || kind === 'blackHole' ? 3 : kind ? 2 : 1);
    let slot = slots.find((s) => s.age < IMPACT_LIFE && s.at.equals(at));
    if (slot) {
      if (age > slot.age || (slot.age === age && slot.priority > priority)) return;
    } else {
      slot = slots.find((s) => s.age >= IMPACT_LIFE);
      if (!slot) {
        slot = slots.reduce((a, b) => (a.priority - a.age < b.priority - b.age ? a : b));
        if (slot.priority - slot.age > priority - age) return;
      }
    }
    slot.at.copy(at);
    slot.kind = kind;
    slot.age = age;
    slot.tier = tier;
    slot.face = face;
    slot.priority = priority;
  }
  function hit(event: LedgerEvent, tier: number, age = 0) {
    if (!prefs.flashes || prefs.reducedMotion || age >= IMPACT_LIFE) return;
    if (event.kind === 'gateFlip') {
      const at = board.pegPosition(event.pegId);
      const contact = slots.find((s) => s.age === age && s.at.equals(at));
      add(at, 'inverterGate', contact?.tier ?? 0, age, 1 - event.face);
      return;
    }
    if (event.kind === 'bin') {
      if (tier) add(board.binPosition(event.row, event.bin), undefined, tier, age);
      return;
    }
    if (event.kind === 'contact' && !event.passed) {
      const part = event.part;
      // A charge is not a detonation. A Quasar can fire a distant shell.
      const kind =
        part &&
        part !== 'inverterGate' &&
        part !== 'supernovaPeg' &&
        part !== 'quotientPeg' &&
        Object.hasOwn(MECHANISM_INK, part)
          ? (part as Mechanism)
          : undefined;
      if (kind || tier) add(board.pegPosition(event.pegId), kind, tier, age, event.face);
      for (const { pegId } of event.novaBursts ?? [])
        add(board.pegPosition(pegId), 'supernovaPeg', pegId === event.pegId ? tier : 0, age);
    }
    if ('quotientLinks' in event)
      for (const { target } of event.quotientLinks ?? [])
        add(board.pegPosition(target), 'quotientPeg', tier, age);
  }
  function update(dt: number) {
    if (!prefs.flashes || prefs.reducedMotion) return clear();
    fittings.begin();
    let strongest: Strike | undefined;
    for (const s of slots) {
      if (s.age >= IMPACT_LIFE) continue;
      s.age += dt;
      if (s.age >= IMPACT_LIFE) continue;
      const t = s.age / IMPACT_LIFE;
      if (s.kind) fittings.draw(s.kind, s.at, t, s.face);
      if (
        !strongest ||
        s.priority * (1 - t) > strongest.priority * (1 - strongest.age / IMPACT_LIFE)
      )
        strongest = s;
    }
    fittings.end();
    if (!strongest) {
      wash.visible = false;
      lamp.intensity = 0;
      seam.accent(null);
      return;
    }
    const { age, kind, tier, at } = strongest;
    const t = age / IMPACT_LIFE;
    const power =
      (0.68 + 0.32 * THREE.MathUtils.smoothstep(t, 0, 0.16)) *
      (1 - THREE.MathUtils.smoothstep(t, 0.18, 1));
    ink.value.setHex(kind ? MECHANISM_INK[kind] : GOLD);
    lamp.color.copy(ink.value);
    lamp.position.set(at.x, at.y, 0.59);
    lamp.distance = kind === 'supernovaPeg' ? 3.1 : 2.18 + tier * 0.32;
    lamp.intensity = power * ((kind === 'supernovaPeg' ? 1.56 : kind ? 0.94 : 0.45) + tier * 0.15);
    wash.visible = true;
    wash.position.set(at.x, at.y, 0.15);
    wash.scale.setScalar(0.94 + 0.23 * tier + (kind === 'supernovaPeg' ? 0.54 : 0));
    strike.value.set(t, tier, power);
    const dim = SHADE[tier] ?? 0;
    const shade = kind === 'supernovaPeg' ? Math.max(0.31, dim) : dim;
    const warp = kind === 'blackHole' ? 1 : tier === 6 ? -1.6 : tier === 5 ? -1 : 0;
    seam.accent(at, shade * power, warp * power, t);
  }
  return {
    root,
    hit,
    update,
    clear,
    landing(bin: { row: 'top' | 'bottom'; index: number }, tier: number, age: number) {
      add(board.binPosition(bin.row, bin.index), undefined, tier, age);
    },
  };
}
