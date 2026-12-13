import * as THREE from 'three';

/** The two halves of one continuous metal inlay part around a crossing.
 * Both use the original trim texture and share a draw. No idle uploads. */
export function createRailFold(height: number, side: -1 | 1) {
  const rows = Math.ceil(height / 0.055);
  const geometry = new THREE.PlaneGeometry(0.083, height, 3, rows);
  const indices = geometry.getIndex()!;
  // The middle quad in each row is the opening. Double up its two inner edges at rest.
  geometry.setIndex(Array.from(indices.array).filter((_, i) => Math.floor(i / 6) % 3 !== 1));
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  pos.setUsage(THREE.DynamicDrawUsage);
  const paint = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
  geometry.setAttribute('color', paint);
  for (let i = 0; i < pos.count; i++) {
    const u = [0, 0.5, 0.5, 1][i % 4]!;
    pos.setX(i, (u - 0.5) * 0.083);
    uv.setXY(i, side < 0 ? 1 - u : u, side < 0 ? 1 - uv.getY(i) : uv.getY(i));
    paint.setXYZ(i, 1, 1, 1);
  }
  let age = 1,
    centre = 0,
    sense = 1;
  const duration = 0.42;
  function update(dt: number, still: boolean) {
    if (age >= 1) return;
    age = still ? 1 : Math.min(1, age + dt / duration);
    const lift = age === 1 ? 0 : Math.sin(Math.PI * (0.18 + 0.82 * age)) ** 2;
    for (let row = 0; row <= rows; row++) {
      const i = row * 4;
      const v = (pos.getY(i) - centre) / 0.54;
      const band = Math.max(0, 1 - v * v);
      const open = band * band * lift;
      const angle = open * (Math.PI * 0.91 + v * sense * 2.5);
      const twist = Math.cos(angle);
      const rise = Math.sin(angle);
      for (let j = 0; j < 4; j++) {
        const half = j < 2 ? -1 : 1;
        const edge = j % 2 === 0 ? -1 : 1;
        const centreX = half * (0.02075 + 0.139 * open);
        const radius = edge * (0.02075 + 0.022 * open);
        pos.setX(i + j, centreX + radius * twist);
        pos.setZ(i + j, open * 0.115 + half * radius * rise * sense);
        const highlight = 1 + open * (edge * half * 1.3 * rise * sense + 0.5);
        paint.setXYZ(i + j, highlight, highlight, highlight);
      }
    }
    pos.needsUpdate = paint.needsUpdate = true;
  }
  return {
    geometry,
    update,
    open(y: number, leaving: boolean) {
      centre = y;
      sense = leaving ? side : -side;
      age = 0;
    },
    clear() {
      update(0, true);
    },
  };
}
