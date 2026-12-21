import * as THREE from 'three';
import type { Cabinet, BinRow } from '../../core/index.ts';
import type { CabinetFrame } from '../coords.ts';
import type { CabinetView } from '../cabinetView.ts';
import type { Prefs } from '../prefs.ts';

export const LANDING_MILESTONE = 1e6;

/** A single stamped impression stays on the actual catcher while the number
 * flies to the counter. Both the medal and metal channels use elapsed time. */
export function createLandingSeal(
  cab: Cabinet,
  frame: CabinetFrame,
  view: Pick<CabinetView, 'binPosition'>,
  prefs: Prefs,
) {
  const width = frame.len(cab.railRight - cab.railLeft);
  const pitch = width / cab.bins.length;
  const socket = { value: new THREE.Vector4() };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, pitch * 1.8),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { socket, slots: { value: cab.bins.length } },
      vertexShader: `
      varying vec2 p;
      uniform float slots;
      void main(){
        p=(uv-.5)*vec2(slots,1.8);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 p;
      uniform vec4 socket;
      float bevel(float d,float w){return 1.-smoothstep(.2*w,w,abs(d));}
      void main(){
        float t=socket.y;
        float record=socket.z;
        vec2 q=vec2(p.x-socket.x,p.y*socket.w);
        float r=length(q);
        float a=atan(q.y,q.x);
        float lane=abs(q.y+.47);
        float dash=abs(fract(q.x*5.)-.5);
        float travel=abs(q.x)+.21;
        float pulse=bevel(travel-t*10.,1.35);
        float track=bevel(lane-.032,.013)+.52*bevel(lane,.015);
        float gold=(.71*track+bevel(lane,.05)*bevel(dash,.15))*(.75+pulse);
        float glare=bevel(lane,.065)*pulse;
        float raise=smoothstep(.0,.19,t);
        float rim=.26+.14*raise;
        float arc=bevel(r-rim,.018)+.48*bevel(r-rim+.046,.01);
        float head=pow(max(0.,cos(a-14.*t)),6.)*bevel(r-rim,.065);
        float marks=pow(abs(cos(16.*a)),8.)*bevel(r-rim+.026,.027);
        float fire=(1.-smoothstep(.0,.63,r))*(1.-smoothstep(.08,.6,t));
        // Stamp the outer edge. The PLONK remains legible in the middle.
        float seal=0., bronze=0.;
        if(record>.5){
          vec2 stamp=vec2(q.x,(q.y+.47)*socket.w);
          float rho=length(stamp), theta=atan(stamp.y,stamp.x);
          float star=.076+.027*cos(5.*(theta-1.5708));
          float reveal=smoothstep(.18,.36,t);
          bronze=(1.-smoothstep(.125,.15,rho))*reveal;
          seal=(bevel(rho-.124,.017)+1.-smoothstep(star-.009,star,rho))*reveal;
          gold*=1.-bronze;
        }
        float shine=max(glare,head);
        float end=mix(.95,1.85,record);
        float fade=1.-smoothstep(end-.38,end,t);
        float opacity=max(gold+glare,max(bronze,max(fire,arc+marks+seal+head)))*fade;
        if(opacity<.008)discard;
        vec3 ink=mix(vec3(1.,.49,.055),vec3(1.4,1.16,.59),clamp(shine+arc*.5+seal,0.,1.));
        ink=mix(ink,vec3(.085,.032,.01),bronze*(1.-clamp(seal,0.,1.)));
        gl_FragColor=vec4(ink,clamp(opacity,0.,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  mesh.name = 'Engraved catcher';
  mesh.visible = false;
  // Draw above the airborne chip's orbit and below the HUD.
  const root = new THREE.Group();
  root.renderOrder = 60;
  root.add(mesh);
  let age = 0;
  const clear = () => {
    mesh.visible = false;
  };
  function show(row: BinRow, bin: number, record: boolean, elapsed = 0) {
    age = elapsed;
    if (!prefs.flashes || prefs.reducedMotion || age < 0 || age >= (record ? 1.85 : 0.95))
      return clear();
    const at = view.binPosition(row, bin);
    mesh.position.set(0, at.y, 0.21);
    socket.value.set(at.x / pitch, age, Number(record), row === 'top' ? -1 : 1);
    mesh.visible = true;
  }
  return {
    root,
    mesh,
    clear,
    show,
    update(dt: number) {
      if (!mesh.visible) return;
      age += dt;
      socket.value.y = age;
      if (age >= (socket.value.z ? 1.85 : 0.95) || prefs.reducedMotion || !prefs.flashes) clear();
    },
  };
}
