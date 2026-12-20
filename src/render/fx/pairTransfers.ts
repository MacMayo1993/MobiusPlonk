import * as THREE from 'three';
import { PAIR_RULES, type LedgerEvent, type PegPair, type Synergy } from '../../core/index.ts';
import type { Prefs } from '../prefs.ts';

/** Follow the trigger recorded in the ledger. A Quasar can fire from a third
 * socket, and a Slingshot can bounce off either anchor of the same band. */
export function pairSignals(
  event: LedgerEvent,
  pairs: ReadonlyMap<number, PegPair>,
  send: (source: number, destination: number, effect: Synergy, charge: boolean) => void,
) {
  if (event.kind === 'contact') {
    if (event.quasarCharges)
      for (const charge of event.quasarCharges) {
        // On detonation the burst below owns the light.
        if (!charge.amount) continue;
        const pair = pairs.get(charge.pegId);
        if (pair?.effect === 'quasar') send(pair.b, pair.a, pair.effect, true);
      }
    if (event.synergy === 'quasar') {
      for (const burst of event.novaBursts ?? []) {
        const pair = pairs.get(burst.pegId);
        if (pair?.effect === 'quasar') send(pair.b, pair.a, pair.effect, false);
      }
      return;
    }
  }
  if (event.kind === 'fling' && event.spring) {
    const pair = pairs.get(event.pegId);
    if (pair?.effect === 'slingshot') send(pair.b, pair.a, pair.effect, false);
    return;
  }
  if (event.kind !== 'bandBounce' && event.kind !== 'contact' && event.kind !== 'transfer') return;
  if (!event.synergy) return;
  const pair =
    pairs.get(event.pegId) ??
    (event.kind === 'bandBounce' ? pairs.get(event.partnerPegId) : undefined);
  if (!pair || pair.effect !== event.synergy) return;
  const reverse = pair.effect === 'hall' && event.pegId === pair.b;
  send(reverse ? pair.b : pair.a, reverse ? pair.a : pair.b, pair.effect, false);
}

/** One short illuminated section of the wire per active pair. The beam sits
 * under the crowns, so it enters the socket without crossing its engraving. */
export function createPairTransfers(positions: readonly THREE.Vector3[], prefs: Prefs) {
  const byPeg = new Map<number, PegPair>();
  const capacity = Math.max(1, Math.floor(positions.length / 2));
  const geometry = new THREE.PlaneGeometry(1, 1);
  const state = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  geometry.setAttribute('travel', state);
  const metal = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 travel;
      varying vec2 pos;
      varying vec3 tint;
      varying vec3 stepInfo;
      void main(){
        pos=uv;
        stepInfo=travel;
        tint=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 pos;
      varying vec3 tint;
      varying vec3 stepInfo;
      void main() {
        float along=pos.x, edge=abs(pos.y-.5)*2.;
        float distanceToHead=along-stepInfo.x;
        float core=1.-smoothstep(.04,.17,edge);
        float halo=1.-smoothstep(0.,1.,edge);
        float tip=1.-smoothstep(.04,.98,length(vec2(distanceToHead*9.,edge)));
        float tail=smoothstep(-.48,0.,distanceToHead)*(1.-smoothstep(.01,.16,distanceToHead));
        float glint=mix(1.,tail,stepInfo.z);
        float level=max(tip*stepInfo.z,core*(.43+.57*glint)+halo*.63*glint);
        vec3 ink=mix(tint*1.8,vec3(2.,1.85,1.42),max(tip*stepInfo.z,.35*core*glint));
        gl_FragColor=vec4(ink,min(1.,level)*stepInfo.y);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, metal, capacity);
  mesh.name = 'Peg pair transfers';
  mesh.renderOrder = 14;
  mesh.frustumCulled = false;
  const colour = new THREE.Color();
  mesh.setColorAt(0, colour);
  mesh.visible = false;
  mesh.count = 0;
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  interface Signal {
    age: number;
    effect: Synergy;
    source: number;
    destination: number;
    charge: boolean;
  }
  const active = new Map<number, Signal>();
  function reset() {
    active.clear();
    mesh.visible = false;
    mesh.count = 0;
  }
  function send(source: number, destination: number, effect: Synergy, charge: boolean) {
    const pair = byPeg.get(source)!;
    const current = active.get(pair.a);
    if (current && (charge || (!current.charge && current.age < 0.09))) return;
    active.set(pair.a, { age: 0, effect, source, destination, charge });
  }
  /** One lit link per call; hoisted so a frame's walk over the links allocates nothing. */
  let frameDt = 0;
  function drawSignal(signal: Signal, id: number): void {
    const { source, destination, charge } = signal;
    const age = signal.age / (charge ? 0.25 : 0.36);
    if (age >= 1) {
      active.delete(id);
      return;
    }
    const a = positions[source]!,
      b = positions[destination]!;
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const n = mesh.count++;
    matrix.makeRotationZ(Math.atan2(dy, dx));
    matrix.scale(scale.set(Math.hypot(dx, dy), charge ? 0.112 : 0.164, 1));
    matrix.setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, 0.087);
    mesh.setMatrixAt(n, matrix);
    mesh.setColorAt(n, colour.setHex(PAIR_RULES[signal.effect].color));
    const intensity = (charge ? 0.65 : 1) * (prefs.flashes ? 1 : 0.64) * Math.min(1, (1 - age) * 4);
    state.setXYZ(n, 0.18 + 0.65 * Math.min(1, age * 1.35), intensity, prefs.reducedMotion ? 0 : 1);
    signal.age += frameDt;
  }
  return {
    mesh,
    reset,
    set(pairs: readonly PegPair[]) {
      reset();
      byPeg.clear();
      for (const pair of pairs) {
        byPeg.set(pair.a, pair);
        byPeg.set(pair.b, pair);
      }
    },
    read(e: LedgerEvent) {
      if (byPeg.size) pairSignals(e, byPeg, send);
    },
    update(dt: number) {
      if (!active.size) return;
      mesh.count = 0;
      frameDt = dt;
      active.forEach(drawSignal);
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
        state.needsUpdate = true;
      }
    },
  };
}
