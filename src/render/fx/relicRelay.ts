import * as THREE from 'three';
import { contactReader, type ContactLinks } from '../contactLinks.ts';
import type { GalleryVitrine } from '../galleryVitrine.ts';
import type { Prefs } from '../prefs.ts';
import type { LedgerEvent } from '../../core/index.ts';

/** A single travelling line, shared between the real gallery and the small
 * shelf of activated relics in replay. Sample the curve at a fixed cost. */
export function createRelayBeam() {
  const mesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    }),
    48,
  );
  mesh.name = 'Relic relay';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 44;
  const pen = new THREE.Object3D(),
    ink = new THREE.Color(),
    d = new THREE.Vector3();
  mesh.setColorAt(0, ink);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  function draw(path: readonly THREE.Vector3[], progress: number, unit: number) {
    mesh.visible = false;
    if (path.length < 3 || progress < 0 || progress >= 1) return;
    const legs = path.length - 1;
    const distance = progress * legs;
    const fade = Math.min(1, (1 - progress) * 9);
    mesh.count = 0;
    for (let i = 0; i < 48; i++) {
      const u = distance - i / 52;
      if (u < 0) break;
      const k = Math.floor(u),
        f = u - k;
      const a = path[k]!,
        b = path[k + 1]!;
      d.subVectors(b, a);
      const span = d.length();
      const bow = Math.min(span * 0.15, unit * 8) * (k % 2 === 0 ? 1 : -1);
      const angle = Math.atan2(d.y, d.x);
      const off = Math.sin(f * Math.PI) * bow;
      pen.position.lerpVectors(a, b, f);
      pen.position.x -= Math.sin(angle) * off;
      pen.position.y += Math.cos(angle) * off;
      pen.rotation.z = angle + Math.atan2(bow * Math.PI * Math.cos(f * Math.PI), span);
      const width = unit * fade * (i === 0 ? 1.8 : 0.62 * (1 - i / 48));
      pen.scale.set(i === 0 ? 2 * width : Math.max(width, span / 48), width, width);
      pen.updateMatrix();
      mesh.setMatrixAt(i, pen.matrix);
      ink
        .setHex(!i ? 0xfffee4 : k === legs - 1 ? 0x7dffe8 : 0xffc663)
        .multiplyScalar(fade * (1 - i / 48));
      mesh.setColorAt(i, ink);
      mesh.count++;
    }
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  }
  return { mesh, draw };
}

export function liveRelay(
  prefs: Prefs,
  gallery: Pick<GalleryVitrine, 'framePosition' | 'root' | 'pulse'>,
  peg: (id: number) => THREE.Vector3,
  chip: (id: number) => THREE.Vector3 | null,
  pay: (at: THREE.Vector3, gain: number) => void,
) {
  const reader = contactReader();
  // Wait until the ledger has filled in this frame's contacts before choosing a
  // lead. A second, finer line follows another chip without covering the lead.
  const mesh = new THREE.Group();
  mesh.name = 'Relic relays';
  mesh.visible = false;
  const lanes = [0, 1].map((i) => {
    const beam = createRelayBeam();
    mesh.add(beam.mesh);
    beam.mesh.material.opacity = i === 0 ? 1 : 0.66;
    return {
      beam,
      age: 0,
      step: -1,
      link: undefined as ContactLinks | undefined,
      path: [] as THREE.Vector3[],
    };
  });
  type Lane = (typeof lanes)[number];
  const pending: ContactLinks[] = [];
  const enabled = () => prefs.flashes && !prefs.reducedMotion && gallery.root.visible;
  function retire(lane: Lane) {
    lane.link = undefined;
    lane.beam.mesh.visible = false;
    lane.path.length = 0;
  }
  function clear() {
    reader.clear();
    pending.length = 0;
    for (const lane of lanes) retire(lane);
    mesh.visible = false;
  }
  function start(lane: Lane, link: ContactLinks, delay: number) {
    lane.path.push(peg(link.peg));
    for (const card of link.cards) {
      const frame = gallery.framePosition(card);
      if (!frame) {
        retire(lane);
        return false;
      }
      lane.path.push(frame);
    }
    lane.path.push(new THREE.Vector3());
    lane.link = link;
    lane.age = -delay;
    lane.step = -1;
    return true;
  }
  function advance(lane: Lane, dt: number) {
    if (!lane.link) return;
    const { cards, disc, gain } = lane.link;
    const at = chip(disc);
    if (!at) return retire(lane);
    lane.age += dt;
    if (lane.age <= 0) return;
    lane.path[lane.path.length - 1]!.copy(at);
    const progress = Math.min(1, lane.age / Math.min(0.78, 0.19 + 0.095 * cards.length));
    const arrived = Math.floor(progress * (cards.length + 1));
    while (lane.step + 1 < Math.min(arrived, cards.length))
      gallery.pulse(cards[++lane.step]!, undefined, lane === lanes[0] ? 0xffd879 : 0x85eada);
    lane.beam.draw(lane.path, progress, lane === lanes[0] ? 0.028 : 0.019);
    if (progress >= 1) {
      if (gain && prefs.popups) pay(at, gain);
      retire(lane);
    }
  }
  return {
    mesh,
    clear,
    hit(event: LedgerEvent) {
      if (!enabled()) return;
      const link = reader.read(event);
      if (
        !link ||
        link.cards.length < 2 ||
        pending.includes(link) ||
        lanes.some((l) => l.link === link)
      )
        return;
      // Collapse a burst of contacts into the strongest one per chip.
      const k = pending.findIndex((p) => p.disc === link.disc);
      if (k < 0) pending.push(link);
      else if (Math.abs(link.gain) >= Math.abs(pending[k]!.gain)) pending[k] = link;
    },
    update(dt: number) {
      if (!enabled()) {
        if (pending.length || lanes.some((l) => l.link)) clear();
        return;
      }
      if (pending.length > 1) pending.sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain));
      for (const link of pending) {
        const free = lanes.find((l) => !l.link);
        if (
          free &&
          !lanes.some((l) => l.link?.disc === link.disc) &&
          start(free, link, free === lanes[0] ? 0 : 0.062)
        )
          continue;
        // Never queue old strikes for a chip which may already have landed.
        // A short acknowledgement on the last card leaves the score visible.
        gallery.pulse(link.cards[link.cards.length - 1]!, undefined, 0x87cece);
      }
      pending.length = 0;
      for (const lane of lanes) advance(lane, dt);
      mesh.visible = lanes.some((lane) => lane.beam.mesh.visible);
    },
  };
}
