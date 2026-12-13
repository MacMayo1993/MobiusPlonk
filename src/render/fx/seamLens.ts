import * as THREE from 'three';
import type { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { Face } from '../../core/index.ts';
import type { Prefs } from '../prefs.ts';

/** Bend only the glass near the two mouths, in the existing final texture sample.
 * The projected centre follows the camera during the ride. DOM labels stay still. */
const LENS = /* glsl */ `
  uniform vec4 departure;
  uniform vec4 arrival;
  uniform vec4 magritte;
  uniform float aspect;
  vec2 bend(vec2 uv, vec4 mouth, float leaving, inout vec4 light) {
    if (mouth.w == 0.) return uv;
    vec2 scale = vec2(aspect,1.) / mouth.z;
    vec2 d = (uv-mouth.xy)*scale;
    float rr=dot(d,d);
    if (rr > 1.) return uv;
    float age = 1.-abs(mouth.w);
    float r=sqrt(rr);
    float radius=mix(0.17,0.94,age);
    float wave = 1.-smoothstep(0.,0.18,abs(r-radius));
    float edge = 1.-smoothstep(0.012,0.055,abs(r-radius));
    float fade = (1.-age)*(1.-smoothstep(0.78,1.,r));
    vec3 ink = mouth.w > 0. ? vec3(0.13,0.57,1.0) : vec3(1.,0.22,0.09);
    // A fading impression of the departing die, with the matching dot or bars.
    if (leaving > 0.) {
      float impression = 1.-smoothstep(0.21,0.27,r);
      float mark = mouth.w > 0. ? r-0.055 :
        max(abs(abs(d.x)-0.053)-0.021,abs(d.y)-0.10);
      float printInk = 1.-smoothstep(0.,0.02,mark);
      light = vec4(mix(ink*0.42,vec3(1.3),printInk),impression*fade);
    }
    float opacity = (edge*0.78 + wave*0.20)*fade;
    if (opacity>light.a) light=vec4(ink*1.35,opacity);
    return uv + (leaving*vec2(-d.y,d.x)*0.12 + d*0.15)*wave*fade/scale;
  }
`;

export function createSeamLens(pass: OutputPass, prefs: Prefs) {
  const makeMouth = () => ({ at: new THREE.Vector3(), data: new THREE.Vector4(0, 0, 1, 0) });
  const exit = makeMouth(),
    entry = makeMouth(),
    twin = makeMouth();
  let follow: (() => THREE.Vector3 | null) | undefined;
  const aspect = { value: 1 };
  const projected = new THREE.Vector3();
  const offset = new THREE.Vector3();
  Object.assign(pass.uniforms, {
    departure: { value: exit.data },
    arrival: { value: entry.data },
    magritte: { value: twin.data },
    aspect,
  });
  pass.material.fragmentShader = pass.material.fragmentShader
    .replace('void main() {', LENS + '\nvoid main() {')
    .replace(
      'gl_FragColor = texture2D( tDiffuse, vUv );',
      `
      vec4 seamInk=vec4(0.);
      vec2 sampleAt=bend(vUv,departure,1.,seamInk);
      sampleAt=bend(sampleAt,arrival,-1.,seamInk);
      sampleAt=bend(sampleAt,magritte,0.,seamInk);
      gl_FragColor=texture2D(tDiffuse,sampleAt);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,seamInk.rgb,seamInk.a);
    `,
    );
  const clear = () => {
    exit.data.w = entry.data.w = twin.data.w = 0;
    follow = undefined;
  };
  function project(mouth: ReturnType<typeof makeMouth>, camera: THREE.Camera, dt: number) {
    const v = mouth.data;
    if (!v.w) return;
    projected.copy(mouth.at).project(camera);
    offset.copy(mouth.at);
    offset.y += 0.63;
    offset.project(camera);
    v.set(
      projected.x * 0.5 + 0.5,
      projected.y * 0.5 + 0.5,
      Math.max(0.001, Math.abs(offset.y - projected.y) * 0.5),
      Math.sign(v.w) * Math.max(0, Math.abs(v.w) - dt / (mouth === twin ? 0.36 : 0.42)),
    );
  }
  return {
    pulse(at: THREE.Vector3, face: Face, leaving: boolean) {
      if (prefs.reducedMotion || !prefs.flashes) return;
      const mouth = leaving ? exit : entry;
      // Cap simultaneous exits and rapid rail loops at one impression per mouth.
      if (Math.abs(mouth.data.w) > 0.64) return;
      mouth.at.copy(at);
      mouth.data.w = face === 0 ? 1 : -1;
    },
    followTwin(position: () => THREE.Vector3 | null, face: Face) {
      if (prefs.reducedMotion || !prefs.flashes) return;
      follow = position;
      twin.data.w = face === 0 ? 1 : -1;
    },
    clear,
    update(camera: THREE.Camera, viewport: THREE.Vector2, dt: number) {
      if (!exit.data.w && !entry.data.w && !twin.data.w) return;
      if (prefs.reducedMotion || !prefs.flashes) return clear();
      camera.updateMatrixWorld();
      aspect.value = viewport.x / viewport.y;
      project(exit, camera, dt);
      project(entry, camera, dt);
      if (follow) {
        const position = follow();
        if (position) {
          twin.at.copy(position);
          project(twin, camera, dt);
        } else twin.data.w = 0;
        if (!twin.data.w) follow = undefined;
      }
    },
  };
}
