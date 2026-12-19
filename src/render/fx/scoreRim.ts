import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { POWER_STEPS } from './plonkLight.ts';

// Each die fits inside the existing dark steel edge. The printed face, relic trim
// and collision radius stay independent of the score. The cuts go through both sides.
const dies = [
  // raised ribs, metal, inlay
  [4, 0xf3a475, 0xffe9c0],
  [6, 0xffc460, 0xfff6db],
  [8, 0xffac32, 0xfffcde],
  [4, 0xffd36a, 0x25d7b2],
  [6, 0xffd36a, 0x37c9f8],
  [8, 0xffdc84, 0xbc82ff],
  [6, 0xd1edff, 0xffaf24],
  [8, 0xeeefff, 0x6becff],
  [12, 0xfff3cf, 0xffb43c],
] as const;

/** Prepare the nine shared rims once. Use the existing flight draw, including
 * its special depth mapping. Only switch mesh references when a threshold changes. */
export function scoreRims(radius: number, tube: number) {
  return POWER_STEPS.map((_, tier) => {
    const [ribs, metal, stone] = dies[tier]!;
    const segments = ribs * (ribs <= 6 ? 8 : 6);
    const geometry = new THREE.TorusGeometry(1, 1, tube, segments);
    const position = geometry.getAttribute('position');
    const colors = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
    const gold = new THREE.Color(metal),
      inlay = new THREE.Color(stone),
      tint = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      const theta = ((i % (segments + 1)) * 2 * Math.PI) / segments;
      const phi = (Math.floor(i / (segments + 1)) * 2 * Math.PI) / tube;
      const cut = Math.max(0, Math.cos(ribs * theta));
      const relief = (tier < 3 ? 0.034 : 0.054) * cut;
      const r = radius * (1.04 + (0.066 + relief) * Math.cos(phi));
      position.setXYZ(
        i,
        r * Math.cos(theta),
        r * Math.sin(theta),
        radius * (0.105 + relief) * Math.sin(phi),
      );
      tint.copy(gold).lerp(inlay, Math.min(1, cut * 1.7));
      colors.setXYZ(i, tint.r, tint.g, tint.b);
    }
    // The torus repeats its first ring and first column to close the UV seam. Weld those
    // copies before computing normals, or the light breaks along a rib crest at three
    // o'clock and round the outer edge.
    geometry.deleteAttribute('normal');
    geometry.deleteAttribute('uv');
    geometry.setAttribute('color', colors);
    const welded = mergeVertices(geometry);
    geometry.dispose();
    welded.computeVertexNormals();
    return welded;
  });
}

const mounts = new WeakMap<THREE.Object3D, (tier: number) => void>();

export function mountScoreRim(
  coin: THREE.Object3D,
  ring: THREE.Mesh,
  dies: readonly THREE.BufferGeometry[],
  metal: THREE.Material,
) {
  const plain = ring.geometry,
    initial = ring.material;
  let current = 0;
  mounts.set(coin, (tier) => {
    if (tier === current) return;
    current = tier;
    const next = dies[tier - 1];
    ring.geometry = next ?? plain;
    ring.material = next ? metal : initial;
  });
}

export function setScoreRim(coin: THREE.Object3D, tier: number) {
  mounts.get(coin)?.(tier);
}
