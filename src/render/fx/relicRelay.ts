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
  const beam = createRelayBeam();
  let current: ContactLinks | undefined,
    age = 0,
    step = -1;
  const path: THREE.Vector3[] = [];
  const enabled = () => prefs.flashes && !prefs.reducedMotion && gallery.root.visible;
  function clear() {
    reader.clear();
    current = undefined;
    beam.mesh.visible = false;
    path.length = 0;
  }
  return {
    mesh: beam.mesh,
    clear,
    hit(event: LedgerEvent) {
      if (!enabled()) return;
      const link = reader.read(event);
      if (!link || link.cards.length < 2 || link === current) return;
      // One beam across the cabinet. A more valuable simultaneous chain wins.
      if (current && (age > 0 || Math.abs(current.gain) >= Math.abs(link.gain))) return;
      current = link;
      age = 0;
      step = -1;
      path.length = 0;
    },
    update(dt: number) {
      if (!current) return;
      if (!enabled()) return clear();
      const { cards, disc, peg: source, gain } = current;
      if (!path.length) {
        path.push(peg(source));
        for (const card of cards) {
          const frame = gallery.framePosition(card);
          if (!frame) {
            current = undefined;
            return;
          }
          path.push(frame);
        }
        path.push(new THREE.Vector3());
      }
      const at = chip(disc);
      if (!at) {
        beam.mesh.visible = false;
        current = undefined;
        return;
      }
      path[path.length - 1]!.copy(at);
      age += dt;
      const progress = Math.min(1, age / Math.min(1.2, 0.46 + 0.11 * cards.length));
      const arrived = Math.floor(progress * (cards.length + 1)) - 1;
      while (step < Math.min(arrived, cards.length - 1))
        gallery.pulse(cards[++step]!, undefined, 0xffcc66);
      beam.draw(path, progress, 0.029);
      if (progress >= 1) {
        if (gain && prefs.popups) pay(at, gain);
        current = undefined;
      }
    },
  };
}
