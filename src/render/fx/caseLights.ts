import * as THREE from 'three';
import type { BinRow } from '../../core/index.ts';
import type { Prefs } from '../prefs.ts';

/** One response to the settled, signed drop. The high tiers are intentionally
 * sparse so an ordinary late-game million doesn't light the entire peg field. */
export function payoutTier(net: number) {
  if (net >= 1e12) return 4;
  if (net >= 1e9) return 3;
  if (net >= 1e8) return 2;
  if (net >= 1e6) return 1;
  return 0;
}

const finishes = [0x000000, 0xffbd51, 0x75e7ff, 0xc2a5ff, 0xffe5a1];
const duration = 0.86;

/** Four mitred strips. The UV runs clockwise in world units, starting at
 * bottom left. The facets meet at shared corner vertices on each strip. */
function bevel(width: number, height: number) {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ] as const;
  const distance = [0, width, width + height, 2 * width + height, 2 * (width + height)];
  // Dark gasket, polished slope, narrow silver arris, translucent inner edge.
  const profile = [
    [0, 0],
    [0.014, 0.008],
    [0.047, 0.036],
    [0.065, 0.04],
    [0.088, 0.04],
  ] as const;
  for (let i = 0; i < corners.length; i++) {
    const [x, y] = corners[i]!;
    for (const [j, [inset, z]] of profile.entries()) {
      const k = positions.length / 3;
      positions.push(x * (width / 2 - inset), y * (height / 2 - inset), z);
      uv.push(distance[i]!, inset / 0.088);
      if (i && j) {
        const a = k - profile.length;
        indices.push(a - 1, k - 1, k, a - 1, k, a);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return geometry;
}

/** The edge and the peg impressions share a single non-looping clock.
 * No new hits go through the director or the scoring ledger. */
export function createCaseLights(
  width: number,
  height: number,
  pegs: readonly THREE.Vector3[],
  prefs: Prefs,
) {
  const perimeter = 2 * (width + height);
  const phase = { value: 1 },
    tier = { value: 0 },
    source = { value: 0 };
  const ink = { value: new THREE.Color() },
    enamel = { value: new THREE.Color(0x96c5da) };
  const rim = new THREE.Mesh(
    bevel(width, height),
    new THREE.ShaderMaterial({
      uniforms: { phase, tier, source, ink, enamel, perimeter: { value: perimeter } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
      varying vec2 edge;
      varying float glint;
      void main(){
        edge=uv;
        vec4 p = modelViewMatrix*vec4(position,1.);
        glint = dot(normalize(-p.xyz),vec3(.83,.51,.0));
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: /* glsl */ `
      varying vec2 edge;
      varying float glint;
      uniform float phase,tier,source,perimeter;
      uniform vec3 ink,enamel;
      void main(){
        float d=edge.y;
        float x=edge.x+glint*4.;
        float shine=.5+.5*cos(1.64*x+.56*cos(3.25*x));
        float silver=1.-smoothstep(.035,.18,abs(d-.57));
        float lip = 1.-smoothstep(.0,.19,abs(d-.18));
        vec3 colour=mix(vec3(.008,.013,.028),enamel*.48,shine*.7+lip*.3);
        colour=mix(colour,vec3(1.14,1.3,1.38),silver*(.47+.47*shine));
        float opacity=(.77+.21*silver)*(1.-smoothstep(.68,1.,d));
        if(phase<1.){
          float a=abs(edge.x-source);
          float dist=min(a,perimeter-a)/(perimeter*.5);
          float front = phase*1.42-dist;
          float ray=smoothstep(-.06,.01,front)*(1.-smoothstep(.01,.27,front));
          float halo=smoothstep(-.16,.04,front)*(1.-smoothstep(.04,.6,front));
          float echo=tier>=3.?1.-smoothstep(.0,.055,abs(front-.19)):0.;
          float pulse=(.64+.09*tier)*max(ray,echo*.74)*(1.-smoothstep(.72,1.,phase));
          colour+=ink*(pulse*2.4+halo*.54)+vec3(silver*pulse*1.45);
          opacity=max(opacity,pulse*.95);
        }
        gl_FragColor=vec4(colour,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  rim.name = 'Inside glass bevel';
  rim.renderOrder = 41;
  const geometry = new THREE.PlaneGeometry(1, 1);
  const stamp = new THREE.InstancedBufferAttribute(new Float32Array(pegs.length * 3), 3);
  geometry.setAttribute('stamp', stamp);
  const marks = new THREE.InstancedMesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { phase, ink },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: /* glsl */ `
      attribute vec3 stamp;
      varying vec2 p;
      varying float delay;
      void main(){
        p=uv*2.-1.;
        delay=stamp.z;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(stamp.xy+position.xy*.64,.18,1.);
      }`,
      fragmentShader: /* glsl */ `
      uniform float phase;
      uniform vec3 ink;
      varying vec2 p;
      varying float delay;
      void main(){
        float t=(phase-delay)*2.1;
        if(t<0.||t>1.)discard;
        float r=length(p);
        float f=smoothstep(.0,.13,t)*(1.-smoothstep(.16,1.,t));
        float rim=1.-smoothstep(.02,.115,abs(r-(.56+.19*t)));
        float bloom=1.-smoothstep(.0,.36,abs(r-.53));
        float spark=1.-smoothstep(.0,.21,length(p-vec2(-.4,.46)));
        float alpha=f*(.32*bloom+.56*rim+spark*.82);
        if(alpha<.01) discard;
        gl_FragColor=vec4(ink*(1.5+.6*rim)+vec3(spark),min(.95,alpha));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
    pegs.length,
  );
  marks.name = 'Payout impressions';
  marks.visible = false;
  marks.count = 0;
  marks.frustumCulled = false;
  marks.renderOrder = 37;
  const touched = new Set<number>();
  let lastX = 0,
    lastRow: BinRow = 'bottom';
  function clear() {
    phase.value = 1;
    marks.visible = false;
    marks.count = 0;
    touched.clear();
    lastX = 0;
    lastRow = 'bottom';
  }
  let lapping = false;
  return {
    rim,
    marks,
    clear,
    tint(colour: string) {
      enamel.value.set(colour);
    },
    touch(id: number) {
      if (pegs[id]) touched.add(id);
    },
    catchAt(row: BinRow, x: number) {
      lastRow = row;
      lastX = x;
    },
    /** The round goal is met mid-flight: one gold lap of the case. The landing still gets its own. */
    goal() {
      if (!prefs.flashes || prefs.reducedMotion) return;
      lapping = true;
      tier.value = 4;
      ink.value.setHex(finishes[4]!);
      source.value = width * 1.5 + height;
      phase.value = 0;
      marks.count = 0;
      marks.visible = false;
    },
    pay(net: number) {
      lapping = false;
      const level = payoutTier(net);
      if (!level || !prefs.flashes || prefs.reducedMotion) return clear();
      tier.value = level;
      ink.value.setHex(finishes[level]!);
      source.value = lastRow === 'bottom' ? width / 2 + lastX : width * 1.5 + height - lastX;
      phase.value = 0;
      marks.count = 0;
      if (level >= 3) {
        for (const id of touched) {
          const pos = pegs[id]!;
          // Sweep in order of first physical contact, with a strict time budget.
          const i = marks.count++;
          stamp.setXYZ(i, pos.x, pos.y, 0.04 + (0.4 * i) / Math.max(1, touched.size - 1));
        }
        stamp.needsUpdate = true;
      }
      marks.visible = marks.count > 0;
      touched.clear();
    },
    update(dt: number) {
      if (phase.value >= 1) return;
      phase.value += dt / duration;
      if (phase.value < 1 && !prefs.reducedMotion && prefs.flashes) return;
      // The drop is still in flight after the goal lap, so keep the pegs it has touched.
      if (!lapping) return clear();
      lapping = false;
      phase.value = 1;
    },
  };
}
