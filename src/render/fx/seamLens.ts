import * as THREE from 'three';
import type { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RESOLUTION, type Face } from '../../core/index.ts';
import type { Prefs } from '../prefs.ts';

/** Bend the glass near rail mouths and high-scoring chips in the existing final texture sample.
 * The projected centre follows the camera during the ride. DOM labels stay still. */
const LENS = /* glsl */ `
  uniform float aspect;
  uniform vec4 impact;
  uniform vec2 optics;
  // The black hole draws the annulus inward. A trillion-point strike sends
  // the opposite ripple out through the existing glass sample.
  vec2 impactGlass(vec2 uv,out float shade) {
    shade=1.;
    if (impact.w==0. && optics.x==0.) return uv;
    vec2 scale=vec2(aspect,1.)/impact.z;
    vec2 d=(uv-impact.xy)*scale;
    float r=length(d);
    shade-=impact.w*smoothstep(.72,2.5,r);
    if(optics.x==0. || r>2.4) return uv;
    float pull=smoothstep(.28,.58,r)*(1.-smoothstep(.58,1.56,r));
    float crest=1.-smoothstep(.0,.24,abs(r-.42-1.75*optics.y));
    vec2 twist=optics.x>0.?(.23*d+vec2(-d.y,d.x)*.11)*pull:.082*d*crest;
    return uv+twist*optics.x/scale;
  }
  uniform vec4 departure;
  uniform vec4 arrival;
  uniform vec4 magritte;

  uniform int powerCount;
  uniform vec4 powerGlass[${RESOLUTION.maxLiveDiscs}];
  // One texture fetch for the whole frame. Displace a narrow annulus, preserving
  // the enamel face and keeping the far field perfectly still.
  vec2 refractPower(vec2 uv) {
    if (powerCount == 0) return uv;
    vec2 scale = vec2(aspect,1.);
    vec2 strongest = vec2(0.);
    float weight = 0.;
    for (int i=0; i<${RESOLUTION.maxLiveDiscs}; ++i) {
      if (i >= powerCount) break;
      vec4 lens = powerGlass[i];
      vec2 d = (uv-lens.xy) * scale / lens.z;
      float r2 = dot(d,d);
      if (r2 < 1.69 || r2 > 8.41) continue;
      float r = sqrt(r2);
      float w = smoothstep(1.3,1.94,r)*(1.-smoothstep(1.94,2.9,r))*lens.w;
      if (w > weight) {
        weight = w;
        strongest = (vec2(-d.y,d.x)*.038-d*.12)*w*lens.z/scale;
      }
    }
    return uv+strongest;
  }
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
  const impact = makeMouth();
  const optics = { value: new THREE.Vector2() };
  const aspect = { value: 1 };
  const projected = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const power = Array.from({ length: RESOLUTION.maxLiveDiscs }, () => ({
    at: new THREE.Vector3(),
    data: new THREE.Vector4(),
    radius: 0,
  }));
  const powerCount = { value: 0 };
  Object.assign(pass.uniforms, {
    impact: { value: impact.data },
    optics,
    powerCount,
    powerGlass: { value: power.map((p) => p.data) },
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
      float shade;
      vec2 sampleAt=bend(refractPower(impactGlass(vUv,shade)),departure,1.,seamInk);
      sampleAt=bend(sampleAt,arrival,-1.,seamInk);
      sampleAt=bend(sampleAt,magritte,0.,seamInk);
      gl_FragColor=texture2D(tDiffuse,sampleAt);
      gl_FragColor.rgb=mix(gl_FragColor.rgb*shade,seamInk.rgb,seamInk.a);
    `,
    );
  let onPulse: ((at: THREE.Vector3, face: Face, leaving: boolean) => void) | null = null;
  const clear = () => {
    impact.data.w = optics.value.x = 0;
    exit.data.w = entry.data.w = twin.data.w = 0;
    follow = undefined;
    powerCount.value = 0;
  };
  function project(mouth: ReturnType<typeof makeMouth>, camera: THREE.Camera, dt: number) {
    const v = mouth.data;
    if (!v.w && !(mouth === impact && optics.value.x)) return;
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
    accent(at: THREE.Vector3 | null, dim = 0, warp = 0, phase = 0) {
      if (at) impact.at.copy(at);
      impact.data.w = dim;
      optics.value.set(warp, phase);
    },
    beginPower() {
      powerCount.value = 0;
    },
    addPower(position: THREE.Vector3, radius: number, tier: number) {
      if (tier < 6 || prefs.reducedMotion || !prefs.flashes) return;
      const slot = power[powerCount.value];
      if (!slot) return;
      slot.at.copy(position);
      slot.radius = radius;
      slot.data.w = tier >= 7 ? 1 : 0.38;
      powerCount.value++;
    },
    pulse(at: THREE.Vector3, face: Face, leaving: boolean) {
      if (prefs.reducedMotion || !prefs.flashes) return;
      onPulse?.(at, face, leaving);
      const mouth = leaving ? exit : entry;
      // Cap simultaneous exits and rapid rail loops at one impression per mouth.
      if (Math.abs(mouth.data.w) > 0.64) return;
      mouth.at.copy(at);
      mouth.data.w = face === 0 ? 1 : -1;
    },
    /** Hear each PLÖNK leave or arrive at a rail mouth, at the moment it is shown. */
    listen(hear: typeof onPulse) {
      onPulse = hear;
    },
    followTwin(position: () => THREE.Vector3 | null, face: Face) {
      if (prefs.reducedMotion || !prefs.flashes) return;
      follow = position;
      twin.data.w = face === 0 ? 1 : -1;
    },
    clear,
    update(camera: THREE.Camera, viewport: THREE.Vector2, dt: number) {
      if (
        !exit.data.w &&
        !entry.data.w &&
        !twin.data.w &&
        !powerCount.value &&
        !impact.data.w &&
        !optics.value.x
      )
        return;
      if (prefs.reducedMotion || !prefs.flashes) return clear();
      camera.updateMatrixWorld();
      aspect.value = viewport.x / viewport.y;
      for (let i = 0; i < powerCount.value; i++) {
        const { at, data, radius } = power[i]!;
        projected.copy(at).project(camera);
        offset.copy(at);
        offset.y += radius;
        offset.project(camera);
        data.set(
          projected.x * 0.5 + 0.5,
          projected.y * 0.5 + 0.5,
          Math.max(0.0001, Math.abs(offset.y - projected.y) * 0.5),
          data.w,
        );
      }
      project(impact, camera, 0);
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
