import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';

interface Pocket {
  centre: THREE.Vector3;
  lipY: number;
  light: number;
}

/** Each chamber has one light, including when siblings hit it together.
 * In this coordinate system 0 is always the mouth and 1 the brass stop. */
export function createBinPulses(width: number, pockets: readonly Pocket[], prefs: Prefs) {
  const geometry = new THREE.PlaneGeometry(1, 1.8);
  geometry.translate(0, 0.1, 0);
  const lights = new THREE.InstancedBufferAttribute(new Float32Array(pockets.length * 2), 2);
  geometry.setAttribute('beat', lights);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec2 beat;
      varying vec2 at;
      varying vec2 strike;
      varying vec3 ink;
      void main(){
        at=position.xy;
        strike=beat;
        ink=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 at,strike;
      varying vec3 ink;
      void main(){
        float age=strike.x;
        float x=abs(at.x)*2.;
        float y=at.y;
        float fade=1.-smoothstep(.24,.62,age);
        float travel=min(1.,age*(5.1+strike.y));
        // Two runners cross the chamber, meet on the sill and fan back out.
        float runner=1.-smoothstep(.01,.17,abs(x-.82));
        float head=1.-smoothstep(.01,.23,abs(y-travel));
        float trail=smoothstep(travel-.68,travel,y)*(1.-smoothstep(travel,travel+.08,y));
        float ribbon=runner*trail+head*(.38+.58*runner);
        float caught=smoothstep(.75,1.,travel);
        float stop=caught*smoothstep(.76,.98,y);
        float rebound=caught*(1.-smoothstep(.0,.13,abs(y-1.+max(0.,age-.16)*3.7)));
        float flare=smoothstep(-.8,.0,y)*(1.-smoothstep(-.04,.14,y));
        float flute=pow(.5+.5*cos(x*17.+y*1.75),4.)*max(0.,1.-x);
        float glow=flare*(.4+flute)*smoothstep(0.,.1,age)*(1.-smoothstep(.1,.36,age));
        glow*=1.-smoothstep(.55,1.,x-.24*y);
        float energy=max(max(ribbon,stop),max(glow,rebound*.4));
        float alpha=fade*energy*(.54+.34*strike.y)*(1.-smoothstep(.93,1.,x));
        if(alpha<.012)discard;
        vec3 colour=mix(ink*1.6,vec3(1.9,1.7,1.35),min(.84,head*runner+.57*stop));
        gl_FragColor=vec4(colour,min(.9,alpha));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.forceSinglePass = true;
  const root = new THREE.InstancedMesh(geometry, material, pockets.length);
  root.name = 'Catcher lights';
  root.frustumCulled = false;
  root.renderOrder = 14;
  root.visible = false;
  root.count = 0;
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  // Allocate instanceColor before the renderer first sees this shader: a colour buffer that
  // appears at the first pulse would rebuild it mid-drop.
  root.setColorAt(0, colour);
  const slots = pockets.map((bin) => ({ bin, age: 1, weight: 0 }));
  const clear = () => {
    root.visible = false;
    root.count = 0;
    for (const s of slots) s.age = 1;
  };
  return {
    root,
    clear,
    fire(bin: Pocket, weight: number) {
      if (!prefs.flashes || prefs.reducedMotion) return;
      const slot = slots.find((s) => s.bin === bin);
      if (!slot) return;
      slot.weight = Math.min(1.4, weight + (slot.age < 0.1 ? slot.weight * 0.35 : 0));
      slot.age = 0;
    },
    update(dt: number) {
      if (!prefs.flashes || prefs.reducedMotion) return clear();
      root.count = 0;
      for (const slot of slots) {
        if (slot.age >= 0.62) continue;
        slot.age += dt;
        if (slot.age >= 0.62) continue;
        const { centre, lipY, light } = slot.bin;
        const i = root.count++;
        matrix.makeScale(width, (centre.y - lipY) * 2, 1).setPosition(centre.x, lipY, 0.024);
        root.setMatrixAt(i, matrix);
        root.setColorAt(i, colour.setHex(light));
        lights.setXY(i, slot.age, slot.weight);
      }
      root.visible = root.count > 0;
      if (root.visible) {
        root.instanceMatrix.needsUpdate = true;
        root.instanceColor!.needsUpdate = true;
        lights.needsUpdate = true;
      }
    },
  };
}
